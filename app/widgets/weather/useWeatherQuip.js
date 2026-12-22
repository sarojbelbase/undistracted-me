import { useEffect, useState } from "react";

/**
 * The weather card's quip, without importing the quip banks
 * (app/data/weatherQuips.js, about 11 kB) on every new tab.
 *
 * getWeatherQuip is hour-seeded and depends only on a few inputs, so its
 * result is cached in localStorage against a signature of those inputs. A new
 * tab in the same hour with the same weather reads the cache and imports
 * nothing; otherwise the banks load with import() and the new quip is cached.
 */

export const WEATHER_QUIP_CACHE_KEY = "weather_quip";

// Mirrors the thresholds getWeatherQuip uses for wind overrides.
const windBucket = (gust) => (gust >= 65 ? 3 : gust >= 45 ? 2 : gust >= 20 ? 1 : 0);

/** Everything getWeatherQuip's result depends on, as one string. */
export const quipSignature = (forecast, weather, ctx = {}, now = new Date()) => {
  const code = weather?.code ?? 0;
  const feels = weather?.feelsLike ?? weather?.temperature ?? 20;
  const isDay = weather?.isDay ?? true;
  const gust = ctx.windGust ?? weather?.windGust ?? 0;
  const hour = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}`;
  return [
    hour,
    now.getDay(),
    code,
    feels <= 10 ? "cold" : "",
    windBucket(gust),
    forecast?.type ?? "",
    isDay ? "day" : "night",
    ctx.tempTrend ?? "",
  ].join("|");
};

const readCache = (sig) => {
  try {
    const raw = localStorage.getItem(WEATHER_QUIP_CACHE_KEY);
    const value = raw ? JSON.parse(raw) : null;
    return value?.sig === sig && typeof value.quip === "string" ? value.quip : null;
  } catch {
    return null;
  }
};

const writeCache = (sig, quip) => {
  try {
    localStorage.setItem(WEATHER_QUIP_CACHE_KEY, JSON.stringify({ sig, quip }));
  } catch {
    // Storage full or blocked: the quip still renders, just uncached.
  }
};

/** Same arguments as getWeatherQuip; returns "" until the quip is known. */
export const useWeatherQuip = (forecast, weather, ctx = {}) => {
  const sig = forecast || weather ? quipSignature(forecast, weather, ctx) : null;
  const [state, setState] = useState(() => ({ sig, quip: sig ? readCache(sig) : "" }));
  const quip = state.sig === sig ? state.quip : null;

  useEffect(() => {
    if (!sig || quip != null) return undefined;
    const cached = readCache(sig);
    if (cached != null) {
      setState({ sig, quip: cached });
      return undefined;
    }
    let cancelled = false;
    import("../../data/weatherQuips")
      .then(({ getWeatherQuip }) => {
        if (cancelled) return;
        const next = getWeatherQuip(forecast, weather, ctx);
        writeCache(sig, next);
        setState({ sig, quip: next });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // `sig` captures every input getWeatherQuip reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, quip]);

  return sig ? (quip ?? "") : "";
};
