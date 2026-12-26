import {
  useState,
  useCallback,
  useRef,
  Suspense,
} from "react";
import { useWidgetSize } from "../WidgetSizeContext";
import { BaseWidget } from "../BaseWidget";
import { useNotesState } from "../../hooks/useNotesState";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "../../icons";
import { lazyPanel } from "../lazyPanel";
import { Textarea } from '../../components/ui/Textarea';
import { Button } from '../../components/ui/Button';
import { GlanceTile } from '../../components/ui/GlanceTile';
import config from './config';

const SettingsPanel = lazyPanel(() => import("./Settings"), "Settings");
const Settings = SettingsPanel.Component;
// The full-screen editor loads on hover or focus of whatever opens it.
const EditorPanel = lazyPanel(() => import("../../components/notes/NoteEditor"), "NoteEditor");
const NoteEditor = EditorPanel.Component;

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

  // Focus goes back to the button that opened the page.
  const openerRef = useRef(null);
  const openPage = useCallback((event) => {
    openerRef.current = event?.currentTarget ?? null;
    setMode("page");
  }, []);
  const close = useCallback(() => {
    setMode("widget");
    requestAnimationFrame(() => openerRef.current?.focus?.({ preventScroll: true }));
  }, []);

  const { cols, rows } = useWidgetSize();
  const isGlance = cols === 1 && rows === 1;

  // ── Widget card ───────────────────────────────────────────────────────────────
  const glanceTitle = titleLine.trim();
  const glanceCard = (
    <BaseWidget
      preload={SettingsPanel.preload}
      className="flex flex-col overflow-hidden"
      cardStyle={{ borderRadius: "14px" }}
      settingsTitle={config.title}
      settingsContent={
        <Settings
          showClock={showClock}
          showWeather={showWeather}
          dateFormat={dateFormat}
          onChange={updateSetting}
        />
      }
      onRemove={onRemove}
    >
      <GlanceTile
        label={glanceTitle || "New note"}
        sub={glanceTitle ? `${localIdx + 1} of ${total}` : "Tap to write"}
        ariaLabel="Open note in full screen"
        onClick={openPage}
        onPreload={EditorPanel.preload}
      />
    </BaseWidget>
  );

  const widgetCard = isGlance ? glanceCard : (
    <BaseWidget
      preload={SettingsPanel.preload}
      className="flex flex-col overflow-hidden"
      cardStyle={{ borderRadius: "14px" }}
      settingsTitle={config.title}
      settingsContent={
        <Settings
          showClock={showClock}
          showWeather={showWeather}
          dateFormat={dateFormat}
          onChange={updateSetting}
        />
      }
      onRemove={onRemove}
    >
      <div className="notes-top-bar">
        <span
          className={`notes-title-btn${titleLine.trim() ? "" : " notes-title-btn--empty"}`}
        >
          {titleLine.trim() || `Note ${localIdx + 1}`}
        </span>
        <div className="notes-top-actions">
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
          <Button variant="bare"
            type="button"
            className="notes-top-nav-btn um-hover-action"
            aria-label="Open in full screen"
            onClick={openPage}
            onPointerEnter={EditorPanel.preload}
            onFocus={EditorPanel.preload}
          >
            <ArrowUpRight size={14} />
          </Button>
        </div>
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
        <Suspense fallback={null}>
          <NoteEditor notes={notes} widgetId={id} onExit={close} exitLabel="Notes" exitAriaLabel="Back to widget" />
        </Suspense>
      )}
    </>
  );
};
