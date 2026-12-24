import { useEffect, useState } from "react";
import { DAILY_JOKE_API } from "../../constants/urls.js";
import { todayStr } from "../../utilities";
import { useDataHub } from "../../hooks/useDataHub";
import { netFetch } from '../../utilities/online';
import { useOnline } from '../../hooks/useOnline';

/**
 * Fetches one dad joke from joke.com per day.
 * Caches in the shared DataHub (stamped with `updatedAt`) so subsequent page
 * opens are instant. No polling interval: it only fetches when today's joke
 * isn't already in the hub.
 */
export const useDailyJoke = () => {
  const { data, updatedAt, hydrated, write } = useDataHub("joke");
  const online = useOnline();
  const today = todayStr();
  const hasTodayJoke = data?.date === today && !!data?.joke;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    if (hasTodayJoke) {
      setError(false);
      return;
    }
    if (!online) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(false);
    netFetch(DAILY_JOKE_API, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Undistracted Me (https://undistracted.me)",
      },
      signal: AbortSignal.timeout(6000),
    })
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (json?.joke) write({ date: today, joke: json.joke });
        else setError(true);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, hasTodayJoke, today, write, online]);

  // Without internet an earlier day's joke is better than none.
  const saved = !online && !hasTodayJoke && hydrated;
  return {
    joke: hasTodayJoke || saved ? data?.joke ?? null : null,
    loading,
    error,
    offline: saved,
    savedAt: saved ? updatedAt : null,
  };
};
