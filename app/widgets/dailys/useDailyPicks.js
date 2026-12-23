import { useEffect, useState } from "react";

/**
 * Today's quote and fact, without importing the quote and fact data sets
 * (about 66 kB) on every new tab.
 *
 * The first tab of the day imports both files with import(), picks the day's
 * entries and caches the pair in localStorage under `dailys_today_<date>`.
 * Every later tab that day reads the cache synchronously and imports nothing.
 * The pick is the same one the widget always made: index = UTC day number
 * modulo the list length, so the line still changes at UTC midnight.
 */

const DAY_MS = 86_400_000;
export const DAILYS_CACHE_PREFIX = "dailys_today_";

export const dayIndex = (now = Date.now()) => Math.floor(now / DAY_MS);

export const pickForDay = (list, day) => list[day % list.length];

/** Short enough to stand whole in the smallest tile. */
export const SHORT_LINE = 90;

/** Today's entry if it is short, else the next short one in the list. */
export const pickShort = (list, day) => {
  for (let i = 0; i < list.length; i += 1) {
    const entry = pickForDay(list, day + i);
    if (entry.text.length <= SHORT_LINE) return entry;
  }
  return pickForDay(list, day);
};

export const dailysCacheKey = (day) =>
  DAILYS_CACHE_PREFIX + new Date(day * DAY_MS).toISOString().slice(0, 10);

const readCache = (day) => {
  try {
    const raw = localStorage.getItem(dailysCacheKey(day));
    const value = raw ? JSON.parse(raw) : null;
    return value?.quote?.text && value?.fact?.text ? value : null;
  } catch {
    return null;
  }
};

const writeCache = (day, picks) => {
  try {
    // Drop earlier days so the cache stays one entry.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(DAILYS_CACHE_PREFIX)) localStorage.removeItem(key);
    }
    localStorage.setItem(dailysCacheKey(day), JSON.stringify(picks));
  } catch {
    // Storage full or blocked: the picks still render, just uncached.
  }
};

export const loadDailyPicks = async (day) => {
  const [{ QUOTES }, { FACTS }] = await Promise.all([
    import("../../data/quotes"),
    import("../../data/facts"),
  ]);
  return {
    quote: pickForDay(QUOTES, day),
    fact: pickForDay(FACTS, day),
    shortQuote: pickShort(QUOTES, day),
    shortFact: pickShort(FACTS, day),
  };
};

/**
 * @param {boolean} [enabled=true] false skips the import (joke mode needs
 *   neither list); a cached pair is still returned.
 * @returns {{ quote: object, fact: object, shortQuote?: object, shortFact?: object } | null}
 *   null until loaded. The short ones stand in where today's line cannot fit.
 */
export const useDailyPicks = (enabled = true) => {
  const day = dayIndex();
  const [state, setState] = useState(() => ({ day, picks: readCache(day) }));
  const picks = state.day === day ? state.picks : null;

  useEffect(() => {
    if (picks || !enabled) return undefined;
    const cached = readCache(day);
    if (cached) {
      setState({ day, picks: cached });
      return undefined;
    }
    let cancelled = false;
    loadDailyPicks(day)
      .then((next) => {
        if (cancelled) return;
        writeCache(day, next);
        setState({ day, picks: next });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [day, picks, enabled]);

  return picks;
};
