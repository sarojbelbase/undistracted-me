import {
  useState,
  useCallback,
} from "react";
import { useWidgetSize } from "../WidgetSizeContext";
import { BaseWidget } from "../BaseWidget";
import { useNotesState } from "../../hooks/useNotesState";
import { NoteEditor } from "../../components/notes/NoteEditor";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "../../icons";
import { lazyPanel } from "../lazyPanel";
import { Textarea } from '../../components/ui/Textarea';
import { Button } from '../../components/ui/Button';

const SettingsPanel = lazyPanel(() => import("./Settings"), "Settings");
const Settings = SettingsPanel.Component;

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

  const { cols, rows } = useWidgetSize();
  const isGlance = cols === 1 && rows === 1;

  // ── Widget card ───────────────────────────────────────────────────────────────
  const glanceTitle = titleLine.trim();
  const glanceCard = (
    <BaseWidget
      preload={SettingsPanel.preload}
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
      <Button variant="bare"
        type="button"
        className="um-glance"
        aria-label="Open note in full screen"
        onClick={openPage}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span
          className="um-glance__value"
          style={{
            fontSize: "clamp(0.95rem, 15cqmin, 1.4rem)",
            fontWeight: 700,
            lineHeight: 1.25,
            letterSpacing: "normal",
            maxWidth: "100%",
            overflowWrap: "anywhere",
            display: "-webkit-box",
            WebkitBoxOrient: "vertical",
            WebkitLineClamp: 4,
            overflow: "hidden",
            ...(glanceTitle ? undefined : { color: "var(--w-ink-5)" }),
          }}
        >
          {glanceTitle || "Empty note"}
        </span>
        <span className="um-glance__text">
          <span className="um-glance__label">{glanceTitle ? `Note ${localIdx + 1} of ${total}` : "Tap to write"}</span>
        </span>
      </Button>
    </BaseWidget>
  );

  const widgetCard = isGlance ? glanceCard : (
    <BaseWidget
      preload={SettingsPanel.preload}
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
          <Button variant="bare"
            type="button"
            className="notes-top-nav-btn"
            aria-label="Previous note"
            onClick={goPrev}
            disabled={localIdx === 0}
          >
            <ChevronLeft size={13} />
          </Button>
          <span className={`notes-top-count${total <= 1 ? " notes-top-count--muted" : ""}`}>
            {localIdx + 1}/{total}
          </span>
          <Button variant="bare"
            type="button"
            className="notes-top-nav-btn"
            aria-label="Next note"
            onClick={goNext}
            disabled={localIdx >= total - 1}
          >
            <ChevronRight size={13} />
          </Button>
        </div>
        <span
          className={`notes-title-btn${titleLine.trim() ? "" : " notes-title-btn--empty"}`}
        >
          {titleLine.trim() || `Note ${localIdx + 1}`}
        </span>
        <Button variant="bare"
          type="button"
          className="notes-top-nav-btn um-hover-action"
          aria-label="Open in full screen"
          onClick={openPage}
        >
          <ArrowUpRight size={14} />
        </Button>
      </div>

      <div className="notes-writing-surface">
        <Textarea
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
