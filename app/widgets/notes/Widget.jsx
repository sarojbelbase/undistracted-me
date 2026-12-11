import {
  useState,
  useCallback,
} from "react";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import { useNotesState } from "../../hooks/useNotesState";
import { NoteEditor } from "../../components/notes/NoteEditor";
import { ChevronLeft, ChevronRight, ArrowUpRight, StickyFill } from "../../icons";
import { EmptyFace } from "../tasks/EmptyFace";
import "../tasks/faces.scss";
import "./face.scss";
import { Settings } from "./Settings";

// ─── Widget ───────────────────────────────────────────────────────────────────
export const Widget = ({ id, onRemove }) => {
  const notes = useNotesState(id);
  const { cols, rows } = useWidgetSize();
  // 1x1 and 2x1 are read-only previews; 2x2 and up hold the editor.
  const preview = rows === 1;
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

  const noteIsEmpty = !titleLine.trim() && !bodyText.trim();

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
      {preview && noteIsEmpty ? (
        <EmptyFace
          cols={cols}
          rows={rows}
          icon={<StickyFill size={16} />}
          line="Empty note"
          action="Write"
          verb="Write"
          ariaLabel="Open note"
          onAction={openPage}
        />
      ) : preview ? (
        // Too small to type in: show the note and open the full-screen editor on tap.
        <button
          type="button"
          className={`notes-preview${cols === 1 ? " notes-preview--narrow" : ""}`}
          aria-label="Open note"
          onClick={openPage}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <span className={`notes-preview__title${titleLine.trim() ? "" : " notes-preview__title--empty"}`}>
            {titleLine.trim() || `Note ${localIdx + 1}`}
          </span>
          {bodyText.trim() && <span className="notes-preview__body">{bodyText.trim()}</span>}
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

      <div className={`notes-writing-surface${cols >= 3 && rows >= 3 ? " notes-writing-surface--lg" : ""}`}>
        <textarea
          id="notes-body"
          name="notes-body"
          className="notes-textarea"
          value={bodyText}
          onChange={handleWidgetTextChange}
          placeholder="New note…"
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
