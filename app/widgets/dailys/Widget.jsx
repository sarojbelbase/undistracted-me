import { useState, useEffect, useRef, useCallback } from "react";
import { PauseFill, PlayFill } from '../../icons';
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults.js";
import { QUOTES } from "../../data/quotes";
import { FACTS } from "../../data/facts";
import { useDailyJoke } from "./useDailyJoke";
import { ExpressiveTitle } from "../../utilities/expressifyText.jsx";
import { DailysSettings, MODE_OPTIONS } from "./Settings";
import { useSwipeToNavigate } from "../../hooks/useSwipeToNavigate";
import { useWidgetSize } from "../WidgetSizeContext";

const getDailyIndex = (len) => Math.floor(Date.now() / 86_400_000) % len;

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
        <button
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

const AdaptiveText = ({ text, fontFamily, fontWeight, textLineHeight }) => {
  const containerRef = useRef(null);
  const [area, setArea] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setArea({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "flex-start",
        overflow: "hidden",
      }}
    >
      {area.w > 0 && area.h > 0 ? (
        <ExpressiveTitle
          title={text}
          areaWidth={area.w}
          areaHeight={area.h}
          onClick={() => { }}
          fontFamily={fontFamily}
          fontWeight={fontWeight}
          textLineHeight={textLineHeight}
        />
      ) : null}
    </div>
  );
};

const CarouselCard = ({ item, mode, onNext, onPrev, onSelect, paused, onTogglePause }) => {
  const { dragX, releasing, handlers } = useSwipeToNavigate({ onNext, onPrev });
  const { cols, tier } = useWidgetSize();
  // 2x2 is too narrow for badge, author and controls in one row: the author
  // moves onto its own line under the text.
  const authorOwnLine = tier === 'm' && cols <= 2 && !!item.author;

  return (
    <div
      className="absolute inset-0 select-none flex flex-col p-4 dailys-card"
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
    >
      <div className="dailys-text-area">
        {tier === 'xs' ? (
          <p
            style={{
              margin: 0,
              fontFamily: '"Google Sans", ui-sans-serif, sans-serif',
              fontWeight: 600,
              fontSize: '12cqmin',
              lineHeight: 1.2,
              color: 'var(--w-ink-3)',
              display: '-webkit-box',
              WebkitBoxOrient: 'vertical',
              WebkitLineClamp: 5,
              overflow: 'hidden',
              overflowWrap: 'anywhere',
            }}
          >{item.text}</p>
        ) : <AdaptiveText
          text={item.text}
          fontFamily='"Google Sans", ui-sans-serif, sans-serif'
          fontWeight={600}
          textLineHeight={1.15}
        />}
      </div>

      {authorOwnLine && (
        <div className="dailys-author" style={{ flex: '0 0 auto', justifyContent: 'flex-start', paddingBottom: '0.375rem' }}>
          <div className="dailys-author__bar" />
          <span className="truncate dailys-author__name">{item.author}</span>
        </div>
      )}

      <div className="dailys-footer">
        <span className="dailys-badge">
          {mode?.charAt(0).toUpperCase() + mode?.slice(1)}
        </span>
        {item.author && !authorOwnLine && (
          <div className="dailys-author">
            <div className="dailys-author__bar" />
            <span className="truncate dailys-author__name">
              {item.author}
            </span>
          </div>
        )}
        <div className="ml-auto shrink-0 flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onTogglePause(); }}
            aria-label={paused ? 'Resume auto-slide' : 'Pause auto-slide'}
            className="dailys-pause-btn"
          >
            {paused ? <PlayFill size={11} /> : <PauseFill size={11} />}
          </button>
          <CarouselNav mode={mode} onSelect={onSelect} />
        </div>
      </div>
    </div>
  );
};

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.dailys);
  // Sanitize the mode: fall back to "quote" for anything other than the three
  // known modes (corrupted/legacy settings could hold an arbitrary string).
  const rawMode = settings.mode ?? "quote";
  const mode = ["quote", "joke", "fact"].includes(rawMode) ? rawMode : "quote";
  const autoSlide = settings.autoSlide ?? true;
  const [paused, setPaused] = useState(false); // auto-slide pause (WCAG 2.2.2)

  const { joke, loading } = useDailyJoke();
  const quote = QUOTES[getDailyIndex(QUOTES.length)];
  const fact = FACTS[getDailyIndex(FACTS.length)];

  const jokeFallback = FALLBACKS[getDailyIndex(FALLBACKS.length)];

  let item;
  if (mode === "joke") {
    item = {
      text: loading
        ? "Hold on, fetching today's humor…"
        : (joke ?? jokeFallback),
      meta: null,
    };
  } else if (mode === "fact") {
    item = { ...fact, meta: fact.category };
  } else {
    item = { ...quote, meta: quote.category };
  }

  const onNext = useCallback(() => {
    const idx = MODE_OPTIONS.findIndex((m) => m.value === mode);
    const nextMode = MODE_OPTIONS[(idx + 1) % MODE_OPTIONS.length].value;
    updateSetting("mode", nextMode);
  }, [mode, updateSetting]);

  const onPrev = useCallback(() => {
    const idx = MODE_OPTIONS.findIndex((m) => m.value === mode);
    const prevMode =
      MODE_OPTIONS[(idx - 1 + MODE_OPTIONS.length) % MODE_OPTIONS.length].value;
    updateSetting("mode", prevMode);
  }, [mode, updateSetting]);

  useEffect(() => {
    if (!autoSlide || paused) return;
    const timer = setInterval(onNext, 30_000);
    return () => clearInterval(timer);
  }, [onNext, autoSlide, paused]);

  const settingsContent = (
    <DailysSettings
      mode={mode}
      autoSlide={autoSlide}
      onChange={(key, val) => updateSetting(key, val)}
    />
  );

  return (
    <BaseWidget
      className="relative overflow-hidden"
      onRemove={onRemove}
      settingsContent={settingsContent}
      settingsTitle="Daily Mode"
    >
      <CarouselCard
        item={item}
        mode={mode}
        onNext={onNext}
        onPrev={onPrev}
        onSelect={(m) => updateSetting("mode", m)}
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
      />
    </BaseWidget>
  );
};
