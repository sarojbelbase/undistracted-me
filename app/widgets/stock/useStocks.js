// ─── Shared stocks hook ────────────────────────────────────────────────────────
//
// Used by both Focus Mode (LeftPanel → Stock.jsx) and the canvas stock widget.
// Reads configured symbols from the first stock widget instance's settings via
// Zustand, and serves chart data from the shared DataHub (stamped with
// `updatedAt`).  There is NO page-side polling interval: background refreshes
// come from the service worker's UM_STOCKS prefetch alarm, which writes to the
// hub and propagates via chrome.storage.onChanged.
//
// A price we have is never dropped for one we could not get: adding a stock asks
// for that one only, and a refresh that fails keeps what was there.
//
// Returns:
//   stocks    – [{ sym: string, data: ChartData | null | 'error' }]
//   refresh   – () => Promise  force an immediate network re-fetch (writes hub)
//   updatedAt – ms timestamp of the hub entry (null until first data arrives)
//
//   data === null    → loading
//   data === 'error' → fetch failed / no data

import { useEffect, useMemo, useCallback, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { fetchChart, DEFAULT_SYMBOLS } from "./utils";
import { useWidgetInstancesStore } from "../../store";
import { useDataHub } from "../../hooks/useDataHub";
import { useOnline } from "../../hooks/useOnline";
import { isOfflineError } from "../../utilities/online";

/** A failed price younger than this is not asked for again by a new page. */
const RETRY_AFTER_MS = 5 * 60_000;

const isExtension = typeof chrome !== "undefined" && !!chrome.runtime?.id;

/** The prices worth keeping, by symbol. */
const goodPrices = (data) => new Map(
  (Array.isArray(data) ? data : [])
    .filter((s) => s.data && s.data !== "error")
    .map((s) => [s.sym, s.data]),
);

/** A chart, 'error', or null when there was no internet to ask over. */
const load = (symbol) => fetchChart(symbol).then(
  (chart) => chart ?? "error",
  (err) => (isOfflineError(err) ? null : "error"),
);

export const useStocks = () => {
  // Two-step selector: first find the stock instance id (stable),
  // then read only that instance's symbols: avoids re-rendering on
  // unrelated widget setting changes (e.g. notes keystrokes, RSS refresh).
  const stockInstId = useWidgetInstancesStore((s) => {
    const inst = s.instances.find((i) => i.type === "stock");
    return inst?.id ?? "stock";
  });
  const symbols = useWidgetInstancesStore(
    useShallow((s) => s.widgetSettings[stockInstId]?.symbols ?? DEFAULT_SYMBOLS),
  );

  const symbolsKey = JSON.stringify(symbols);
  const { data, updatedAt, entry, hydrated, write } = useDataHub("stocks");
  const online = useOnline();

  // The hub entry is only valid for the exact symbol set that produced it.
  const hasMatching =
    Array.isArray(data) &&
    entry?.symbolsKey === symbolsKey &&
    data.length === symbols.length;

  // Sync symbols to the service worker so it can pre-fetch in the background.
  useEffect(() => {
    if (!isExtension || !symbols.length) return;
    chrome.runtime
      .sendMessage({ type: "STOCKS_CONFIG_SYNC", symbols })
      .catch(() => {});
  }, [symbolsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch only what the hub does not have for this symbol set. Never on a timer.
  useEffect(() => {
    if (!hydrated || !symbols.length || hasMatching) return;
    const saved = goodPrices(data);
    const missing = symbols.filter((s) => !saved.has(s));
    // What was there keeps its age: only a full load may call itself new.
    const meta = missing.length < symbols.length ? { symbolsKey, updatedAt } : { symbolsKey };
    if (!missing.length) {
      write(symbols.map((sym) => ({ sym, data: saved.get(sym) })), meta);
      return;
    }
    if (!online) return;
    let cancelled = false;
    (async () => {
      const results = await Promise.all(missing.map(load));
      if (cancelled || results.includes(null)) return;
      missing.forEach((sym, i) => saved.set(sym, results[i]));
      write(symbols.map((sym) => ({ sym, data: saved.get(sym) })), meta);
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, symbolsKey, hasMatching, symbols, write, online]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => {
    if (!symbols.length) return;
    const saved = goodPrices(data);
    const results = await Promise.all(symbols.map(load));
    const isNew = results.some((r) => r && r !== "error");
    if (!isNew && saved.size > 0) return;
    if (results.every((r) => r === null)) return;
    await write(
      symbols.map((sym, i) => ({
        sym,
        data: results[i] && results[i] !== "error" ? results[i] : saved.get(sym) ?? "error",
      })),
      { symbolsKey },
    );
  }, [symbolsKey, symbols, write, data]);

  // A stock that failed is asked for once more when the internet comes back, or
  // when a page opens on an old failure.
  const wasOffline = useRef(false);
  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (!hydrated || !hasMatching) return;
    const due = wasOffline.current || Date.now() - updatedAt > RETRY_AFTER_MS;
    wasOffline.current = false;
    if (due && data.some((s) => s.data === "error")) refresh();
  }, [online, hydrated, hasMatching]); // eslint-disable-line react-hooks/exhaustive-deps

  const stocks = useMemo(() => {
    if (hasMatching) return data;
    const saved = goodPrices(data);
    return symbols.map((sym) => ({ sym, data: saved.get(sym) ?? null }));
  }, [hasMatching, data, symbols]);

  return { stocks, refresh, updatedAt };
};
