import {
  useState,
  useRef,
  useCallback,
} from "react";
import { BaseWidget } from "../BaseWidget";
import { useNotesState } from "../../hooks/useNotesState";
import { NoteEditor } from "../../components/notes/NoteEditor";
import { Popup } from "../../components/ui/Popup";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "../../icons";
import { Settings } from "./Settings";

// ─── Per-note hue palette (cycles by note index) ─────────────────────────────
const NOTE_HUES = [
  "#F5C842", // warm yellow
  "#F4845F", // coral
  "#5EB88A", // sage
  "#5BA4CF", // sky
  "#B49FCC", // lavender
];

// ─── Nav dot (pagination dot with Popup tooltip) ──────────────────────────────
const NavDot = ({ active, label, onClick, hue }) => {
  const btnRef = useRef(null);
  const [anchor, setAnchor] = useState(null);
  return (
    <>
      <button
        ref={btnRef}
        onClick={onClick}
        aria-label={label}
        className={`notes-nav-dot${active ? " notes-nav-dot--active" : ""}`}
        style={active ? { background: hue } : undefined}
        onMouseEnter={() =>
          setAnchor(btnRef.current?.getBoundingClientRect() ?? null)
        }
        onMouseLeave={() => setAnchor(null)}
      />
      {anchor && (
        <Popup anchor={anchor} preferAbove className="px-2.5 py-1">
          <span className="notes-nav-counter" style={{ color: "var(--w-ink-2)", whiteSpace: "nowrap" }}>
            {label}
          </span>
        </Popup>
      )}
    </>
  );
};

// ─── Widget ───────────────────────────────────────────────────────────────────
export const Widget = ({ id, onRemove }) => {
  const notes = useNotesState(id);
  const {
    localNotes,
    localIdx,
    localText,
    total,
    titleLine,
    bodyText,
    wordCount,
    jumpTo,
    goPrev,
    goNext,
    handleWidgetTextChange,
    showClock,
    showWeather,
    dateFormat,
    updateSetting,
  } = notes;

  // ── Mode (widget card vs. full-screen editor) ──────────────────────────────
  const [mode, setMode] = useState("widget");

  const openPage = useCallback(() => setMode("page"), []);
  const close = useCallback(() => setMode("widget"), []);

  // ── Widget card ───────────────────────────────────────────────────────────────
  const widgetCard = (
    <BaseWidget
      className="flex flex-col overflow-hidden"
      cardStyle={{ borderRadius: "14px" }}
      settingsTitle="Notes"
      settingsContent={
        <Settings
          id={id}
          showClock={showClock}
          showWeather={showWeather}
          dateFormat={dateFormat}
          onChange={updateSetting}
        />
      }
      onRemove={onRemove}
    >
      <div className="notes-top-bar">
        <div className="notes-status-dots">
          {localNotes.map((note, i) => (
            <NavDot
              key={note.id || `dot-${i}`}
              active={i === localIdx}
              label={`Note ${i + 1} of ${total}`}
              onClick={() => jumpTo(i)}
              hue={NOTE_HUES[i % NOTE_HUES.length]}
            />
          ))}
        </div>
        <span
          className={`notes-title-btn${titleLine.trim() ? "" : " notes-title-btn--empty"}`}
        >
          {titleLine.trim() || `Note ${localIdx + 1}`}
        </span>
        {localText.trim() && (
          <span className="notes-word-count">
            {wordCount}w
          </span>
        )}
        <button
          type="button"
          className="notes-top-nav-btn um-hover-action"
          aria-label="Previous note"
          onClick={goPrev}
          disabled={localIdx === 0}
        >
          <ChevronLeft size={13} />
        </button>
        <button
          type="button"
          className="notes-top-nav-btn um-hover-action"
          aria-label="Next note"
          onClick={goNext}
          disabled={localIdx >= total - 1}
        >
          <ChevronRight size={13} />
        </button>
        <button
          type="button"
          className="notes-top-nav-btn um-hover-action"
          aria-label="Open in full screen"
          onClick={openPage}
        >
          <ArrowUpRight size={14} />
        </button>
      </div>

      <div className="notes-writing-surface">
        <textarea
          id="notes-body"
          name="notes-body"
          className="notes-textarea"
          value={bodyText}
          onChange={handleWidgetTextChange}
          placeholder="New Note…"
          style={{ flex: 1 }}
        />
      </div>
    </BaseWidget>
  );

  return (
    <>
      {widgetCard}
      {mode === "page" && (
        <NoteEditor notes={notes} onExit={close} exitLabel="Notes" exitAriaLabel="Back to widget" />
      )}
    </>
  );
};
