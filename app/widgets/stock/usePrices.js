import { useCallback, useEffect, useMemo } from 'react';
import { getEntrySnapshot } from '../../data/dataHub';
import { useDataHub } from '../../hooks/useDataHub';
import { useOnline } from '../../hooks/useOnline';
import { isOfflineError } from '../../utilities/online';
import { fetchChart } from './utils';

const HUB = 'stocksOwned';
const FRESH_MS = 15 * 60_000;
const DROP_MS = 30 * 24 * 60 * 60_000;

/**
 * The last prices of `symbols`, by symbol: a chart, `null` when there is none
 * and `undefined` while the first answer is on its way.
 *
 * `useStocks` serves the stocks of the first card. The ones it does not have, a
 * stock that is owned but not watched or one on a second card, are asked for here
 * when they show and kept for the next time and for when there is no internet.
 *
 * @param {string[]} symbols
 * @param {{ stocks, updatedAt }} card  what useStocks returned
 * @returns {{ charts, at, refresh }}   `at` is the age of the oldest price
 */
export function usePrices(symbols, { stocks, updatedAt }) {
  const online = useOnline();
  const { data, hydrated, write } = useDataHub(HUB);

  const onCard = useMemo(() => new Map(stocks.map((s) => [s.sym, s.data])), [stocks]);
  const key = symbols.filter((s) => !onCard.has(s)).join('|');

  const load = useCallback(async (list) => {
    if (!list.length) return;
    const got = await Promise.all(list.map((s) => fetchChart(s).catch((err) => (isOfflineError(err) ? undefined : null))));
    // Read again: a second card may have written in the meantime.
    const now = Date.now();
    const next = Object.fromEntries(
      Object.entries(getEntrySnapshot(HUB)?.data ?? {}).filter(([, p]) => now - p.at < DROP_MS),
    );
    list.forEach((s, i) => {
      if (got[i]) next[s] = { chart: got[i], at: now };
      else if (got[i] === null && !next[s]) next[s] = { chart: null, at: now };
    });
    if (got.some((chart) => chart !== undefined)) await write(next);
  }, [write]);

  useEffect(() => {
    if (!hydrated || !online || !key) return;
    const now = Date.now();
    load(key.split('|').filter((s) => !data?.[s] || now - data[s].at > FRESH_MS));
  }, [hydrated, online, key, load]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    const charts = {};
    let at = null;
    for (const symbol of symbols) {
      const here = onCard.get(symbol);
      if (here !== undefined) {
        charts[symbol] = here === 'error' ? null : here ?? undefined;
        if (charts[symbol] && updatedAt) at = Math.min(at ?? Infinity, updatedAt);
      } else {
        charts[symbol] = data?.[symbol] ? data[symbol].chart : undefined;
        if (charts[symbol]) at = Math.min(at ?? Infinity, data[symbol].at);
      }
    }
    return { charts, at, refresh: () => load(key ? key.split('|') : []) };
  }, [symbols, onCard, updatedAt, data, key, load]);
}
