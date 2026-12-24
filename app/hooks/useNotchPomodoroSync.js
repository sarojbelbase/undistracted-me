import { useEffect, useRef } from "react";
import { useWidgetSettings } from "../widgets/useWidgetSettings";
import { DEFAULT_SETTINGS } from "../widgets/pomodoro/constants";
import { adoptNotchPomodoro, drainPomodoroInbox } from "../widgets/pomodoro/utils";
import { getNextOccurrence, loadCustom } from "../widgets/countdown/utils";
import { writeNotchCountdown } from "../utilities/notchMirrors";

const MIRROR_KEY = "um_notch_pomodoro";
const INBOX_KEY = "um_pomo_inbox";

/** The nearest countdown that is still ahead. One that counts up since a date is not. */
export function nextCountdown(list, now = Date.now()) {
  const next = list
    .filter((cd) => cd?.targetDate && cd.mode !== "since")
    .map((cd) => ({ title: cd.title, targetMs: getNextOccurrence(cd).getTime() }))
    .filter((cd) => cd.targetMs > now)
    .sort((a, b) => a.targetMs - b.targetMs)[0];
  return next ?? null;
}

/**
 * Bridges focus sessions between websites and the app.
 *
 * - A session started from the notch on a website is driven by the service worker
 *   until a page of the app opens. This hook then takes it over (the widget, Focus
 *   Mode and Note Mode all show and complete it) and tells the worker to stand down.
 * - Sessions the worker finished or the notch ended while no tab was open arrive in
 *   `um_pomo_inbox`; they are moved into session history, then the inbox is cleared.
 * - The next countdown is copied for the notch, which cannot read localStorage.
 *
 * Mount once at App level. No-op outside the extension (web app, unit tests).
 *
 * @since 5.4.0
 */
export const useNotchPomodoroSync = () => {
  const [settings] = useWidgetSettings("pomodoro", DEFAULT_SETTINGS);
  const optsRef = useRef({});
  optsRef.current = {
    soundEnabled: settings.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled,
    autoBreak: settings.autoBreak ?? DEFAULT_SETTINGS.autoBreak,
    breakDuration: settings.breakDuration ?? DEFAULT_SETTINGS.breakDuration,
  };

  useEffect(() => {
    const area = typeof chrome !== "undefined" ? chrome.storage?.local : null; // eslint-disable-line no-undef
    if (!area) return undefined;

    const drain = (records) => {
      if (!Array.isArray(records) || records.length === 0) return;
      drainPomodoroInbox(records);
      try {
        Promise.resolve(area.set({ [INBOX_KEY]: [] })).catch(() => {});
      } catch { /* extension context gone */ }
    };

    try {
      Promise.resolve(area.get([MIRROR_KEY, INBOX_KEY]))
        .then((res) => {
          adoptNotchPomodoro(res?.[MIRROR_KEY], optsRef.current);
          drain(res?.[INBOX_KEY]);
        })
        .catch(() => {});
    } catch { /* extension context gone */ }

    const onChanged = (changes, name) => {
      if (name !== "local") return;
      if (changes[MIRROR_KEY]) adoptNotchPomodoro(changes[MIRROR_KEY].newValue, optsRef.current);
      if (changes[INBOX_KEY]) drain(changes[INBOX_KEY].newValue);
    };
    chrome.storage.onChanged.addListener(onChanged); // eslint-disable-line no-undef
    return () => chrome.storage.onChanged.removeListener(onChanged); // eslint-disable-line no-undef
  }, []);

  useEffect(() => {
    const copy = () => writeNotchCountdown(nextCountdown(loadCustom()));
    copy();
    window.addEventListener("countdown_events_changed", copy);
    return () => window.removeEventListener("countdown_events_changed", copy);
  }, []);
};
