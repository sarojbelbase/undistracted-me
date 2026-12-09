import {
  useState,
  useCallback,
} from "react";
import { BaseWidget } from "../BaseWidget";
import { useNotesState } from "../../hooks/useNotesState";
import { NoteEditor } from "../../components/notes/NoteEditor";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "../../icons";
import { Settings } from "./Settings";

// ─── Widget ───────────────────────────────────────────────────────────────────
export const Widget = ({ id, onRemove }) => {
  const notes = useNotesState(id);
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
