import { useRef, useEffect, useLayoutEffect, useState, useCallback, lazy, Suspense } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  DashLg,
  ArrowLeft,
  StopwatchFill,
  PlayFill,
  TypeH1,
} from '../../icons';
import { ConfirmButton } from "../ui/ConfirmButton";
import { TooltipBtn } from "../ui/TooltipBtn";
import { Popup } from "../ui/Popup";
import { ActionMenu } from "../ui/ActionMenu";
import { useFocusWeather } from "../../hooks/useFocusWeather";
import { usePomodoroPresence } from "../../hooks/usePomodoroPresence";
import { usePomodoroCompletion } from "../../hooks/usePomodoroCompletion";
import { useWidgetSettings } from "../../widgets/useWidgetSettings";
import { getWeatherIcon } from "../../widgets/weather/utils.jsx";
import { useSettingsStore } from "../../store";
import { onClockTick } from "../../utilities/sharedClock";
import { getTimeParts } from "../../widgets/clock/utils";
import { formatTime, startPomodoro } from "../../widgets/pomodoro/utils";
import { DEFAULT_SETTINGS, QUICK_PRESETS, SESSION_TYPE, SOURCE } from "../../widgets/pomodoro/constants";
import {
  getGregorianDateParts,
  getBikramSambatDateParts,
} from "../../utilities";
import { Textarea } from '../ui/Textarea';
import { Button } from '../ui/Button';
import { NotePreview } from "./NotePreview";
import { useCalendarChoice } from "../../widgets/CalendarChoice";
import { useUIStore } from "../../store/useUIStore";
import { NOTES_COPY } from "../../widgets/notes/copy";
import { useRetroPage } from "../../widgets/useRetroCard";
import { blockItems } from "../../widgets/notes/editor/blockMenu";

// Only fetched the first time the full-screen editor mounts. Until then the
// note shows through NotePreview, so the text is readable on the first frame
// instead of after the editor's 370 kB has loaded (perf audit F10).
const loadLexicalEditor = () => import("../../widgets/notes/LexicalEditor");
const LexicalEditor = lazy(loadLexicalEditor);
const byTouch = () => globalThis.matchMedia?.("(hover: none)").matches ?? false;
// Swap the preview for the editor once the browser is idle, at the latest.
const EDITOR_IDLE_TIMEOUT_MS = 1500;
// ─── Note Mode ambient strip (weather + clock + date, centered top bar) ──────
// A single quiet line: weather leads, then the time, then the date, each
// separated by a faint interpunct. Uniform muted ink so it recedes behind the
// note instead of competing with it.

const computeNoteClock = (clockFormat, calendar) => {
  const { time, period } = getTimeParts(clockFormat || "24h");
  const dp =
    calendar === "ad"
      ? getGregorianDateParts()
      : getBikramSambatDateParts();
  return {
    time,
    period,
    dow: dp.dow,
    month: dp.month,
    day: dp.day,
    year: dp.year,
    dayKey: `${dp.year}|${dp.month}|${dp.day}`,
  };
};

// ─── Running pomodoro presence chip (quiet, non-distracting) ────────────────
// A small stopwatch icon (accent for focus, neutral for break) beside a
// tabular countdown. Hover or keyboard focus reveals a Popup with the session
// details (label + preset, and time remaining). No glow and no label on the chip
// itself: the icon alone carries the state, so it recedes behind the note.
const PomodoroChip = ({ pomodoro }) => {
  const isFocus = pomodoro.sessionType === SESSION_TYPE.FOCUS;
  const ref = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const label = isFocus ? "Focus" : "Break";
  const tint = isFocus ? "var(--w-accent)" : "var(--w-ink-4)";

  const show = () => setAnchor(ref.current?.getBoundingClientRect() ?? null);
  const hide = () => setAnchor(null);

  return (
    <>
      <span
        ref={ref}
        role="timer"
        tabIndex={0}
        aria-label={`${label} timer, ${formatTime(pomodoro.remaining)} remaining`}
        className="notes-ambient-pomo"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        <StopwatchFill size={12} aria-hidden="true" style={{ color: tint, flexShrink: 0 }} />
        <span>{formatTime(pomodoro.remaining)}</span>
      </span>
      {anchor && (
        <Popup anchor={anchor} preferAbove className="px-3 py-2">
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span
              style={{
                fontSize: "0.6875rem",
                fontWeight: 600,
                color: "var(--w-ink-2)",
                letterSpacing: "0.02em",
                whiteSpace: "nowrap",
              }}
            >
              {label}
              {pomodoro.preset ? ` · ${pomodoro.preset}` : ""}
            </span>
            <span
              style={{
                fontSize: "0.8125rem",
                fontWeight: 600,
                color: "var(--w-ink-1)",
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
              }}
            >
              {formatTime(pomodoro.remaining)}
              <span style={{ color: "var(--w-ink-4)", fontWeight: 500 }}> remaining</span>
            </span>
          </div>
        </Popup>
      )}
    </>
  );
};

const NoteAmbientStrip = ({ showClock, showWeather, dateFormat, weather }) => {
  const clockFormat = useSettingsStore((s) => s.clockFormat);
  const calendar = useCalendarChoice(dateFormat);
  const [state, setState] = useState(() => computeNoteClock(clockFormat, calendar));

  // onClockTick fires every second; only re-render when the minute or the day
  // actually rolls over.
  const update = useCallback(() => {
    setState((prev) => {
      const next = computeNoteClock(clockFormat, calendar);
      if (prev && prev.time === next.time && prev.dayKey === next.dayKey) return prev;
      return next;
    });
  }, [clockFormat, calendar]);

  useEffect(() => onClockTick(update), [update]);

  const dateParts = { dow: state.dow, month: state.month, day: state.day, year: state.year };
  const showW = showWeather && weather?.temperature != null;
  const showCD = showClock;

  if (!showW && !showCD) return null;

  return (
    <span className="notes-ambient">
      {showW && (
        <span className="notes-ambient-group">
          <span className="notes-ambient-icon">
            {getWeatherIcon(weather.code, weather.isDay, 12)}
          </span>
          <span>
            {weather.temperature}°{weather.unit === "imperial" ? "F" : "C"}
          </span>
        </span>
      )}
      {showW && showCD && (
        <span className="notes-ambient-sep" aria-hidden="true">·</span>
      )}
      {showCD && (
        <span className="notes-ambient-group">
          <span>{state.time}</span>
          {state.period && (
            <span className="notes-ambient-period">{state.period}</span>
          )}
        </span>
      )}
      {showCD && (
        <span className="notes-ambient-sep" aria-hidden="true">·</span>
      )}
      {showCD && (
        <span>
          {dateParts.dow}, {dateParts.month} {dateParts.day}
        </span>
      )}
    </span>
  );
};

// ─── Focus session (running pomodoro) ────────────────────────────────────────
// Sits dead center of the top bar: clock/date on the left, action buttons on the
// right. When the clock (and weather/date) is hidden it is still the only
// centered element.

// Idle state: a quiet "Start focus" button in the same slot the running
// countdown occupies, so a pomodoro can be started from Note Mode without
// leaving the note. Clicking it opens the widget's presets in an ActionMenu
// (keyboard-accessible, closes on Escape or an outside click).
const PomodoroStart = () => {
  const [settings] = useWidgetSettings("pomodoro", DEFAULT_SETTINGS);
  const triggerRef = useRef(null);
  const [anchor, setAnchor] = useState(null);

  const start = (secs, label) => {
    startPomodoro({
      seconds: secs,
      label,
      source: SOURCE.NOTE,
      soundEnabled: settings.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled,
      autoBreak: settings.autoBreak ?? DEFAULT_SETTINGS.autoBreak,
      breakDuration: settings.breakDuration ?? DEFAULT_SETTINGS.breakDuration,
    });
  };

  const items = QUICK_PRESETS.map((p) => ({
    label: p.label,
    icon: <StopwatchFill size={13} />,
    onSelect: () => start(p.secs, p.label),
  }));

  return (
    <>
      <Button variant="bare"
        ref={triggerRef}
        type="button"
        aria-label="Start focus timer"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        className="notes-ambient-pomo notes-pomo-start"
        onClick={() => setAnchor(triggerRef.current?.getBoundingClientRect() ?? null)}
      >
        <PlayFill size={11} aria-hidden="true" />
        <span>Start focus</span>
      </Button>
      <ActionMenu
        anchor={anchor}
        items={items}
        onClose={() => setAnchor(null)}
        triggerRef={triggerRef}
      />
    </>
  );
};

const NoteFocusSession = () => {
  // Complete a running session that reaches zero here: the canvas widget (and
  // its completion effect) is unmounted in Note Mode, so this watcher fires the
  // chime + notification + history + auto-break instead. Runs even when the
  // chip below renders nothing (no session running yet).
  usePomodoroCompletion();
  const pomodoro = usePomodoroPresence();
  return pomodoro ? <PomodoroChip pomodoro={pomodoro} /> : <PomodoroStart />;
};

// ─── Segmented-control button (with Popup tooltip) ────────────────────────────
const SegBtn = ({ onClick, disabled, label, children }) => (
  <TooltipBtn
    type="button"
    aria-label={label}
    onClick={disabled ? undefined : onClick}
    // Not `disabled`: going to the last note would drop the keyboard's place.
    aria-disabled={disabled || undefined}
    tooltip={disabled ? undefined : label}
    className="notes-seg-btn"
  >
    {children}
  </TooltipBtn>
);

// ─── Title ────────────────────────────────────────────────────────────────────
// A long title wraps. Enter, arrow down and the rest of a pasted text go on in the
// note, so title and note read as one page.

const growsByItself = () => globalThis.CSS?.supports?.("field-sizing", "content") ?? false;

const NoteTitle = ({ inputRef, value, onChange, onEnter, onPasteBelow }) => {
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || growsByItself()) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, inputRef]);

  const onKeyDown = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const el = e.currentTarget;
    const oneLine = el.offsetHeight < 1.6 * parseFloat(getComputedStyle(el).lineHeight);
    const down = e.key === "ArrowDown" && !e.shiftKey && (oneLine || el.selectionEnd === el.value.length);
    if (e.key !== "Enter" && !down) return;
    e.preventDefault();
    onEnter();
  };

  const onPaste = (e) => {
    const [first, ...rest] = e.clipboardData.getData("text/plain").trim().split(/\r?\n/);
    if (!rest.length) return;
    e.preventDefault();
    const { selectionStart: from, selectionEnd: to } = e.currentTarget;
    onChange({ target: { value: value.slice(0, from) + first.replace(/^#+\s+/, "") + value.slice(to) } });
    onPasteBelow(rest.join("\n").replace(/^\n+/, ""));
  };

  return (
    <Textarea
      ref={inputRef}
      id="notes-title"
      name="notes-title"
      rows={1}
      value={value}
      onChange={onChange}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      placeholder={NOTES_COPY.title}
      aria-label={NOTES_COPY.title}
      className="notes-title"
    />
  );
};

/** The kinds of line for who does not type the signs. `page` is the open editor's handle. */
const FormatButton = ({ withPage }) => {
  const ref = useRef(null);
  const pageRef = useRef(null);
  const [menu, setMenu] = useState(null); // { anchor, now }
  const open = () => withPage((page) => {
    pageRef.current = page;
    setMenu({ anchor: ref.current.getBoundingClientRect(), now: page.block() });
  });
  return (
    <>
      <Button
        ref={ref}
        variant="bare"
        className="notes-format-btn"
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={open}
      >
        <TypeH1 size={14} aria-hidden="true" />
        {NOTES_COPY.format.open}
      </Button>
      {menu && (
        <ActionMenu
          anchor={menu.anchor}
          items={blockItems({ now: menu.now, onPick: (kind) => pageRef.current.setBlock(kind) })}
          label={NOTES_COPY.format.kinds}
          onClose={() => setMenu(null)}
          triggerRef={pageRef}
        />
      )}
    </>
  );
};

/**
 * Full-screen note editor surface: shared by the Notes widget (page mode) and
 * Note Mode. Presentational: all note state + handlers arrive via `notes`
 * (the return value of useNotesState).
 *
 *   notes    : the useNotesState() bundle
 *   widgetId : whose page it is, for the color it has in the Retro style
 *   onExit   : called on back-button click or Escape
 *   exitLabel: text shown next to the back arrow (e.g. "Notes" / "Widgets")
 *   exitAriaLabel: accessible name for the back button (defaults to "Back to {exitLabel}")
 */
export const NoteEditor = ({ notes, widgetId = "notes", onExit, exitLabel = "Notes", exitAriaLabel, isNoteMode = false }) => {
  const {
    localIdx,
    localNote,
    total,
    titleLine,
    bodyText,
    wordCount,
    clearNonce,
    handleTitleChange,
    handleBodyChange,
    goPrev,
    goNext,
    addNote,
    deleteNote,
    showClock,
    showWeather,
    dateFormat,
  } = notes;

  const tone = useRetroPage({ id: widgetId, type: "notes" });
  const titleRef = useRef(null);
  const bodyRef = useRef(null);
  const hasAutoFocusedRef = useRef(false);

  // ── Editor activation: preview first, Lexical on first use or when idle ──
  const [editorActive, setEditorActive] = useState(false);
  const waiting = useRef(null); // what to do with the editor once it is there
  /** Run `then(editor)` now, or as soon as the editor has loaded. */
  const withBody = useCallback((then) => {
    if (bodyRef.current) {
      then(bodyRef.current);
      return;
    }
    waiting.current = then;
    setEditorActive(true);
  }, []);
  const early = useRef([]); // keys pressed before the editor could take them
  const handleEditorReady = useCallback(() => {
    const then = waiting.current;
    waiting.current = null;
    if (!then) return;
    then(bodyRef.current);
    bodyRef.current.type(early.current);
    early.current = [];
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      // Focus is still where the page was opened from. In the page or a dialog a key is for that.
      if (!waiting.current || document.activeElement?.closest(".notes-fullscreen, [role=dialog], input, textarea")) return;
      if (e.key.length !== 1 && e.key !== "Enter" && e.key !== "Backspace") return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      early.current.push(e.key);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);
  const focusBody = useCallback(() => withBody((body) => body.focusEnd()), [withBody]);
  /** The preview was pressed: go on where the finger or the mouse is. */
  const enterPreview = useCallback((e) => {
    if (e.type === "pointerdown") {
      const { clientX, clientY } = e;
      withBody((body) => body.focusAt(clientX, clientY));
    } else if (!waiting.current) focusBody();
  }, [withBody, focusBody]);
  const focusTitle = useCallback(() => {
    const el = titleRef.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);
  useEffect(() => {
    if (editorActive) return undefined;
    loadLexicalEditor(); // start the download now; mounting waits
    const ric = globalThis.requestIdleCallback;
    if (ric) {
      const id = ric(() => setEditorActive(true), { timeout: EDITOR_IDLE_TIMEOUT_MS });
      return () => globalThis.cancelIdleCallback?.(id);
    }
    const id = setTimeout(() => setEditorActive(true), EDITOR_IDLE_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [editorActive]);

  // Weather is lifted here (single subscription) so we can know whether the
  // clock/date strip will render and position the focus session accordingly.
  const weather = useFocusWeather();
  const hasClockDate = showClock || (showWeather && weather);

  // Ready to write: in the title of an untitled note, else behind the last word.
  // Not on touch, where the keyboard would cover half of the note.
  useEffect(() => {
    if (hasAutoFocusedRef.current || byTouch()) return;
    hasAutoFocusedRef.current = true;
    if (!titleLine.trim()) titleRef.current?.focus();
    else focusBody();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Another note by a click: the next key goes into it. A key press stays on the button, to go on. */
  const showNote = (go) => () => {
    const byKey = document.activeElement?.matches(":focus-visible");
    if (!byKey && !byTouch()) waiting.current = (body) => body.focusEnd();
    go();
  };

  // Another note starts at its top.
  const pageRef = useRef(null);
  useLayoutEffect(() => {
    if (pageRef.current) pageRef.current.scrollTop = 0;
  }, [localNote.id]);

  // The app holds back what would open under a full-screen note.
  useEffect(() => {
    const { setNoteModeActive } = useUIStore.getState();
    setNoteModeActive(true);
    return () => setNoteModeActive(false);
  }, []);

  // Opened from the widget, the page covers the dashboard: Tab and screen readers
  // stay on the page. Menus and dialogs come after it in the document and work.
  const screenRef = useRef(null);
  useLayoutEffect(() => {
    if (isNoteMode) return undefined;
    const behind = [...document.body.children].filter((el) => el !== screenRef.current && !el.inert);
    behind.forEach((el) => { el.inert = true; });
    return () => behind.forEach((el) => { el.inert = false; });
  }, [isNoteMode]);

  // Escape leaves the note, unless it closes something on top of it or ends the
  // spelling of a word (Nepali and other input methods).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || e.isComposing || e.keyCode === 229) return;
      if (document.querySelector("dialog[open]")) return;
      onExit();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onExit]);

  const bodyPreview = (
    <NotePreview
      value={bodyText}
      placeholder={NOTES_COPY.body}
      className="lex-content"
      onActivate={enterPreview}
    />
  );

  const navControls = (
    <div className="notes-seg-track notes-fullscreen-nav">
      <SegBtn onClick={showNote(goPrev)} disabled={localIdx === 0} label="Previous note">
        <ChevronLeft size={12} />
      </SegBtn>
      <span className="notes-nav-counter">
        {localIdx + 1}/{total}
      </span>
      <SegBtn onClick={showNote(goNext)} disabled={localIdx >= total - 1} label="Next note">
        <ChevronRight size={12} />
      </SegBtn>

      <div className="notes-nav-divider" />

      <SegBtn onClick={() => { addNote(); focusTitle(); }} label="New note">
        <Plus size={13} />
      </SegBtn>

      <div className="notes-nav-divider" />

      <ConfirmButton
        onConfirm={total > 1 ? showNote(deleteNote) : () => {
          deleteNote();
          focusTitle();
        }}
        label={total <= 1 ? "Clear note" : "Delete note"}
        className="notes-seg-btn"
      >
        <DashLg size={12} />
      </ConfirmButton>
    </div>
  );

  return createPortal(
    <div
      ref={screenRef}
      className="fixed inset-0 flex flex-col notes-fullscreen"
      style={tone}
      {...(isNoteMode ? {} : { role: "dialog", "aria-modal": true, "aria-label": NOTES_COPY.page })}
    >
      <div className="notes-fullscreen-topbar">
        <Button variant="bare"
          onClick={onExit}
          aria-label={exitAriaLabel || `Back to ${exitLabel}`}
          className="notes-fullscreen-back-btn"
        >
          <ArrowLeft size={13} />
          <span>{exitLabel}</span>
        </Button>
        <div className="notes-fullscreen-ambient">
          {isNoteMode && (
            <NoteAmbientStrip
              showClock={showClock}
              showWeather={showWeather}
              dateFormat={dateFormat}
              weather={weather}
            />
          )}
        </div>
        {navControls}
        {isNoteMode && (
          <div className={`notes-focus-session${hasClockDate ? "" : " notes-focus-session--centered"}`}>
            <NoteFocusSession />
          </div>
        )}
      </div>

      <div ref={pageRef} className="notes-fullscreen-editor-wrap">
        <div className="notes-fullscreen-writing-col">
          <NoteTitle
            inputRef={titleRef}
            value={titleLine}
            onChange={handleTitleChange}
            onEnter={() => withBody((body) => body.focusStart())}
            onPasteBelow={(text) => withBody((body) => body.insertTop(text))}
          />
          {/* The editor is lazy. The preview stands in for it until it is there,
              and looks the same. */}
          <Suspense fallback={bodyPreview}>
            {editorActive ? (
              <LexicalEditor
                key={`${localNote.id}:${clearNonce}`}
                ref={bodyRef}
                value={bodyText}
                onChange={handleBodyChange}
                onReady={handleEditorReady}
                onLeaveTop={focusTitle}
                placeholder={NOTES_COPY.body}
                label={titleLine.trim() || `Note ${localIdx + 1}`}
                className="lex-content"
              />
            ) : (
              bodyPreview
            )}
          </Suspense>
        </div>
      </div>

      <div className="notes-fullscreen-footer">
        <span className="notes-word-count">{wordCount > 0 && NOTES_COPY.words(wordCount)}</span>
        <FormatButton withPage={withBody} />
      </div>
    </div>,
    document.body,
  );
};
