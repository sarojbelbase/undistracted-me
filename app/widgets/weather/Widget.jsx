import { useState, useEffect, useRef, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { mono } from "../../theme/mono";
import { BaseWidget } from "../BaseWidget";
import config from "./config";
import { useWidgetSettings } from "../useWidgetSettings";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults.js";
import { lazyPanel } from "../lazyPanel";
import { ArrowClockwise, CloudsFill, GeoAlt, SunriseFill, SunsetFill } from '../../icons';
import { TooltipBtn } from "../../components/ui/TooltipBtn";
import { EmptyState } from "../../components/ui/EmptyState";
import { Button } from "../../components/ui/Button";
import { useWidgetSize } from "../WidgetSizeContext";
import { NoInternet, OfflineMark } from "../../components/ui/NoInternet";
import { useOnline } from "../../hooks/useOnline";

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
import { useSkyTint } from "./useSkyTint";
import { UI_FACE, UNFITTED, useFitLayout } from "../../hooks/useFitText";
import { conditionText, nowSentence, shortened } from "./sentences.js";
import { sunHeight } from "./sky/look.js";
import { WeatherNotice, WeatherSentence, WeatherSentenceSkeleton } from "./Sentence.jsx";
import { WeatherFace, WeatherFaceSkeleton } from "./WeatherFace.jsx";
import { Popup } from "../../components/ui/Popup.jsx";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { WEATHER_COPY } from "./copy.js";

const SettingsPanel = lazyPanel(() => import("./Settings"), "Settings");
const Settings = SettingsPanel.Component;

// ── Skeleton blocks ───────────────────────────────────────────────────────────

const Bone = ({ width, height, className = "" }) => (
  <div
    className={`animate-pulse rounded ${className}`}
    style={{ width, height, backgroundColor: "var(--panel-bg)", flexShrink: 0 }}
  />
);

const MinimalSkeleton = () => (
  <div className="flex flex-col w-full h-full animate-pulse">
    <div className="flex items-center gap-2.5">
      <Bone width="2rem" height="2rem" className="rounded-lg" />
      <Bone width="6rem" height="0.95rem" />
    </div>
    <div style={{ flex: 1 }} />
    <Bone width="6.5rem" height="4rem" className="rounded-xl" />
    <div style={{ flex: 1 }} />
    <Bone width="4.5rem" height="1.4rem" className="rounded-lg" />
  </div>
);

// ── Sunrise / Sunset strip ────────────────────────────────────────────────────
const fmtSunTime = (d) =>
  d
    .toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();

/** The next sun event in the words of the weather face. */
const sunFact = ({ time, isSunrise }) => {
  const name = isSunrise ? "Sunrise" : "Sunset";
  const text = `${name} ${fmtSunTime(time)}`;
  const wait = fmtSunDuration(time);
  return { text, tooltip: `${name} ${wait}`, label: `${text}, ${wait}` };
};

// ── AQI badge ──────────────────────────────────────────────────
/**
 * A coloured dot + level label that reveals a popup with the level
 * label and PM2.5 reading on hover. Used in the Minimal view, which passes
 * another `text` where the level does not fit.
 */
const AQIBadge = ({ value, pm25, text }) => {
  const ref = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const level = getAQILevel(value);
  if (!level || value == null) return null;

  return (
    <>
      <div
        ref={ref}
        role="img"
        aria-label={`Air quality: ${level.label}, AQI ${value}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.25em',
          cursor: 'default',
          flexShrink: 0,
          userSelect: 'none',
        }}
        onMouseEnter={() =>
          setAnchor(ref.current?.getBoundingClientRect() ?? null)
        }
        onMouseLeave={() => setAnchor(null)}
      >
        {/* The dot's colour tells the severity at a glance */}
        <span
          aria-hidden
          style={{
            display: 'inline-block',
            width: 6,
            height: 6,
            borderRadius: '50%',
            backgroundColor: mono(level.color),
            flexShrink: 0,
          }}
        />
        <span
          className="weather-minimal__air"
          style={{
            fontSize: '0.7rem',
            fontWeight: 600,
            color: mono(level.color),
            lineHeight: 1,
          }}
        >
          {text ?? level.label}
        </span>
      </div>

      {/* Hover popup: shows level label + PM2.5 */}
      {anchor && (
        <Popup anchor={anchor} preferAbove className="px-2.5 py-1.5">
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              color: mono(level.color),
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

// ── Widget state views (error / empty) ───────────────────────────────────────
const LocationDeniedState = ({ onPick }) => (
  <EmptyState
    fill
    size="sm"
    icon={<GeoAlt size={18} />}
    title={WEATHER_COPY.empty.title}
    text={WEATHER_COPY.empty.text}
    action={(
      <Button variant="soft" size="sm" onClick={onPick} onPointerEnter={SettingsPanel.preload}>
        {WEATHER_COPY.empty.action}
      </Button>
    )}
  />
);

const ErrorState = ({ onRetry }) => (
  <EmptyState
    fill
    size="sm"
    icon={<CloudsFill size={18} />}
    title={WEATHER_COPY.failed.title}
    action={
      onRetry ? (
        <Button variant="soft" size="sm" onClick={onRetry}>
          {WEATHER_COPY.failed.action}
        </Button>
      ) : null
    }
  />
);

// ── Minimal view: Apple Weather-style ────────────────────────────────────────
// Condition and air quality at the top, the temperature centred, city and sun at
// the bottom. The words keep their design size (`max`) wherever they fit. Where
// they do not, they get shorter or smaller or take another line, never cut off.
const TRACKING = -0.16; // px, on .weather-minimal
const MINIMAL = { family: UI_FACE, weight: 600 };
const CONDITION = { ...MINIMAL, letterSpacing: TRACKING / 13.6, lineHeight: 1.2, min: 12.5, max: 13.6, maxLines: 2, height: Infinity };
const AIR = { ...MINIMAL, letterSpacing: TRACKING / 11.2, lineHeight: 1, min: 11.2, max: 11.2, maxLines: 1, width: 999, height: Infinity };
const CITY = { ...MINIMAL, letterSpacing: -0.025, lineHeight: 1.15, min: 13, max: 21.6, maxLines: 1 };
const LONG_CITY = { ...CITY, min: 11, max: 14, maxLines: 2 };

const ICON = 24;
const GAP = 6; // between icon, condition and air quality
const AIR_DOT = 10; // and the gap after it
const TEMPERATURE = 64; // line height of .weather-minimal__temp

/** "Partly Cloudy", "Thunderstorm with Hail": title case, as everything in this view. */
const conditionTitle = (description) => conditionText(description)
  .replace(/(?<=\s)\p{Ll}/gu, (letter) => letter.toUpperCase())
  .replace(" With", " with");

/** Condition and air quality share a row: the first wording that has room in it. */
const layOutHead = (condition, air) => (fit, { width, height }) => {
  const short = shortened(condition);
  const setBeside = (label, text, type) => {
    const room = width - ICON - GAP - (label ? GAP + AIR_DOT + fit(label, AIR).width : 0);
    const set = fit(text, { ...type, width: room });
    if (!set) return null;
    const row = Math.max(ICON, set.lines * set.lineHeight * set.fontSize);
    return { ...set, label, cityHeight: height - row - TEMPERATURE };
  };
  for (const label of air) {
    for (const text of [condition, short]) {
      const set = setBeside(label, text, CONDITION);
      if (set && !set.shortened && !set.split) return set;
    }
  }
  return setBeside(air.at(-1), short, { ...CONDITION, min: 10, maxLines: 3 });
};

/** Up to three lines, rather than a name without its end. */
const layOutCity = (city, height) => (fit) => {
  // Letters may hang out of the last line into the padding of the card.
  const room = { height: height + 3 };
  return fit.whole(city, { ...CITY, ...room })
    ?? fit.whole(city, { ...LONG_CITY, ...room })
    ?? fit(city, { ...LONG_CITY, ...room, maxLines: 3 });
};

const MinimalView = ({
  weather,
  cityShort,
  unitLabel,
  aqi,
  showAQI,
  sunEvent,
  showSunTimes,
}) => {
  const warm = weather.temperature != null;
  const condition = weather.description ? conditionTitle(weather.description) : nowSentence(weather);
  const level = showAQI && aqi?.value != null ? getAQILevel(aqi.value) : null;
  const air = level ? [level.label, `AQI ${aqi.value}`] : [""];
  const [faceRef, head] = useFitLayout(layOutHead(condition, air), [condition, air.join()]);
  const cityHeight = head?.cityHeight ?? 0;
  const [cityRef, city] = useFitLayout(layOutCity(cityShort, cityHeight), [cityShort, cityHeight]);

  return (
    <div ref={faceRef} className="weather-minimal flex flex-col w-full h-full">
      {/* Row 1: icon + condition (left) · AQI (right) */}
      <div
        className="flex items-center gap-1.5"
        style={{ justifyContent: "space-between" }}
      >
        <div
          className="weather-minimal__head flex items-center gap-1.5 opacity-90"
          style={{ minWidth: 0 }}
        >
          {warm && getWeatherIcon(weather.code, weather.isDay, ICON)}
          <span className="weather-minimal__condition" style={head?.style ?? UNFITTED}>
            {head?.text ?? condition}
          </span>
        </div>
        {level && head && (
          <AQIBadge value={aqi.value} pm25={aqi.pm25} text={head.label} />
        )}
      </div>

      {/* Centre zone: hero temperature, vertically centred */}
      <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
        {warm ? (
          <div
            aria-label={`${weather.temperature} degrees ${unitLabel === "C" ? "Celsius" : "Fahrenheit"}`}
            className="weather-minimal__temp"
          >
            {weather.temperature}°
          </div>
        ) : getWeatherIcon(weather.code, weather.isDay, 56)}
      </div>

      {/* Bottom row: city (left) · sun event (right) */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: "0.5em",
        }}
      >
        {/* Left: city name */}
        <div ref={cityRef} style={{ minWidth: 0, flex: 1 }}>
          {cityShort ? (
            <div
              className="weather-minimal__city"
              style={city?.style ?? UNFITTED}
              title={city?.shortened ? cityShort : undefined}
            >
              {city?.text ?? cityShort}
            </div>
          ) : (
            <div className="weather-minimal__unit">
              {unitLabel === "C" ? "°C" : "°F"}
            </div>
          )}
        </div>

        {/* Right: next solar event: time on top, tooltip reveals "sunset in Xm" */}
        {showSunTimes && sunEvent && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              flexShrink: 0,
              gap: "0.18em",
            }}
          >
            <TooltipBtn
              tooltip={`${sunEvent.label} ${fmtSunDuration(sunEvent.time)}`}
              style={{
                display: "flex", alignItems: "center", gap: "0.22em",
                background: "none", border: "none", padding: 0, cursor: "default",
              }}
            >
              {sunEvent.isSunrise ? (
                <SunriseFill
                  size={10}
                  style={{ color: mono("rgba(245,158,11,0.9)"), flexShrink: 0 }}
                />
              ) : (
                <SunsetFill
                  size={10}
                  style={{ color: mono("rgba(139,92,246,0.9)"), flexShrink: 0 }}
                />
              )}
              <span
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  color: "var(--w-ink-2)",
                  lineHeight: 1,
                }}
              >
                {fmtSunTime(sunEvent.time)}
              </span>
            </TooltipBtn>
          </div>
        )}
      </div>
    </div>
  );
};

function getWeatherContent({
  onPick,
  locationDenied,
  location,
  error,
  onRetry,
  weather,
  unitLabel,
  cityShort,
  aqi,
  showAQI,
  sunEvent,
  showSunTimes,
}) {
  if (locationDenied && !location) return <LocationDeniedState onPick={onPick} />;
  if (error) return <ErrorState onRetry={onRetry} />;
  // 'minimal' (and legacy 'simple'): Apple Weather-style layout
  if (!weather) return <MinimalSkeleton />;
  return (
    <MinimalView
      weather={weather}
      cityShort={cityShort}
      unitLabel={unitLabel}
      aqi={aqi}
      showAQI={showAQI}
      sunEvent={sunEvent}
      showSunTimes={showSunTimes}
    />
  );
}

// ── No weather in the small sizes (1x1 tile, 2x1 strip): one button ─────────
const ReducedEmptyState = ({ row, error, onRetry, onPick }) => {
  const { title, action } = error ? WEATHER_COPY.failed : WEATHER_COPY.empty;
  return (
    <GlanceTile
      row={row}
      icon={error ? <ArrowClockwise size={22} /> : <GeoAlt size={22} />}
      label={row ? title : action}
      sub={row ? action : undefined}
      onClick={error ? onRetry : onPick}
      onPreload={error ? undefined : SettingsPanel.preload}
      ariaLabel={`${title}. ${action}`}
    />
  );
};

// ── Widget ────────────────────────────────────────────────────────────────────

export const Widget = ({ id = "weather", onRemove }) => {
  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 2 && rows === 2;
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.weather);
  const { location, unit, showAQI = true, showSunTimes = true } = settings;
  // Normalise legacy 'simple' value to 'minimal'
  const style =
    settings.style === "simple" ? "minimal" : (settings.style ?? "minimal");
  const online = useOnline();
  const [locationDenied, setLocationDenied] = useState(false);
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
    updatedAt,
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
    const conv = (value) => (value == null ? null : (from === "metric" ? toF : toC)(value));
    return {
      ...hookWeather,
      temperature: conv(hookWeather.temperature),
      feelsLike: conv(hookWeather.feelsLike),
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

  // City displayed as first comma-segment (safe when weather exists)
  const cityShort = displayWeather?.city?.split(",")?.[0]?.trim() || "";

  // Sunrise/sunset: computed locally (no API needed) from available coords
  const sunLat = location?.lat ?? geoLat;
  const sunLon = location?.lon ?? geoLon;
  const sunEvent = useMemo(
    () =>
      showSunTimes && sunLat != null && sunLon != null
        ? getNextSunEvent(sunLat, sunLon)
        : null,
    // nowMin forces a recompute at minute boundaries so the event + countdown
    // advance around sunrise/sunset instead of freezing until the next fetch.
    [showSunTimes, sunLat, sunLon, nowMin],
  );

  // For the drawn sky. In small steps: it does not need a new one every minute.
  const isDay = displayWeather?.isDay;
  const height = useMemo(() => {
    const hour = new Date().getHours();
    const light = isDay ?? (hour >= 6 && hour < 18); // without weather, by the clock
    const times = sunLat == null || sunLon == null ? null : getSunTimes(sunLat, sunLon);
    return Math.round(sunHeight(times, light) * 40) / 40;
  }, [sunLat, sunLon, isDay, nowMin]);

  const tint = useSkyTint(id);

  const onRetry = () => {
    setRefreshKey((k) => k + 1);
  };

  const shell = {
    preload: SettingsPanel.preload,
    settingsTitle: config.title,
    settingsContent,
    onRemove,
  };

  const denied = locationDenied && !location;
  const row = cols >= 2;

  // Nothing saved for this place and no way to fetch it.
  if (!online && !displayWeather) {
    return (
      <BaseWidget {...shell} className="p-0 flex flex-col">
        <NoInternet fill size="sm" row={row && !isDefault} compact={!isDefault} />
      </BaseWidget>
    );
  }
  const offlineMark = !online && <OfflineMark at={updatedAt} className="weather-offline" />;
  // A failed refresh does not take away weather that is already on screen.
  const failed = hookError && !displayWeather;

  const face = isDefault ? "card" : row ? "strip" : "tile"; // NOSONAR
  if (style === "expressive" && (failed || denied)) {
    return (
      <BaseWidget {...shell} className="p-0 flex flex-col">
        {({ openSettings }) => (
          <WeatherNotice
            size={face}
            missing={denied ? "place" : "weather"}
            city={resolvedCity}
            onClick={denied ? openSettings : onRetry}
            onPreload={denied ? SettingsPanel.preload : undefined}
            height={height}
            tint={tint}
          />
        )}
      </BaseWidget>
    );
  }

  // Expressive at every size, Minimal in the small ones.
  if (!failed && !denied && (style === "expressive" || !isDefault)) {
    const [Face, Skeleton] = style === "expressive"
      ? [WeatherSentence, WeatherSentenceSkeleton]
      : [WeatherFace, WeatherFaceSkeleton];
    const own = style === "expressive" ? {
      forecast: hookForecast,
      sun: sunEvent && sunFact(sunEvent),
      aqi: showAQI && hookAqi?.value != null ? hookAqi : null,
      height,
      tint,
    } : {
      icon: displayWeather && getWeatherIcon(displayWeather.code, displayWeather.isDay),
    };
    return (
      <BaseWidget {...shell} className="p-0 flex flex-col">
        {offlineMark}
        {displayWeather
          ? <Face size={face} weather={displayWeather} city={cityShort} unitLabel={unitLabel} {...own} />
          : <Skeleton size={face} />}
      </BaseWidget>
    );
  }

  if (!isDefault) {
    return (
      <BaseWidget {...shell} className="p-0 flex flex-col">
        {({ openSettings }) => (
          <ReducedEmptyState row={row} error={!denied} onRetry={onRetry} onPick={openSettings} />
        )}
      </BaseWidget>
    );
  }

  return (
    <BaseWidget {...shell} className="p-[18px] flex flex-col">
      {({ openSettings }) => (
        <>
          {offlineMark}
          {getWeatherContent({
            onPick: openSettings,
            locationDenied,
            location,
            error: failed,
            onRetry,
            weather: displayWeather,
            unitLabel,
            cityShort,
            aqi: hookAqi,
            showAQI,
            sunEvent,
            showSunTimes,
          })}
        </>
      )}
    </BaseWidget>
  );
};
