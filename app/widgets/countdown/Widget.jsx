import { useState, useEffect, useRef, useMemo, Suspense } from "react";
import { HourglassSplit, PlusLg } from '../../icons';
import { EmptyState } from "../../components/ui/EmptyState";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { BaseWidget } from "../BaseWidget";
import { useEvents, useGoogleCalendar } from "../../hooks/useEvents";
import { todayStr } from "../../utilities";
import {
  getNextOccurrence,
  formatCountdown,
  formatSince,
  formatCountdownPhrase,
  humanizeDuration,
  formatTargetDate,
  loadCustom,
  wasNotified,
  markNotified,
  sendNotification,
  resolveTarget,
} from "./utils";
import { COUNTDOWN_COPY as COPY } from "./copy";
import { useCountdownPin } from "./useCountdownPin";
import { fmt12 } from "../events/utils";
import { onClockTick } from "../../utilities/sharedClock";
import { lazyPanel } from "../lazyPanel";
import { IconButton } from "../../components/ui/IconButton";
import { ExpandButton } from "../../components/ui/ExpandButton";
import { UnifiedAddDialogPanel } from "../../components/ui/lazyUnifiedAddDialog";
import { useWidgetSize } from "../WidgetSizeContext";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { condense, useFitLayout, UI_FACE, UNFITTED } from "../../hooks/useFitText";

const ExpandedPanel = lazyPanel(() => import("./ExpandedView"), "CountdownExpandedView");
const CountdownExpandedView = ExpandedPanel.Component;

const UnifiedAddDialog = UnifiedAddDialogPanel.Component;

// ─── Face text ───────────────────────────────────────────────────────────────

const PHRASE = { family: UI_FACE, weight: 800, letterSpacing: -0.02, lineHeight: [1, 1.1], min: 14, maxLines: 2 };
const NAME = { family: UI_FACE, weight: 600, letterSpacing: -0.005, lineHeight: [1.2, 1.35], min: 10.5 };
const FACE_GAP = 12; // the gap of .cdn-content-wrap
const PHRASE_SHARES = [0.3, 0.36, 0.42, 0.48, 0.54, 0.6, 0.66];

const areaOf = (set) => set.width * set.height;

/**
 * The event name and the time phrase share the card: of a few ways to divide its
 * height, the one whose texts cover the most of it, up to a size that leaves
 * room around them. The phrase keeps to one line and stays the larger one. A
 * name that is too long for the normal face changes to the condensed one.
 */
const layOutFace = (name, phrase) => (fit, { width, height }) => {
  const largest = Math.min(width * 0.19, height * 0.44);
  if (!name) return { time: fit(phrase, { ...PHRASE, max: largest }) };
  const divide = (typeFor) => {
    let best = null;
    for (const share of PHRASE_SHARES) {
      const time = fit(phrase, { ...PHRASE, height: height * share, max: largest, maxLines: 1 });
      const type = time && { ...NAME, height: height - time.height - FACE_GAP, max: Math.max(13, time.fontSize * 0.72) };
      const title = time && fit(name, typeFor(type, name));
      if (!title) continue;
      const filled = (time.height + FACE_GAP + title.height) / height;
      const score = (areaOf(time) + areaOf(title)) * Math.sqrt(filled)
        * Math.min(1, title.fontSize / 13) * (title.shortened ? 0.1 : 1);
      if (!best || score > best.score) best = { time, title, score };
    }
    return best;
  };
  const face = divide((type) => type);
  return face?.title.shortened ? divide(condense) : face;
};

// ─── Auto-advance helper ─────────────────────────────────────────────────────

function resolveActiveTarget(
  target,
  totalSeconds,
  upcomingEvents,
  today,
  custom,
) {
  if (!target || totalSeconds >= 60) return target;
  if (target.mode === "since") return target; // since mode never auto-advances
  const now = new Date();
  const nextEv = upcomingEvents.find(
    (e) =>
      e.id !== target.id &&
      new Date(`${e.startDate || today}T${e.startTime || "00:00"}`) > now,
  );
  if (nextEv)
    return {
      title: nextEv.title,
      nextDate: new Date(
        `${nextEv.startDate}T${nextEv.startTime || "00:00"}`,
      ),
      startTime: nextEv.startTime,
      endTime: nextEv.endTime,
      isEvent: true,
      isGcal: nextEv._source === "gcal",
      id: nextEv.id,
      mode: "countdown",
    };
  const sorted = custom
    .map((cd) => ({ ...cd, _next: getNextOccurrence(cd) }))
    .filter(
      (cd) =>
        cd._next > now && cd.id !== target.id && cd.mode !== "since",
    )
    .sort((a, b) => a._next - b._next);
  if (sorted[0])
    return {
      title: sorted[0].title,
      nextDate: sorted[0]._next,
      startTime: sorted[0].targetTime,
      isEvent: false,
      isGcal: false,
      id: sorted[0].id,
      repeat: sorted[0].repeat,
      mode: "countdown",
    };
  // No next event/countdown to roll over to: keep showing the current target
  // through its final minute rather than flipping to the empty state.
  return target;
}

// ─── Main Widget ─────────────────────────────────────────────────────────────

function getNotifySeconds(target, nowTs) {
  if (!target) return {};
  if (target.mode === "since") return { totalSeconds: 1 };
  return formatCountdown(target.nextDate, nowTs);
}

function getDiffValues(activeTarget, nowTs) {
  if (!activeTarget) return {};
  if (activeTarget.mode === "since") return formatSince(activeTarget.nextDate, nowTs);
  return formatCountdown(activeTarget.nextDate, nowTs);
}

export const Widget = ({ id, onRemove }) => {
  const [custom, setCustom] = useState(loadCustom);
  const { pinned, setPin } = useCountdownPin(id);
  const [now, setNow] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 2 && rows === 2;

  const [localEvents] = useEvents();
  const { gcalEvents } = useGoogleCalendar();
  const today = todayStr();

  // The widget re-renders every second (live countdown). Memoize the event-list
  // derivations so a 1s tick doesn't re-spread / re-parse / re-sort every event.
  const allEvents = useMemo(
    () => [...localEvents, ...(gcalEvents || [])],
    [localEvents, gcalEvents],
  );

  const upcomingEvents = useMemo(
    () =>
      allEvents
        .filter((e) => {
          const dt = new Date(`${e.startDate || today}T${e.startTime || "00:00"}`);
          return dt >= new Date(Date.now() - 2 * 60 * 1000);
        })
        .sort((a, b) => {
          const aKey = `${a.startDate || today}T${a.startTime || "99:99"}`;
          const bKey = `${b.startDate || today}T${b.startTime || "99:99"}`;
          return aKey.localeCompare(bKey);
        }),
    [allEvents, today],
  );

  // Clear the post-completion pin-clear timer on unmount so a pending
  // setTimeout can't fire setPin(null) after the widget is gone.
  const pinClearRef = useRef(null);
  useEffect(() => () => clearTimeout(pinClearRef.current), []);

  // Re-read countdowns when the unified dialog adds/edits one (it writes to
  // localStorage directly and broadcasts this event).
  useEffect(() => {
    const handler = () => setCustom(loadCustom());
    globalThis.addEventListener("countdown_events_changed", handler);
    return () => globalThis.removeEventListener("countdown_events_changed", handler);
  }, []);

  // ── Resolve target ──────────────────────────────────────────────────────────
  const { target, shouldClearPin } = useMemo(
    () => resolveTarget(pinned, allEvents, upcomingEvents, today, custom),
    [pinned, allEvents, upcomingEvents, today, custom],
  );

  // Gate the 1s tick to the granularity the phrase actually needs: the humanized
  // countdown ("in 3 years" / "in 5 min") only changes at minute boundaries, so
  // a per-second setNow would re-render 86,400×/day for a once-a-minute change.
  // Second-granularity only in the final 60s (where "in <1 min" flips to "now").
  const lastTickRef = useRef(0);
  useEffect(() => {
    return onClockTick(() => {
      const t = Date.now();
      const deadline = target?.nextDate?.getTime();
      const finalMinute =
        target && target.mode !== "since" && deadline != null &&
        deadline - t >= 0 && deadline - t < 60_000;
      const bucket = finalMinute ? t : Math.floor(t / 60_000);
      if (bucket === lastTickRef.current) return;
      lastTickRef.current = bucket;
      setNow(t);
      // The alert for a countdown that reaches zero is raised from here, so keep
      // counting while the tab is hidden.
    }, { background: Boolean(target && target.mode !== "since") });
  }, [target?.nextDate, target?.mode]);

  useEffect(() => {
    if (!shouldClearPin) return;
    const tid = setTimeout(() => setPin(null), 0);
    return () => clearTimeout(tid);
  }, [shouldClearPin]);

  // ── Notifications ──────────────────────────────────────────────────────────
  const notifSeconds = getNotifySeconds(target, now);
  const { totalSeconds = 0 } = notifSeconds;
  const notifKey = target ? `${target.id ?? target.title}` : null;

  useEffect(() => {
    if (!notifKey || totalSeconds > 0 || target?.mode === "since") return;
    if (wasNotified(notifKey)) return;
    markNotified(notifKey);
    if (target.isEvent) {
      sendNotification(
        target.title,
        target.isGcal
          ? "Google Calendar event is starting"
          : "Event is starting",
      );
    } else {
      // Title in the title slot; "Countdown complete" is the body. Previously
      // these were swapped, so the notification read 'Your countdown for
      // "Countdown complete" just ended.'
      sendNotification(target.title, "Countdown complete");
    }

    if (pinned?.type === "custom") {
      const cd = custom.find((c) => c.id === pinned.id);
      if (cd?.repeat === "none") pinClearRef.current = setTimeout(() => setPin(null), 10_000);
    }
    if (pinned?.type === "event") {
      pinClearRef.current = setTimeout(() => setPin(null), 10_000);
    }
    // Clear the pending auto-clear if the effect re-runs (e.g. the user re-pins
    // within the 10s window) so a stale timer can't wipe a fresh pin.
    return () => clearTimeout(pinClearRef.current);
  }, [notifKey, totalSeconds, target, pinned, custom]);

  // ── Compute display values ──────────────────────────────────────────────────
  const activeTarget = resolveActiveTarget(
    target,
    totalSeconds,
    upcomingEvents,
    today,
    custom,
  );
  const isSince = activeTarget?.mode === "since";

  const diffValues = getDiffValues(activeTarget, now);
  const {
    days: aDays = 0,
    hours: aHours = 0,
    minutes: aMins = 0,
    totalSeconds: aTotalSecs = 0,
  } = diffValues;

  // ── Split text: title label + hero time phrase ─────────────────────────────
  const titlePart = activeTarget?.title || '';
  const timePart = useMemo(() => {
    if (!activeTarget) return '';
    if (isSince) return humanizeDuration(aDays, aHours, aMins, 'past');
    return formatCountdownPhrase(aDays, aHours, aMins, aTotalSecs);
  }, [isSince, aDays, aHours, aMins, aTotalSecs, activeTarget]);

  // Ghost numeral: the leading number of the phrase ("4" in "in 4 years").
  // Rendered as a faint oversized backdrop digit; hidden for non-numeric
  // phrases ("next week", "tomorrow", "now", "yesterday", "just now").
  const ghostNum = useMemo(() => {
    const m = timePart.match(/\d+/);
    return m ? m[0] : '';
  }, [timePart]);

  // ── Minimal metadata: time + smart day label (no recurrence on face) ──────
  const metaTime = useMemo(() => {
    if (!activeTarget?.startTime) return '';
    return fmt12(activeTarget.startTime);
  }, [activeTarget?.startTime]);

  const dayLabel = useMemo(() => {
    if (!activeTarget?.nextDate) return '';
    const d = activeTarget.nextDate;
    // Derive "today" from the ticking `now` state (not a render-time `new Date()`)
    // so the Today/Tomorrow/Yesterday label flips at midnight while mounted.
    const nowDate = new Date(now);
    const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
    const targetDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.round((targetDay - today) / 86400000);

    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';

    if (d.getFullYear() === nowDate.getFullYear()) {
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
    return formatTargetDate(d);
  }, [activeTarget?.nextDate, now]);

  const showMeta = metaTime || dayLabel;

  // The phrase is derived on every tick, but its text only changes now and
  // then, so the face is laid out again only when it reads differently.
  const [faceRef, face] = useFitLayout(layOutFace(titlePart, timePart), [titlePart, timePart]);

  if (!isDefault) {
    const strip = rows === 1 && cols > 1;
    // "in 4 years" -> big "4", small "years"; non-numeric phrases stay whole.
    const unit = ghostNum ? timePart.replace(ghostNum, '').replace(/^in\s+/, '').replace(/\s+(ago|past)$/, '').trim() : '';
    const count = isSince ? COPY.since : COPY.until;
    // A number reads as a sentence: 12, "days until", the name. Without one the
    // name goes first and then when: "Launch day", "tomorrow".
    const words = ghostNum
      ? { value: ghostNum, label: count(unit), sub: titlePart }
      : { value: titlePart || timePart, label: titlePart ? timePart : undefined, phrase: true };
    return (
      <>
        <BaseWidget className="flex flex-col" onRemove={onRemove}>
          {activeTarget ? (
            <GlanceTile
              row={strip}
              {...words}
              onClick={() => setExpanded(true)}
              onPreload={ExpandedPanel.preload}
              ariaLabel={`${titlePart} ${timePart}. ${COPY.open}`}
            />
          ) : (
            <GlanceTile
              row={strip}
              icon={<PlusLg size={22} />}
              label={COPY.tile}
              onClick={() => setAddOpen(true)}
              onPreload={UnifiedAddDialogPanel.preload}
              ariaLabel={COPY.add}
            />
          )}
        </BaseWidget>
        {expanded && (
          <Suspense fallback={null}>
            <CountdownExpandedView onClose={() => setExpanded(false)} widgetId={id} />
          </Suspense>
        )}
        {addOpen && (
          <Suspense fallback={null}>
            <UnifiedAddDialog type="countdown" onClose={() => setAddOpen(false)} />
          </Suspense>
        )}
      </>
    );
  }

  return (
    <>
      <BaseWidget
        className="p-[18px]"
        onRemove={onRemove}
      >
        {/* Overlay action: absolute so it adds no header row and the face
            keeps the full card height. */}
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
          <ExpandButton label={COPY.open} onClick={() => setExpanded(true)} preload={ExpandedPanel.preload} />
          <IconButton label={COPY.add} size="sm" accent className="um-hover-action" onClick={() => setAddOpen(true)} onPointerEnter={UnifiedAddDialogPanel.preload} onFocus={UnifiedAddDialogPanel.preload}>
            <PlusLg size={14} />
          </IconButton>
        </div>
        {activeTarget ? (
        <div className="cdn-widget-face">
          {ghostNum && <span className="cdn-ghost-num" aria-hidden="true" style={{ '--digits': ghostNum.length }}>{ghostNum}</span>}
          <span className="cdn-mode-label">{isSince ? COPY.since1 : COPY.counts}</span>
          <div ref={faceRef} className="cdn-content-wrap">
            {titlePart && (
              <div className="cdn-title-text" title={face?.title?.shortened ? titlePart : undefined} style={face?.title?.style ?? UNFITTED}>
                {face?.title?.text ?? titlePart}
              </div>
            )}
            <div className="cdn-time-hero" style={face?.time?.style ?? UNFITTED}>{face?.time?.text ?? timePart}</div>
          </div>
          {showMeta && (
            <div className="cdn-meta-row">
              {metaTime && <span>{metaTime}</span>}
              {metaTime && dayLabel && <span className="cdn-meta-dot">·</span>}
              {dayLabel && <span>{dayLabel}</span>}
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          fill
          size="sm"
          icon={<HourglassSplit size={18} />}
          title={EMPTY_STATES.countdown.empty.title}
          text={EMPTY_STATES.countdown.empty.text}
        />
      )}
      </BaseWidget>

      {expanded && (
        <Suspense fallback={null}>
          <CountdownExpandedView onClose={() => setExpanded(false)} widgetId={id} />
        </Suspense>
      )}
      {addOpen && (
        <Suspense fallback={null}>
          <UnifiedAddDialog type="countdown" onClose={() => setAddOpen(false)} />
        </Suspense>
      )}
    </>
  );
};