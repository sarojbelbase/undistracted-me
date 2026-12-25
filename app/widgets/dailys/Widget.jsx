import { useState, useEffect, useCallback } from "react";
import { PauseFill, PlayFill } from '../../icons';
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults.js";
import { useDailyJoke } from "./useDailyJoke";
import { useDailyPicks } from "./useDailyPicks";
import { HEADLINE_FACE, UI_FACE, useFitLayout } from "../../hooks/useFitText";
import { MODE_OPTIONS } from "./modes";
import { lazyPanel } from "../lazyPanel";
import { useSwipeToNavigate } from "../../hooks/useSwipeToNavigate";
import { useWidgetSize } from "../WidgetSizeContext";
import { Button } from '../../components/ui/Button';
import config from './config';
import { NoInternet, OfflineMark } from '../../components/ui/NoInternet';

const SettingsPanel = lazyPanel(() => import("./Settings"), "DailysSettings");
const DailysSettings = SettingsPanel.Component;

const getDailyIndex = (len) => Math.floor(Date.now() / 86_400_000) % len;

/** The mode `by` places on from `mode`, round and round. */
const modeFrom = (mode, by) => {
  const at = MODE_OPTIONS.findIndex((m) => m.value === mode);
  return MODE_OPTIONS[(at + by + MODE_OPTIONS.length) % MODE_OPTIONS.length].value;
};

// Static joke fallbacks: module scope so they're not reallocated each render.
const FALLBACKS = [
  "The joke API is down. Which is itself kind of a joke.",
  "No joke today. The internet is on a coffee break.",
  "Failed to fetch humor. Refresh your browser.",
];

const CarouselNav = ({ mode, onSelect }) => {
  const index = Math.max(
    0,
    MODE_OPTIONS.findIndex((m) => m.value === mode),
  );

  return (
    <div
      aria-label="Mode navigation"
      className="dailys-nav"
    >
      {MODE_OPTIONS.map((m, k) => (
        <Button variant="bare"
          key={m.value}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(m.value);
          }}
          aria-label={`Switch to ${m.label}`}
          aria-current={k === index ? 'true' : undefined}
          title={`Switch to ${m.label}`}
          className={`dailys-nav__dot ${k === index ? "dailys-nav__dot--active" : "dailys-nav__dot--inactive"}`}
        />
      ))}
    </div>
  );
};

/** Today's line fills the card, whatever its length. Long lines get smaller, never cut off. */
const LINE = {
  family: UI_FACE,
  weight: 600,
  letterSpacing: 0.005,
  lineHeight: [1.15, 1.35],
  min: 10,
};
/** Smaller type that still reads, before any word is left out. */
const LAST_LINE = { family: HEADLINE_FACE, letterSpacing: 0.005, lineHeight: [1, 1.25], min: 10 };

/**
 * Never part of a quote where a whole one fits: today's, then the day's short
 * one, then today's in smaller type (a joke has no second choice).
 */
const pickWhole = (types, item, spare) => (fit) => {
  const choices = [
    ...types.map((type) => [item, type]),
    ...types.map((type) => [spare, type]),
    [item, LAST_LINE],
  ];
  for (const [entry, type] of choices) {
    const line = entry && fit.whole(entry.text, type);
    if (line) return { entry, line };
  }
  const line = fit(item.text, types.at(-1));
  return line && { entry: item, line };
};

const useWholeLine = (types, item, spare) => useFitLayout(pickWhole(types, item, spare), [item.text, spare?.text]);

const FittedLine = ({ view }) => view && (
  <p style={view.line.style} title={view.line.shortened ? view.entry.text : undefined}>{view.line.text}</p>
);

const BADGE = { family: UI_FACE, weight: 600, letterSpacing: 0.025, lineHeight: 1.5, min: 10.4, max: 10.4, maxLines: 1 };
const BADGE_INSET = 28; // padding of .dailys-badge and the gap after it
const AUTHOR = { family: UI_FACE, weight: 600, lineHeight: 1.1, min: 8.5, max: 10, maxLines: 2 };
const AUTHOR_INSET = 12; // .dailys-author__bar and the gap after it

/** An author already tells that the line is a quote, so a long name gets the badge's room. */
const layOutInfo = (kind, author) => (fit, { width }) => {
  const badge = fit(kind, BADGE);
  if (!author) return { badge };
  const room = width - AUTHOR_INSET;
  const beside = badge && fit.whole(author, { ...AUTHOR, min: AUTHOR.max, maxLines: 1, width: room - badge.width - BADGE_INSET });
  return beside ? { badge, author: beside } : { author: fit(author, { ...AUTHOR, width: room }) };
};

const Info = ({ kind, author }) => {
  const [ref, view] = useFitLayout(layOutInfo(kind, author), [kind, author]);
  return (
    <div ref={ref} className="dailys-info">
      {view?.badge && <span className="dailys-badge" style={view.badge.style}>{view.badge.text}</span>}
      {view?.author && (
        <div className="dailys-author">
          <div className="dailys-author__bar" />
          <span className="dailys-author__name" style={view.author.style} title={view.author.shortened ? author : undefined}>
            {view.author.text}
          </span>
        </div>
      )}
    </div>
  );
};

const CARD_TYPES = [LINE];

const CarouselCard = ({ item, spare, mode, onNext, onPrev, onSelect, paused, onTogglePause, notice, mark }) => {
  const { dragX, releasing, handlers } = useSwipeToNavigate({ onNext, onPrev });
  const [lineRef, view] = useWholeLine(CARD_TYPES, item, spare);

  return (
    <div
      className="absolute inset-0 select-none flex flex-col px-5 pt-5 pb-3.5 dailys-card"
      style={{
        transform: dragX
          ? `translateX(${dragX}px) rotate(${dragX * 0.01}deg)`
          : "none",
        transition: releasing
          ? "transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)"
          : "none",
      }}
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
    >
      <div ref={lineRef} className="dailys-text-area">
        {notice ?? <FittedLine view={view} />}
      </div>

      <div className="dailys-footer">
        <Info kind={mode.charAt(0).toUpperCase() + mode.slice(1)} author={view?.entry.author} />
        <div className="ml-auto shrink-0 flex items-center gap-2">
          {mark}
          <Button variant="bare"
            type="button"
            onClick={(e) => { e.stopPropagation(); onTogglePause(); }}
            aria-label={paused ? 'Resume auto-slide' : 'Pause auto-slide'}
            className="dailys-pause-btn"
          >
            {paused ? <PlayFill size={11} /> : <PauseFill size={11} />}
          </Button>
          <CarouselNav mode={mode} onSelect={onSelect} />
        </div>
      </div>
    </div>
  );
};

// ─── 1x1 ─────────────────────────────────────────────────────────────────────

const TILE_LINE = { family: UI_FACE, weight: 600, lineHeight: [1.15, 1.35], min: 11.25 };
const TILE_LONG_LINE = { family: HEADLINE_FACE, letterSpacing: 0.005, lineHeight: [1, 1.25], min: 12 };

/** The line fills the tile. The condensed face holds half as much text again. */
const TILE_TYPES = [TILE_LINE, TILE_LONG_LINE];

const Tile = ({ item, spare, notice, mark }) => {
  const [ref, view] = useWholeLine(TILE_TYPES, item, spare);
  return (
    <div ref={ref} className="dailys-tile">
      {notice ?? <FittedLine view={view} />}
      {mark}
    </div>
  );
};

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.dailys);
  // Sanitize the mode: fall back to "quote" for anything other than the three
  // known modes (corrupted/legacy settings could hold an arbitrary string).
  const rawMode = settings.mode ?? "quote";
  const savedMode = ["quote", "joke", "fact"].includes(rawMode) ? rawMode : "quote";
  // Auto-slide only changes what is shown: saving it would rewrite the settings
  // of every widget, notes included, twice a minute. A newly saved mode wins.
  const [slide, setSlide] = useState(null); // { from, to }
  const mode = slide?.from === savedMode ? slide.to : savedMode;
  const autoSlide = settings.autoSlide ?? true;
  const [paused, setPaused] = useState(false); // auto-slide pause (WCAG 2.2.2)

  const { joke, loading, offline, savedAt } = useDailyJoke();
  // Quote and fact data load on demand and today's pick is cached, so a
  // normal new tab imports neither list. Joke mode needs neither.
  const picks = useDailyPicks(mode !== "joke");

  const jokeFallback = FALLBACKS[getDailyIndex(FALLBACKS.length)];

  let item;
  let spare; // a short line for a tile too small for today's
  if (mode === "joke") {
    item = {
      text: loading
        ? "Hold on, fetching today's humor"
        : (joke ?? jokeFallback),
      meta: null,
    };
  } else if (!picks) {
    // First tab of the day while the list loads (a few ms): empty line.
    item = { text: "", meta: null };
  } else if (mode === "fact") {
    item = { ...picks.fact, meta: picks.fact.category };
    spare = picks.shortFact;
  } else {
    item = { ...picks.quote, meta: picks.quote.category };
    spare = picks.shortQuote;
  }

  // Jokes come from the internet, quotes and facts are built in.
  const stale = mode === "joke" && offline;
  const missing = stale && !joke;
  const mark = stale && !missing && <OfflineMark at={savedAt} />;

  // A mode picked by hand is kept.
  const pickMode = useCallback((next) => {
    setSlide(null);
    updateSetting("mode", next);
  }, [updateSetting]);
  const onNext = useCallback(() => pickMode(modeFrom(mode, 1)), [mode, pickMode]);
  const onPrev = useCallback(() => pickMode(modeFrom(mode, -1)), [mode, pickMode]);

  useEffect(() => {
    if (!autoSlide || paused) return;
    let timer;
    // No timer in a hidden tab: nobody is reading.
    const arm = () => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(() => setSlide({ from: savedMode, to: modeFrom(mode, 1) }), 30_000);
    };
    arm();
    document.addEventListener("visibilitychange", arm);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", arm);
    };
  }, [mode, savedMode, autoSlide, paused]);

  const settingsContent = (
    <DailysSettings
      mode={mode}
      autoSlide={autoSlide}
      onChange={(key, val) => (key === "mode" ? pickMode(val) : updateSetting(key, val))}
    />
  );

  const { cols, rows } = useWidgetSize();
  const short = rows === 1 && cols > 1;
  const notice = missing ? <NoInternet size="sm" compact={rows === 1} row={short} /> : undefined;
  if (cols === 1 && rows === 1) {
    // Glance: just today's line.
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        className="relative overflow-hidden"
        onRemove={onRemove}
        settingsContent={settingsContent}
        settingsTitle={config.title}
      >
        <Tile item={item} spare={spare} notice={notice} mark={mark} />
      </BaseWidget>
    );
  }

  return (
    <BaseWidget
      preload={SettingsPanel.preload}
      className="relative overflow-hidden"
      onRemove={onRemove}
      settingsContent={settingsContent}
      settingsTitle={config.title}
    >
      <CarouselCard
        item={item}
        spare={spare}
        notice={notice}
        mark={mark}
        mode={mode}
        onNext={onNext}
        onPrev={onPrev}
        onSelect={pickMode}
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
      />
    </BaseWidget>
  );
};
