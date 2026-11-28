/**
 * ProfileSwitcher (P2-02): the profile switcher popover, anchored to the
 * ProfileChip.
 *
 * Radio rows, one per profile (sorted by `order`): colour dot + name + a check
 * on the current profile. Keyboard: number keys 1-9 highlight the Nth profile
 * (by `order`), Arrow Up/Down move the highlight, Enter/Space applies it, and
 * Escape closes. Selecting a profile switches via `applyProfile` and raises the
 * Undo snackbar. Footer actions open Settings on the Profiles tab; "Pause
 * schedules for today" writes a manual hold to `chrome.storage.local` until the
 * next local midnight so the service worker stops auto-switching for the day.
 *
 * `fm` (Focus Mode) pins dark dot tones and applies the `--fm-*` dialog surface
 * to the portaled popup so it renders correctly over the dark backdrop.
 *
 * @since 4.10.0
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check2, LockFill } from "react-bootstrap-icons";
import { Popup } from "../ui/Popup";
import { Button } from "../ui/Button";
import { Divider } from "../ui/Divider";
import { useProfilesStore } from "../../profiles/useProfilesStore";
import { applyProfile, undoLastApply, APPLY_SOURCES } from "../../profiles/applier";
import { isActiveProfileStrict } from "../../profiles/strict";
import { endOfToday } from "../../profiles/schedule";
import { STORAGE_KEYS } from "../../constants/storageKeys";
import { resolveAccentHex } from "../../constants/accents";
import { snackbar } from "../ui/Snackbar";
import { useSettingsStore } from "../../store";
import { useAutoTheme } from "../../hooks/useAutoTheme";
import { useUIStore } from "../../store/useUIStore";
import { getDialogStyle } from "../FocusMode/theme";

const BACKDROP_Z = 9998;

export function ProfileSwitcher({ anchor, onClose, fm = false }) {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);

  const activeStrict = isActiveProfileStrict(activeId, profiles);

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  // Focus Mode is always dark, so force dark dot tones there regardless of the
  // Canvas mode.
  const isDark = fm || effectiveMode === "dark";

  // Sorted by `order` for the stable number-key (1-9 → Nth) mapping.
  const sorted = useMemo(
    () => [...profiles].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [profiles],
  );

  const [highlightId, setHighlightId] = useState(activeId);
  const rowRefs = useRef({});

  // The pause action is only meaningful when at least one profile can actually
  // auto-switch.
  const hasSchedule = profiles.some(
    (p) => p.schedule?.enabled && p.schedule.start && p.schedule.end,
  );

  const openProfilesTab = () => {
    onClose();
    useUIStore.getState().openSettingsDialog("profiles");
  };

  const pauseSchedules = () => {
    try {
      if (typeof chrome !== "undefined" && chrome.storage?.local) {
        Promise.resolve(
          chrome.storage.local.set({
            [STORAGE_KEYS.PROFILE_HOLD]: { untilTs: endOfToday() },
          }),
        ).catch(() => {});
      }
    } catch {
      /* unavailable in tests / web build */
    }
    snackbar("Schedules paused until midnight.");
  };

  const select = (profile) => {
    // Strict mode: switching away from a strict profile is a no-op. The
    // applier would refuse anyway; this keeps the UI silent and the snackbar
    // absent.
    if (activeStrict && profile.id !== activeId) return;
    applyProfile(profile.id, { source: APPLY_SOURCES.MANUAL });
    snackbar(`Switched to ${profile.name}.`, {
      action: "Undo",
      onAction: () => undoLastApply(),
    });
    onClose();
  };

  // Escape closes from anywhere in the popover (including footer buttons).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Move focus to the active row when the popover opens, so number/arrow keys
  // work immediately after the chip is clicked or activated by keyboard.
  useEffect(() => {
    const target = sorted.find((p) => p.id === activeId) ?? sorted[0];
    if (target) rowRefs.current[target.id]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const dir = e.key === "ArrowDown" ? 1 : -1;
      const idx = sorted.findIndex((p) => p.id === highlightId);
      const next = sorted[(idx + dir + sorted.length) % sorted.length];
      if (next) {
        setHighlightId(next.id);
        rowRefs.current[next.id]?.focus();
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const target = sorted.find((p) => p.id === highlightId);
      if (target) select(target);
      return;
    }
    if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      const target = sorted[Number(e.key) - 1];
      if (target) {
        setHighlightId(target.id);
        rowRefs.current[target.id]?.focus();
      }
    }
  };

  return (
    <>
      {/* Transparent full-screen backdrop: closes on outside click. */}
      {createPortal(
        <div
          aria-hidden="true"
          className="fixed inset-0"
          style={{ zIndex: BACKDROP_Z }}
          onClick={onClose}
        />,
        document.body,
      )}
      <Popup
        anchor={anchor}
        className="p-1.5 w-64"
        style={fm ? getDialogStyle(accent, cardStyle) : undefined}
      >
        <div
          role="radiogroup"
          aria-label="Switch profile"
          onKeyDown={onKeyDown}
          className="flex flex-col gap-0.5"
        >
          {sorted.map((p) => {
            const isActive = p.id === activeId;
            const isHighlighted = p.id === highlightId;
            const isDisabled = activeStrict && !isActive;
            return (
              <button
                key={p.id}
                ref={(el) => {
                  rowRefs.current[p.id] = el;
                }}
                type="button"
                role="radio"
                aria-checked={isActive}
                aria-disabled={isDisabled || undefined}
                tabIndex={isHighlighted ? 0 : -1}
                className="um-menu__item"
                style={isDisabled ? { opacity: 0.45, cursor: "default" } : undefined}
                onClick={() => select(p)}
                onMouseEnter={() => setHighlightId(p.id)}
              >
                <span className="um-menu__icon" aria-hidden="true">
                  <span
                    className="rounded-full"
                    style={{
                      width: 10,
                      height: 10,
                      backgroundColor: resolveAccentHex(p.color, isDark),
                    }}
                  />
                </span>
                <span className="um-menu__label-text">{p.name}</span>
                {isActive && activeStrict && (
                  <LockFill
                    size={12}
                    aria-hidden="true"
                    style={{ color: "var(--w-ink-3)", flexShrink: 0 }}
                  />
                )}
                {isActive && (
                  <span className="um-menu__check" aria-hidden="true">
                    <Check2 size={13} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <Divider />
        <div className="flex flex-col gap-1 p-1">
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={openProfilesTab}
          >
            New profile
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            onClick={openProfilesTab}
          >
            Manage profiles
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="justify-start"
            disabled={!hasSchedule || activeStrict}
            onClick={pauseSchedules}
          >
            Pause schedules for today
          </Button>
        </div>
      </Popup>
    </>
  );
}
