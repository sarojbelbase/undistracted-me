import { useState, useEffect, useRef, useCallback } from "react";
import { PauseFill, PlayFill } from '../../icons';
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults.js";
import { useDailyJoke } from "./useDailyJoke";
import { useDailyPicks } from "./useDailyPicks";
import { ExpressiveTitle } from "../../utilities/expressifyText.jsx";
import { MODE_OPTIONS } from "./modes";
import { lazyPanel } from "../lazyPanel";
import { useSwipeToNavigate } from "../../hooks/useSwipeToNavigate";
import { useWidgetSize } from "../WidgetSizeContext";
import { Button } from '../../components/ui/Button';

const SettingsPanel = lazyPanel(() => import("./Settings"), "DailysSettings");
const DailysSettings = SettingsPanel.Component;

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
        <AdaptiveText
          text={item.text}
          fontFamily='"Google Sans", ui-sans-serif, sans-serif'
          fontWeight={600}
          textLineHeight={1.15}
        />
      </div>

      <div className="dailys-footer">
        <span className="dailys-badge">
          {mode?.charAt(0).toUpperCase() + mode?.slice(1)}
        </span>
        {item.author && (
          <div className="dailys-author">
            <div className="dailys-author__bar" />
            <span className="truncate dailys-author__name">
              {item.author}
            </span>
          </div>
        )}
        <div className="ml-auto shrink-0 flex items-center gap-2">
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

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.dailys);
  // Sanitize the mode: fall back to "quote" for anything other than the three
  // known modes (corrupted/legacy settings could hold an arbitrary string).
  const rawMode = settings.mode ?? "quote";
  const mode = ["quote", "joke", "fact"].includes(rawMode) ? rawMode : "quote";
  const autoSlide = settings.autoSlide ?? true;
  const [paused, setPaused] = useState(false); // auto-slide pause (WCAG 2.2.2)

  const { joke, loading } = useDailyJoke();
  // Quote and fact data load on demand and today's pick is cached, so a
  // normal new tab imports neither list. Joke mode needs neither.
  const picks = useDailyPicks(mode !== "joke");

  const jokeFallback = FALLBACKS[getDailyIndex(FALLBACKS.length)];

  let item;
  if (mode === "joke") {
    item = {
      text: loading
        ? "Hold on, fetching today's humor…"
        : (joke ?? jokeFallback),
      meta: null,
    };
  } else if (!picks) {
    // First tab of the day while the list loads (a few ms): empty line.
    item = { text: "", meta: null };
  } else if (mode === "fact") {
    item = { ...picks.fact, meta: picks.fact.category };
  } else {
    item = { ...picks.quote, meta: picks.quote.category };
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

  const { cols, rows } = useWidgetSize();
  if (cols === 1 && rows === 1) {
    // Glance: just today's line, whole lines only (clamped, never cut mid-line).
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        className="relative overflow-hidden"
        onRemove={onRemove}
        settingsContent={settingsContent}
        settingsTitle="Daily Mode"
      >
        <div className="absolute inset-0 flex items-center p-4">
          <p
            style={{
              margin: 0,
              display: "-webkit-box",
              WebkitBoxOrient: "vertical",
              WebkitLineClamp: 4,
              overflow: "hidden",
              fontFamily: '"Google Sans", ui-sans-serif, sans-serif',
              fontWeight: 600,
              lineHeight: 1.2,
              fontSize: "clamp(0.7rem, 9cqmin, 0.95rem)",
              textWrap: "pretty",
              color: "var(--w-ink-1)",
            }}
          >
            {item.text}
          </p>
        </div>
      </BaseWidget>
    );
  }

  return (
    <BaseWidget
      preload={SettingsPanel.preload}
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
