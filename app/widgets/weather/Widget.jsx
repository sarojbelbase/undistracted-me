import { useState, useEffect, useRef, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import config from "./config";
import { useWidgetSettings } from "../useWidgetSettings";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults.js";
import { Settings } from "./Settings";
import { GeoAlt, ArrowClockwise, SunriseFill, SunsetFill } from '../../icons';
import { TooltipBtn } from "../../components/ui/TooltipBtn";
import { BaseSettingsModal } from "../BaseSettingsModal";
import { EmptyFace } from "./EmptyFace";

import { getSunTimes } from "../../utilities/sunTime";
import { onClockTick } from "../../utilities/sharedClock";

// ── Solar event logic ─────────────────────────────────────────────────────────
/**
 * Returns the single *next* solar event for the given coordinates:
 *  - Before today's sunrise  → today's sunrise, label "sunrise"
 *  - Daytime (between events) → today's sunset,  label "sunset"
 *  - Past today's sunset      → tomorrow's sunrise, label "tmr"
 */
function getNextSunEvent(lat, lon) {
  const now = new Date();
  const today = getSunTimes(lat, lon, now);
  if (!today) return null;
  if (now < today.sunrise) {
    return { time: today.sunrise, label: "sunrise", isSunrise: true };
  }
  if (now < today.sunset) {
    return { time: today.sunset, label: "sunset", isSunrise: false };
  }
  const tmrDate = new Date(now);
  tmrDate.setDate(tmrDate.getDate() + 1);
  const tmr = getSunTimes(lat, lon, tmrDate);
  if (!tmr) return null;
  return { time: tmr.sunrise, label: "tmr", isSunrise: true };
}

/** Formats a human-readable duration until a solar event, e.g. "in 47m", "in 1h 30m". */
function fmtSunDuration(eventTime) {
  const diffMin = Math.max(0, Math.round((eventTime - Date.now()) / 60000));
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h > 0) return `in ${h}h ${m}m`;
  return `in ${m}m`;
}

import {
  getWeatherIcon,
  getAQILevel,
} from "./utils.jsx";
import { useLocationStore } from "../../store/useLocationStore";
import { useWeather } from "../../hooks/useWeather";
import { getWeatherQuip } from "../../data/weatherQuips";
import {
  WeatherAtmosphere,
  getAtmosphereLabel,
} from "../../components/ui/WeatherAtmosphere.jsx";
import { Popup } from "../../components/ui/Popup.jsx";

// ── Shared bits ───────────────────────────────────────────────────────────────
const clip1 = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 };
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// Face selector: which of the four layouts a card size gets.
//   xs 1x1 glance · strip 2x1 · wide 3x2 (two columns) · card 2x2 (and any other)
const faceFor = (cols, rows) => {
  if (cols === 1 && rows === 1) return "xs";
  if (rows === 1) return "strip";
  if (cols >= 3) return "wide";
  return "card";
};

// ── Skeleton blocks ───────────────────────────────────────────────────────────

const Bone = ({ width, height, className = "" }) => (
  <div
    className={`animate-pulse rounded ${className}`}
    style={{ width, height, backgroundColor: "var(--panel-bg)", flexShrink: 0 }}
  />
);

const ExpressiveSkeleton = () => (
  <div
    className="flex flex-col w-full h-full min-w-0 justify-center"
    style={{ gap: "0.4rem" }}
  >
    <Bone width="7rem" height="1.4rem" />
    <Bone width="5.5rem" height="1.1rem" />
    <Bone width="4.5rem" height="1.1rem" />
    <Bone width="6rem" height="1.1rem" className="mt-1" />
    <Bone width="9rem" height="0.75rem" className="mt-1" />
  </div>
);

// Same silhouette as the loaded face at each size, so nothing jumps on load.
const MinimalSkeleton = ({ face }) => {
  if (face === "xs") {
    return (
      <div className="flex flex-col w-full h-full animate-pulse" style={{ gap: 6 }}>
        <Bone width="1.25rem" height="1.25rem" className="rounded-full" />
        <div style={{ flex: 1 }} />
        <Bone width="3.2rem" height="2.1rem" className="rounded-lg" />
        <Bone width="2.4rem" height="0.6rem" />
      </div>
    );
  }
  if (face === "strip") {
    return (
      <div className="flex items-center w-full h-full animate-pulse" style={{ gap: 14 }}>
        <Bone width="4rem" height="2.8rem" className="rounded-lg" />
        <div className="flex flex-col" style={{ gap: 8 }}>
          <Bone width="5.5rem" height="0.9rem" />
          <Bone width="4rem" height="0.75rem" />
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col w-full h-full animate-pulse">
      <div className="flex items-center gap-2.5">
        <Bone width="1.5rem" height="1.5rem" className="rounded-lg" />
        <Bone width="6rem" height="0.95rem" />
      </div>
      <div style={{ flex: 1 }} />
      <Bone width="6.5rem" height="4rem" className="rounded-xl" />
      <div style={{ flex: 1 }} />
      <Bone width="5.5rem" height="1.3rem" className="rounded-lg" />
    </div>
  );
};

// ── Sunrise / Sunset strip ────────────────────────────────────────────────────
const fmtSunTime = (d) =>
  d
    .toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();


// ── AQI breathing-dot badge ──────────────────────────────────────────────────
/**
 * A pulsing coloured dot + AQI number that reveals a popup with the level
 * label and PM2.5 reading on hover. Used in both Minimal and Expressive views.
 */
const AQIBadge = ({ value, pm25, variant = 'label' }) => {
  const ref = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const level = getAQILevel(value);
  if (!level || value == null) return null;

  // Two visual variants share the dot + hover-popup anatomy:
  //   'label'    → dot + level label                       (minimal view)
  //   'extended' → dot + number + label side-by-side       (expressive view)
  const isExtended = variant === 'extended';
  const dotSize = isExtended ? 5 : 6;
  const gap = isExtended ? '0.3em' : '0.25em';

  return (
    <>
      <div
        ref={ref}
        role="img"
        aria-label={`Air quality: ${level.label}, AQI ${value}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap,
          cursor: 'default',
          flexShrink: 0,
          userSelect: 'none',
        }}
        onMouseEnter={() =>
          setAnchor(ref.current?.getBoundingClientRect() ?? null)
        }
        onMouseLeave={() => setAnchor(null)}
      >
        {/* Breathing dot: colour encodes severity at a glance */}
        <span
          aria-hidden
          style={{
            display: 'inline-block',
            width: dotSize,
            height: dotSize,
            borderRadius: '50%',
            backgroundColor: level.color,
            flexShrink: 0,
            animation: 'aqi-breathe 2.8s ease-in-out infinite',
          }}
        />
        {isExtended ? (
          <>
            <span
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                color: level.color,
                lineHeight: 1,
              }}
            >
              {value}
            </span>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 500,
                color: 'var(--w-ink-5)',
                lineHeight: 1,
              }}
            >
              {level.label}
            </span>
          </>
        ) : (
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 600,
              color: level.color,
              lineHeight: 1,
            }}
          >
            {level.label}
          </span>
        )}
      </div>

      {/* Hover popup: shows level label + PM2.5 */}
      {anchor && (
        <Popup anchor={anchor} preferAbove className="px-2.5 py-1.5">
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              color: level.color,
              whiteSpace: 'nowrap',
            }}
          >
            {level.label}
          </div>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: 500,
              color: 'var(--w-ink-4)',
              marginTop: '1px',
              whiteSpace: 'nowrap',
            }}
          >
            AQI {value}
            {pm25 != null ? ` · PM2.5 ${pm25} μg/m³` : ''}
          </div>
        </Popup>
      )}
    </>
  );
};


// ── Forecast duration label ────────────────────────────────────────────────────
function getForecastLabel(forecast) {
  const h = forecast.hours;
  if (forecast.type === "clearing" || forecast.type === "incoming")
    return `in ${h}hrs`;
  return `for next ${h}hrs`;
}

const forecastHeadline = (f) =>
  f.type === "clearing" ? "Clearing up" : cap(f.description);
const forecastWhen = (f) => {
  const unit = f.hours === 1 ? "hr" : "hrs";
  return f.type === "clearing" || f.type === "incoming"
    ? `in ${f.hours} ${unit}`
    : `next ${f.hours} ${unit}`;
};

// ── Widget state faces (no location / error) ──────────────────────────────────
const LocationFace = ({ cols, rows, onAction }) => (
  <EmptyFace
    cols={cols}
    rows={rows}
    icon={<GeoAlt size={18} />}
    line="Set a location"
    verb="Set location"
    actionLabel="Choose city"
    onAction={onAction}
  />
);

const ErrorFace = ({ cols, rows, onRetry }) => (
  <EmptyFace
    cols={cols}
    rows={rows}
    icon={<ArrowClockwise size={16} />}
    line="Couldn't load weather"
    verb="Retry"
    actionLabel="Try again"
    onAction={onRetry}
  />
);

// ── Minimal mode ────────────────────────────────────────────────────────────
const Temp = ({ weather, unitLabel, style }) => (
  <div
    aria-label={`${weather.temperature} degrees ${unitLabel === "C" ? "Celsius" : "Fahrenheit"}`}
    style={{
      fontWeight: 600,
      lineHeight: 1,
      letterSpacing: "-0.04em",
      color: "var(--w-ink-1)",
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {weather.temperature}°
  </div>
);

const SunGlyph = ({ rise, size = 11 }) =>
  rise ? (
    <SunriseFill size={size} style={{ color: "var(--w-sunrise)", flexShrink: 0 }} />
  ) : (
    <SunsetFill size={size} style={{ color: "var(--w-sunset)", flexShrink: 0 }} />
  );

const Detail = ({ label, children, first = false }) => (
  <div
    style={{
      minWidth: 0,
      paddingTop: first ? 0 : "0.55rem",
      borderTop: first ? "none" : "1px solid var(--w-divider)",
    }}
  >
    <div style={{ ...clip1, fontSize: "0.66rem", fontWeight: 500, color: "var(--w-ink-5)", lineHeight: 1.2 }}>
      {label}
    </div>
    <div style={{ ...clip1, fontSize: "0.95rem", fontWeight: 650, color: "var(--w-ink-1)", lineHeight: 1.3 }}>
      {children}
    </div>
  </div>
);

const MinimalView = ({
  weather,
  cityShort,
  unitLabel,
  aqi,
  showAQI,
  sunEvent,
  showSunTimes,
  face,
  sunTimes,
  forecast,
}) => {
  const aqiLevel = showAQI && aqi?.value != null ? getAQILevel(aqi.value) : null;
  const cityLabel = cityShort || (unitLabel === "C" ? "°C" : "°F");
  const root = { height: "100%", width: "100%", minHeight: 0, letterSpacing: "-0.01em" };

  // 1x1: icon, temperature, city.
  if (face === "xs") {
    return (
      <div className="weather-minimal flex flex-col" style={root}>
        <div style={{ opacity: 0.9, lineHeight: 0 }}>{getWeatherIcon(weather.code, weather.isDay, 20)}</div>
        <div style={{ flex: 1, display: "flex", alignItems: "center", minHeight: 0 }}>
          <Temp weather={weather} unitLabel={unitLabel} style={{ fontSize: "40cqmin" }} />
        </div>
        <div style={{ ...clip1, fontSize: "0.72rem", fontWeight: 600, color: "var(--w-ink-3)", lineHeight: 1.2 }}>
          {cityLabel}
        </div>
      </div>
    );
  }

  // 2x1: temperature left; icon, condition and city right.
  if (face === "strip") {
    return (
      <div className="weather-minimal flex items-center" style={{ ...root, gap: 14 }}>
        <Temp weather={weather} unitLabel={unitLabel} style={{ fontSize: "62cqh", flexShrink: 0 }} />
        <div className="flex flex-col" style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <div className="flex items-center" style={{ gap: 6, minWidth: 0 }}>
            <span style={{ opacity: 0.9, lineHeight: 0, flexShrink: 0 }}>
              {getWeatherIcon(weather.code, weather.isDay, 18)}
            </span>
            <span style={{ ...clip1, fontSize: "0.9rem", fontWeight: 600, color: "var(--w-ink-2)", lineHeight: 1.2 }}>
              {cap(weather.description)}
            </span>
          </div>
          <div style={{ ...clip1, fontSize: "0.8rem", fontWeight: 500, color: "var(--w-ink-4)", lineHeight: 1.2 }}>
            {cityLabel}
          </div>
        </div>
      </div>
    );
  }

  const header = (
    <div className="flex items-center" style={{ justifyContent: "space-between", gap: 8, minWidth: 0 }}>
      <div className="flex items-center" style={{ gap: 6, minWidth: 0, opacity: 0.95 }}>
        <span style={{ lineHeight: 0, flexShrink: 0 }}>{getWeatherIcon(weather.code, weather.isDay, 24)}</span>
        <span style={{ ...clip1, fontSize: "0.85rem", fontWeight: 600, color: "var(--w-ink-3)", lineHeight: 1.2 }}>
          {cap(weather.description)}
        </span>
      </div>
      {face === "card" && aqiLevel && <AQIBadge value={aqi.value} pm25={aqi.pm25} />}
    </div>
  );
  const hero = (
    <div style={{ flex: 1, display: "flex", alignItems: "center", minHeight: 0 }}>
      <Temp
        weather={weather}
        unitLabel={unitLabel}
        style={{ fontSize: face === "wide" ? "min(40cqmin, 24cqw)" : "min(38cqmin, 30cqw)" }}
      />
    </div>
  );
  const city = (
    <div style={{ ...clip1, flex: 1, fontSize: "clamp(1.05rem, 11cqmin, 1.5rem)", fontWeight: 600, color: "var(--w-ink-2)", letterSpacing: "-0.025em", lineHeight: 1.15 }}>
      {cityLabel}
    </div>
  );

  // 3x2: hero on the left, a short details list on the right.
  if (face === "wide") {
    return (
      <div className="weather-minimal" style={{ ...root, display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 18 }}>
        <div className="flex flex-col" style={{ minWidth: 0, minHeight: 0 }}>
          {header}
          {hero}
          {city}
        </div>
        <div
          className="flex flex-col"
          style={{ minWidth: 0, minHeight: 0, justifyContent: "space-between", borderLeft: "1px solid var(--w-divider)", paddingLeft: 18 }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, alignItems: "start" }}>
            <Detail label="Feels like" first>{weather.feelsLike != null ? `${weather.feelsLike}°` : "-"}</Detail>
            {aqiLevel && (
              <Detail label="Air quality" first>
                <AQIBadge value={aqi.value} pm25={aqi.pm25} />
              </Detail>
            )}
          </div>
          {forecast && (
            <Detail label={`Next, ${forecastWhen(forecast)}`}>{forecastHeadline(forecast)}</Detail>
          )}
          {sunTimes && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, borderTop: "1px solid var(--w-divider)", paddingTop: "0.55rem" }}>
              {[["Sunrise", sunTimes.sunrise, true], ["Sunset", sunTimes.sunset, false]].map(([label, t, rise]) => (
                <div key={label} style={{ minWidth: 0 }}>
                  <div className="flex items-center" style={{ gap: 4, fontSize: "0.66rem", fontWeight: 500, color: "var(--w-ink-5)", lineHeight: 1.2 }}>
                    <SunGlyph rise={rise} size={10} />
                    <span style={clip1}>{label}</span>
                  </div>
                  <div style={{ ...clip1, fontSize: "0.95rem", fontWeight: 650, color: "var(--w-ink-1)", lineHeight: 1.3 }}>
                    {fmtSunTime(t)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2x2: condition and air quality on top, hero, city and next sun event.
  const showSunEvent = showSunTimes && sunEvent;
  return (
    <div className="weather-minimal flex flex-col" style={root}>
      {header}
      {hero}
      <div className="flex items-end" style={{ gap: 8 }}>
        {city}
        {showSunEvent && (
          <TooltipBtn
            tooltip={`${sunEvent.label} ${fmtSunDuration(sunEvent.time)}`}
            style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: 0, cursor: "default", flexShrink: 0 }}
          >
            <SunGlyph rise={sunEvent.isSunrise} size={12} />
            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--w-ink-2)", lineHeight: 1 }}>
              {fmtSunTime(sunEvent.time)}
            </span>
          </TooltipBtn>
        )}
      </div>
    </div>
  );
};

const ExpressiveView = ({
  weather,
  forecast,
  unitLabel,
  quip,
  cityShort,
  atmoAnchor,
  setAtmoAnchor,
  aqi,
  showAQI,
  sunEvent,
  showSunTimes,
}) => {
  // Pre-compute level so JSX below only calls getAQILevel once
  const aqiLevel =
    showAQI && aqi?.value != null ? getAQILevel(aqi.value) : null;
  return (
    <div
      className="flex flex-col w-full h-full min-w-0 relative"
      style={{ letterSpacing: "-0.01em" }}
    >
      <WeatherAtmosphere
        weatherCode={weather.code}
        isDay={weather.isDay}
        windGust={weather.windGust ?? 0}
      />
      <div
        role="none"
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          width: 64,
          height: 64,
          zIndex: 2,
          cursor: "default",
        }}
        onMouseEnter={(e) =>
          setAtmoAnchor(e.currentTarget.getBoundingClientRect())
        }
        onMouseLeave={() => setAtmoAnchor(null)}
      />
      {atmoAnchor && (
        <Popup
          anchor={atmoAnchor}
          preferAbove={false}
          className="px-2.5 py-1.5"
        >
          <span
            style={{
              fontSize: "0.72rem",
              fontWeight: 600,
              color: "var(--w-ink-3)",
              whiteSpace: "nowrap",
            }}
          >
            {getAtmosphereLabel(weather.code, weather.isDay)}
          </span>
        </Popup>
      )}

      {/* ── TOP-LEFT: temperature block ── */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          flexDirection: "column",
          gap: "0.18em",
          fontSize: "1.42rem",
          lineHeight: 1.08,
        }}
      >
        <div>
          <span style={{ fontWeight: 800, color: "var(--w-accent)" }}>
            {weather.temperature}°{unitLabel}
          </span>
          <span
            style={{
              fontWeight: 400,
              color: "var(--w-ink-4)",
              marginLeft: "0.4em",
            }}
          >
            now
          </span>
        </div>
        {/* Second line: city takes priority; falls back to feels-like when no location is available */}
        {cityShort ? (
          <div>
            <span style={{ fontWeight: 400, color: "var(--w-ink-4)" }}>
              in{" "}
            </span>
            <span
              data-testid="weather-city"
              style={{ fontWeight: 800, color: "var(--w-ink-1)" }}
            >
              {cityShort}
            </span>
          </div>
        ) : (
          weather.feelsLike != null && (
            <div>
              <span
                style={{
                  fontWeight: 400,
                  color: "var(--w-ink-4)",
                  fontSize: "1.1rem",
                }}
              >
                feels like{" "}
              </span>
              <span
                style={{
                  fontWeight: 700,
                  color: "var(--w-accent)",
                  fontSize: "1.1rem",
                }}
              >
                {weather.feelsLike}°{unitLabel}
              </span>
            </div>
          )
        )}
        {/* Third line: AQI: dot (colour = severity) + number + level label */}
        {aqiLevel && (
          <div style={{ marginTop: "0.12em" }}>
            <AQIBadge value={aqi.value} pm25={aqi.pm25} variant="extended" />
          </div>
        )}
      </div>

      <div style={{ flex: 1 }} />

      {/* ── BOTTOM ROW: sunrise/sunset (left) + forecast+quip (right) ── */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          display: "flex",
          alignItems: "flex-end",
          paddingBottom: "2px",
        }}
      >
        {showSunTimes && sunEvent && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.16em",
              flexShrink: 0,
            }}
          >
            <TooltipBtn
              tooltip={`${sunEvent.label} ${fmtSunDuration(sunEvent.time)}`}
              style={{
                display: "flex", alignItems: "center", gap: "0.2em",
                background: "none", border: "none", padding: 0, cursor: "default",
              }}
            >
              {sunEvent.isSunrise ? (
                <SunriseFill
                  size={8}
                  style={{ color: "var(--w-sunrise)", flexShrink: 0 }}
                />
              ) : (
                <SunsetFill
                  size={8}
                  style={{ color: "var(--w-sunset)", flexShrink: 0 }}
                />
              )}
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 600,
                  color: "var(--w-ink-4)",
                  lineHeight: 1,
                }}
              >
                {fmtSunTime(sunEvent.time)}
              </span>
            </TooltipBtn>
          </div>
        )}
        <div
          className="flex flex-col items-end"
          style={{ marginLeft: "auto", letterSpacing: 0 }}
        >
          {forecast && (
            <div
              data-testid="weather-condition-row"
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "baseline",
                gap: 4,
              }}
            >
              <span
                style={{
                  fontSize: "0.55rem",
                  fontWeight: 600,
                  color: "var(--w-ink-5)",
                  lineHeight: 1.5,
                }}
              >
                ({getForecastLabel(forecast)})
              </span>
              <span
                style={{
                  fontSize: "0.88rem",
                  fontWeight: 700,
                  color: "var(--w-accent)",
                  textTransform: "capitalize",
                  lineHeight: 1.2,
                }}
              >
                {forecast.type === "clearing"
                  ? "clearing up"
                  : forecast.description}
              </span>
            </div>
          )}
          {quip && (
            <div
              data-testid="weather-quip"
              style={{
                fontSize: "0.70rem",
                fontWeight: 600,
                color: "var(--w-ink-4)",
                lineHeight: 1.3,
                textAlign: "right",
                marginTop: "0.18em",
              }}
            >
              {quip}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

function getWeatherContent({
  locationDenied,
  location,
  error,
  onRetry,
  onSetLocation,
  weather,
  style,
  unitLabel,
  quip,
  cityShort,
  atmoAnchor,
  setAtmoAnchor,
  forecast,
  aqi,
  showAQI,
  sunTimes,
  sunEvent,
  showSunTimes,
  cols,
  rows,
}) {
  if (locationDenied && !location) return <LocationFace cols={cols} rows={rows} onAction={onSetLocation} />;
  if (error) return <ErrorFace cols={cols} rows={rows} onRetry={onRetry} />;
  const face = faceFor(cols, rows);
  // Expressive is a 2x2 and 3x2 look; the small faces share the minimal layout.
  if (style === "expressive" && (face === "card" || face === "wide")) {
    if (!weather) return <ExpressiveSkeleton />;
    return (
      <ExpressiveView
        weather={weather}
        forecast={forecast}
        unitLabel={unitLabel}
        quip={quip}
        cityShort={cityShort}
        atmoAnchor={atmoAnchor}
        setAtmoAnchor={setAtmoAnchor}
        aqi={aqi}
        showAQI={showAQI}
        sunEvent={sunEvent}
        showSunTimes={showSunTimes}
      />
    );
  }
  if (!weather) return <MinimalSkeleton face={face} />;
  return (
    <MinimalView
      weather={weather}
      cityShort={cityShort}
      unitLabel={unitLabel}
      aqi={aqi}
      showAQI={showAQI}
      sunEvent={sunEvent}
      showSunTimes={showSunTimes}
      face={face}
      sunTimes={sunTimes}
      forecast={forecast}
    />
  );
}

// ── Widget ────────────────────────────────────────────────────────────────────

export const Widget = ({ id = "weather", onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.weather);
  const { location, unit, showAQI = true, showSunTimes = true } = settings;
  const { cols, rows, tier } = useWidgetSize();
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Normalise legacy 'simple' value to 'minimal'
  const style =
    settings.style === "simple" ? "minimal" : (settings.style ?? "minimal");
  const [locationDenied, setLocationDenied] = useState(false);
  const [atmoAnchor, setAtmoAnchor] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  // Minute-granularity tick so the sunrise/sunset event + "in Xh Ym" countdown
  // advance without waiting for a weather refresh (which only happens ~30 min).
  const [nowMin, setNowMin] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => onClockTick(() => {
    const m = Math.floor(Date.now() / 60_000);
    setNowMin((p) => (p === m ? p : m));
  }), []);
  // Read auto-location from the centralized location store.
  // When the store updates (e.g. VPN switch), geoLat/geoLon change and
  // the effect below re-runs, fetching fresh weather for the new position.
  const { geoLat, geoLon, geoCity, geoSource } = useLocationStore(
    useShallow((s) => ({
      geoLat: s.lat,
      geoLon: s.lon,
      geoCity: s.city,
      geoSource: s.source,
    })),
  );

  // Resolve coords: manual location → geo store
  const resolvedLat = location?.lat ?? (geoSource !== "default" && geoLat != null ? geoLat : null);
  const resolvedLon = location?.lon ?? (geoSource !== "default" && geoLon != null ? geoLon : null);
  const resolvedCity = location
    ? (location.name?.split(",")[0]?.trim() || "")
    : (geoCity || "");

  // Shared weather hook: covers SW cache → localStorage → direct fetch waterfall
  const {
    weather: hookWeather,
    forecast: hookForecast,
    aqi: hookAqi,
    error: hookError,
  } = useWeather({
    lat: resolvedLat,
    lon: resolvedLon,
    unit,
    cityName: resolvedCity,
    full: true,
    refreshKey,
  });

  // Convert the stale payload to the target unit while a unit switch is still
  // fetching, so the displayed temperature is always correct for the label.
  // The payload carries the unit it was fetched in (`hookWeather.unit`), so the
  // conversion can never lag the render (a ref write runs post-render, which
  // previously caused a stale "from" unit and a persistent double-conversion).
  const displayWeather = useMemo(() => {
    if (!hookWeather) return null;
    const from = hookWeather.unit ?? unit;
    if (from === unit) return hookWeather;
    const toF = (c) => Math.round((c * 9) / 5 + 32);
    const toC = (f) => Math.round(((f - 32) * 5) / 9);
    const conv = from === "metric" ? toF : toC;
    return {
      ...hookWeather,
      temperature: conv(hookWeather.temperature),
      feelsLike: hookWeather.feelsLike != null ? conv(hookWeather.feelsLike) : null,
    };
  }, [hookWeather, unit]);

  // Location-denied detection: useWeather now clears its own output when coords
  // go null, so this only needs to drive the denied flag.
  useEffect(() => {
    if (!location && (geoSource === "default" || geoLat == null)) {
      setLocationDenied(geoSource === "default");
    } else {
      setLocationDenied(false);
    }
  }, [location, geoLat, geoSource]);

  const settingsContent = (
    <Settings
      location={location}
      onChange={updateSetting}
      locationDenied={locationDenied}
      unit={unit}
      style={style}
      showAQI={showAQI}
      showSunTimes={showSunTimes}
    />
  );

  const unitLabel = unit === "imperial" ? "F" : "C";

  const quip = getWeatherQuip(hookForecast, displayWeather, {
    windGust: displayWeather?.windGust ?? 0,
  });

  // City displayed as first comma-segment (safe when weather exists)
  const cityShort = displayWeather?.city?.split(",")?.[0]?.trim() || "";

  // Sunrise/sunset: computed locally (no API needed) from available coords
  const sunLat = location?.lat ?? geoLat;
  const sunLon = location?.lon ?? geoLon;
  const sunTimes = useMemo(
    () => (sunLat != null && sunLon != null ? getSunTimes(sunLat, sunLon) : null),
    [sunLat, sunLon],
  );
  const sunEvent = useMemo(
    () =>
      showSunTimes && sunLat != null && sunLon != null
        ? getNextSunEvent(sunLat, sunLon)
        : null,
    // nowMin forces a recompute at minute boundaries so the event + countdown
    // advance around sunrise/sunset instead of freezing until the next fetch.
    [showSunTimes, sunLat, sunLon, nowMin],
  );

  const content = getWeatherContent({
    locationDenied,
    location,
    error: hookError,
    onRetry: () => {
      setRefreshKey((k) => k + 1);
    },
    weather: displayWeather,
    style,
    unitLabel,
    quip,
    cityShort,
    atmoAnchor,
    setAtmoAnchor,
    forecast: hookForecast,
    aqi: hookAqi,
    showAQI,
    sunTimes,
    sunEvent,
    showSunTimes,
    cols,
    rows,
    onSetLocation: () => setSettingsOpen(true),
  });

  return (
    <BaseWidget
      className={`${tier === "xs" ? "p-2" : rows === 1 ? "p-3" : "p-4"} flex flex-col`}
      settingsTitle={config.title}
      settingsContent={settingsContent}
      onRemove={onRemove}
    >
      {content}
      {settingsOpen && (
        <BaseSettingsModal title={config.title} onClose={() => setSettingsOpen(false)}>
          {settingsContent}
        </BaseSettingsModal>
      )}
    </BaseWidget>
  );
};

