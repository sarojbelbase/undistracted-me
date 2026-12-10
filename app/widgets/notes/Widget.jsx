import {
  useState,
  useCallback,
} from "react";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import { useNotesState } from "../../hooks/useNotesState";
import { NoteEditor } from "../../components/notes/NoteEditor";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "../../icons";
import { Settings } from "./Settings";

// ─── Widget ───────────────────────────────────────────────────────────────────
export const Widget = ({ id, onRemove }) => {
  const notes = useNotesState(id);
  const { tier } = useWidgetSize();
  const preview = tier === 'xs' || tier === 's';
  const {
    localIdx,
    total,
    titleLine,
    bodyText,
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
      {preview ? (
        // Too small to type in: show the note and open the full-screen editor on tap.
        <button
          type="button"
          className="flex-1 min-h-0 w-full text-left p-3 overflow-hidden"
          style={{ background: 'none', border: 0, color: 'var(--w-ink-1)', cursor: 'pointer' }}
          aria-label="Open note"
          onClick={openPage}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <span className="block text-xs font-semibold truncate">
            {titleLine.trim() || `Note ${localIdx + 1}`}
          </span>
          <span
            className="block text-xs mt-1"
            style={{
              color: 'var(--w-ink-3)',
              display: '-webkit-box',
              WebkitBoxOrient: 'vertical',
              WebkitLineClamp: tier === 'xs' ? 4 : 2,
              overflow: 'hidden',
              whiteSpace: 'pre-wrap',
            }}
          >
            {bodyText || 'Empty note'}
          </span>
        </button>
      ) : (<>
      <div className="notes-top-bar">
        <div className="notes-top-nav um-hover-action">
          <button
            type="button"
            className="notes-top-nav-btn"
            aria-label="Previous note"
            onClick={goPrev}
            disabled={localIdx === 0}
          >
            <ChevronLeft size={13} />
          </button>
          <span className={`notes-top-count${total <= 1 ? " notes-top-count--muted" : ""}`}>
            {localIdx + 1}/{total}
          </span>
          <button
            type="button"
            className="notes-top-nav-btn"
            aria-label="Next note"
            onClick={goNext}
            disabled={localIdx >= total - 1}
          >
            <ChevronRight size={13} />
          </button>
        </div>
        <span
          className={`notes-title-btn${titleLine.trim() ? "" : " notes-title-btn--empty"}`}
        >
          {titleLine.trim() || `Note ${localIdx + 1}`}
        </span>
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
      </>)}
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
