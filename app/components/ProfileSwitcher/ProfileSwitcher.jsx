/**
 * ProfileSwitcher v2: the popover behind the ModeDock's profile segment.
 *
 * Same props and same behaviour contract as v1 (`{ anchor, onClose, fm }`,
 * `applyProfile`, Undo snackbar), so ProfileSection in the toolbar popup keeps
 * working untouched. What changes is what the person can SEE before they choose:
 *
 *   ┌──────────────────────────────┐
 *   │ (tile)  Work                 │  header: where you are now
 *   │         4 sites blocked, ... │
 *   ├──────────────────────────────┤
 *   │ (tile)  Work       4 sites…  ✓│  rows: tile + name + one line of what
 *   │ (tile)  Study      4 sites…  2│  it does + number-key hint
 *   │ (tile)  Default    Your usual 3│
 *   ├──────────────────────────────┤
 *   │ Manage profiles   Pause today │  footer
 *   └──────────────────────────────┘
 *
 * Fixes from the critique of v1:
 *   - Rows showed only a name and a 10px dot, so profiles were indistinguishable
 *     until you switched. Rows now carry a one-line summary.
 *   - Strict mode silently ignored clicks "to keep the UI silent". Rows are now
 *     visibly disabled and a note says why.
 *   - "New profile" and "Manage profiles" both opened the same tab. Merged into
 *     one action.
 *   - "Pause schedules for today" rendered disabled when it could not apply. It
 *     now appears only when it can.
 *   - Keyboard: Home and End added to 1-9, Arrow Up/Down, Enter/Space, Escape.
 *
 * `fm` pins dark tones and applies the `--fm-*` dialog surface to the portaled
 * popup so it renders correctly over the dark Focus Mode backdrop.
 *
 * Styling: app/styles/_v5-polish.scss (.um-switch*).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check2, Gear, LockFill, PauseCircle } from '../../icons';
import { Popup } from "../ui/Popup";
import { Button } from "../ui/Button";
import { Divider } from "../ui/Divider";
import { ProfileTile } from "../ui/ProfileTile";
import { snackbar } from "../ui/Snackbar";
import { useProfilesStore } from "../../profiles/useProfilesStore";
import { applyProfile, undoLastApply, APPLY_SOURCES } from "../../profiles/applier";
import { isActiveProfileStrict } from "../../profiles/strict";
import { endOfToday } from "../../profiles/schedule";
import { STORAGE_KEYS } from "../../constants/storageKeys";
import { resolveAccentHex } from "../../constants/accents";
import { useSettingsStore } from "../../store";
import { useUIStore } from "../../store/useUIStore";
import { useIsDarkCanvas } from "../../hooks/useProfileHex";
import { getDialogStyle } from "../FocusMode/theme";
import { summarizeProfile, describeStatus } from "./profileSummary";

const BACKDROP_Z = 9998;

function ProfileRow({ profile, index, hex, isActive, isHighlighted, isLocked, rowRef, onSelect, onHover }) {
  const cls = ["um-switch__row", isActive && "is-active", isHighlighted && "is-hl", isLocked && "is-locked"]
    .filter(Boolean)
    .join(" ");

  return (
    <Button variant="bare"
      ref={rowRef}
      type="button"
      role="radio"
      aria-checked={isActive}
      aria-disabled={isLocked || undefined}
      tabIndex={isHighlighted ? 0 : -1}
      className={cls}
      style={{ "--profile": hex }}
      onClick={() => onSelect(profile)}
      onMouseEnter={onHover}
    >
      <ProfileTile icon={profile.icon} hex={hex} size="md" active={isActive} />
      <span className="um-switch__text">
        <span className="um-switch__name">{profile.name}</span>
        <span className="um-switch__sub">{summarizeProfile(profile)}</span>
      </span>
      {isActive ? (
        <Check2 size={14} aria-hidden="true" className="um-switch__check" />
      ) : (
        index < 9 && (
          <kbd className="um-kbd" aria-hidden="true">
            {index + 1}
          </kbd>
        )
      )}
    </Button>
  );
}

export function ProfileSwitcher({ anchor, onClose, fm = false }) {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const isDark = useIsDarkCanvas(fm);

  // Sorted by `order` for the stable number-key (1-9 → Nth) mapping.
  const sorted = useMemo(
    () => [...profiles].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [profiles],
  );
  const active = sorted.find((p) => p.id === activeId) ?? sorted[0];
  const activeStrict = isActiveProfileStrict(activeId, profiles);
  const activeHex = resolveAccentHex(active?.color, isDark);

  const [highlightId, setHighlightId] = useState(activeId);
  const rowRefs = useRef({});

  // Pause only means something when at least one profile can auto-switch.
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
          chrome.storage.local.set({ [STORAGE_KEYS.PROFILE_HOLD]: { untilTs: endOfToday() } }),
        ).catch(() => {});
      }
    } catch {
      /* unavailable in tests / web build */
    }
    snackbar("Schedules paused until midnight.");
    onClose();
  };

  const select = (profile) => {
    // Strict mode: the rows are visibly disabled, so this is a guard, not the UI.
    if (activeStrict && profile.id !== activeId) return;
    applyProfile(profile.id, { source: APPLY_SOURCES.MANUAL });
    snackbar(`Switched to ${profile.name}.`, { action: "Undo", onAction: () => undoLastApply() });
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

  // Land focus on the active row so number and arrow keys work immediately.
  useEffect(() => {
    const target = sorted.find((p) => p.id === activeId) ?? sorted[0];
    if (target) rowRefs.current[target.id]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moveTo = (profile) => {
    if (!profile) return;
    setHighlightId(profile.id);
    rowRefs.current[profile.id]?.focus();
  };

  const onKeyDown = (e) => {
    const idx = sorted.findIndex((p) => p.id === highlightId);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const dir = e.key === "ArrowDown" ? 1 : -1;
      moveTo(sorted[(idx + dir + sorted.length) % sorted.length]);
    } else if (e.key === "Home") {
      e.preventDefault();
      moveTo(sorted[0]);
    } else if (e.key === "End") {
      e.preventDefault();
      moveTo(sorted[sorted.length - 1]);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const target = sorted[idx];
      if (target) select(target);
    } else if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      moveTo(sorted[Number(e.key) - 1]);
    }
  };

  if (!active) return null;

  return (
    <>
      {/* Transparent full-screen backdrop: closes on outside click. */}
      {createPortal(
        <div aria-hidden="true" className="fixed inset-0" style={{ zIndex: BACKDROP_Z }} onClick={onClose} />,
        document.body,
      )}

      <Popup
        anchor={anchor}
        className="p-0 w-74 max-w-[calc(100vw-20px)]"
        style={fm ? getDialogStyle(accent, cardStyle) : undefined}
      >
        <div className="um-switch" style={{ "--profile": activeHex }}>
          <header className="um-switch__head">
            <ProfileTile icon={active.icon} hex={activeHex} size="lg" active locked={activeStrict} />
            <div className="um-switch__headtext">
              <p className="um-switch__title">{active.name}</p>
              <p className="um-switch__meta">{describeStatus(active)}</p>
            </div>
          </header>

          <div
            role="radiogroup"
            aria-label="Switch profile"
            onKeyDown={onKeyDown}
            className="um-switch__list"
          >
            {sorted.map((p, i) => (
              <ProfileRow
                key={p.id}
                profile={p}
                index={i}
                hex={resolveAccentHex(p.color, isDark)}
                isActive={p.id === activeId}
                isHighlighted={p.id === highlightId}
                isLocked={activeStrict && p.id !== activeId}
                rowRef={(el) => {
                  rowRefs.current[p.id] = el;
                }}
                onSelect={select}
                onHover={() => setHighlightId(p.id)}
              />
            ))}
          </div>

          {activeStrict && (
            <p className="um-switch__note" role="note">
              <LockFill size={10} aria-hidden="true" />
              Strict mode is on, so switching is locked.
            </p>
          )}

          <Divider />

          <div className="um-switch__foot">
            <Button variant="ghost" size="sm" onClick={openProfilesTab}>
              <Gear size={12} aria-hidden="true" />
              Manage profiles
            </Button>
            {hasSchedule && !activeStrict && (
              <Button variant="ghost" size="sm" onClick={pauseSchedules}>
                <PauseCircle size={13} aria-hidden="true" />
                Pause schedules for today
              </Button>
            )}
          </div>
        </div>
      </Popup>
    </>
  );
}
