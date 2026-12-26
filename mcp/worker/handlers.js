/**
 * Tool handler logic for the remote MCP server.
 *
 * Every handler is a pure async function of the shape
 *
 *   async (args, deps) => { content, structuredContent, isError? }
 *
 * where `deps` carries the injectable runtime pieces the handlers need:
 *
 *   { env, fetchFn, cache, now, signal }
 *
 * Nothing here imports the MCP SDK, so each tool can be unit tested without a
 * live Worker. The manifest in mcp/shared/tools.js is the single source of
 * truth for names, descriptions and input schemas; this file only maps each
 * remote tool name to its behaviour.
 *
 * @since 4.12.0
 */
import { adToBs, bsToAd } from '../../app/utilities/nepaliDate.js';
import {
  NEPALI_YEARS_AND_DAYS_IN_MONTHS,
  BS_TABLE_START_YEAR,
  BS_TABLE_END_YEAR,
} from '../../app/data/bikramSambatCalendar.js';
import holidaysDataset from '../../public/holidays.json';
import {
  UPSTREAM_TIMEOUT_MS,
  QUOTE_CACHE_TTL_SECONDS,
  COMPANIES_CACHE_TTL_SECONDS,
} from './config.js';

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const pad = (n) => String(n).padStart(2, '0');

/** True when the Gregorian calendar has this day: there is no 30 February. */
function isRealAdDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const isAdDateText = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && isRealAdDate(...value.split('-').map(Number));

const NEPSE_UA = 'Mozilla/5.0';
const NEPSE_COMPANIES_URL = 'https://nepalipaisa.com/api/GetCompanies';
const MEROLAGANI_CHART_URL =
  'https://www.merolagani.com/handlers/TechnicalChartHandler.ashx';

const HOLIDAYS = holidaysDataset?.holidays ?? [];
const HOLIDAYS_GENERATED_AT = holidaysDataset?.generatedAt ?? null;

/**
 * Builds a successful tool result with a structured payload and a short text
 * fallback (the MCP spec asks for both).
 *
 * @param {unknown} structuredContent
 * @param {string} text
 * @returns {{ content: Array<{ type: 'text', text: string }>, structuredContent: unknown }}
 * @since 4.12.0
 */
function ok(structuredContent, text) {
  return {
    content: [{ type: 'text', text }],
    structuredContent,
  };
}

/**
 * Builds an error tool result. The text is the user-facing message.
 *
 * @param {string} message
 * @returns {{ content: Array<{ type: 'text', text: string }>, isError: true }}
 * @since 4.12.0
 */
function fail(message) {
  return {
    content: [{ type: 'text', text: message }],
    isError: true,
  };
}

/**
 * Resolves an abort signal that fires on either the upstream timeout or the
 * client disconnect (whichever comes first).
 *
 * @param {{ signal?: AbortSignal }} deps
 * @returns {AbortSignal}
 * @since 4.12.0
 */
function upstreamSignal(deps) {
  const timeout = AbortSignal.timeout(UPSTREAM_TIMEOUT_MS);
  if (deps?.signal) {
    return typeof AbortSignal.any === 'function'
      ? AbortSignal.any([timeout, deps.signal])
      : timeout;
  }
  return timeout;
}

/**
 * Fetches an upstream URL, optionally caching the response body on the edge
 * (caches.default) for `ttlSeconds`. Falls back to a plain fetch when no
 * cache is available (for example in unit tests).
 *
 * @param {object} deps
 * @param {string} cacheKey
 * @param {number} ttlSeconds
 * @param {string} url
 * @param {RequestInit} init
 * @returns {Promise<Response>}
 * @since 4.12.0
 */
async function cachedFetch(deps, cacheKey, ttlSeconds, url, init) {
  const fetchFn = deps?.fetchFn || globalThis.fetch;
  const cache = deps?.cache || globalThis.caches?.default;
  const cacheUrl = `https://mcp-cache.local/${cacheKey}`;

  if (cache) {
    try {
      const hit = await cache.match(cacheUrl);
      if (hit) return hit;
    } catch {
      // ignore cache read errors
    }
  }

  const res = await fetchFn(url, { ...init, signal: upstreamSignal(deps) });

  if (cache && res.ok) {
    try {
      const copy = new Response(res.clone().body, {
        status: res.status,
        statusText: res.statusText,
        headers: {
          'Content-Type': res.headers.get('Content-Type') || 'application/json',
          'Cache-Control': `max-age=${ttlSeconds}`,
        },
      });
      await cache.put(cacheUrl, copy);
    } catch {
      // ignore cache write errors
    }
  }

  return res;
}

/** @returns {{ symbol: string, name: string, sector: string|null }[]} */
function mapCompanies(result) {
  if (!Array.isArray(result)) return [];
  return result.map((c) => ({
    symbol: c?.stockSymbol ?? null,
    name: c?.companyName ?? null,
    sector: c?.sectorName ?? null,
  }));
}

/**
 * Fetches and parses the full NEPSE company list (cached).
 *
 * @param {object} deps
 * @returns {Promise<Array<{ symbol: string, name: string, sector: string|null }>>}
 * @since 4.12.0
 */
async function getCompanies(deps) {
  const res = await cachedFetch(
    deps,
    'nepse-companies',
    COMPANIES_CACHE_TTL_SECONDS,
    NEPSE_COMPANIES_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': NEPSE_UA },
      body: '[]',
    },
  );
  if (!res.ok) {
    throw new Error(`NEPSE company search failed with status ${res.status}.`);
  }
  const json = await res.json();
  return mapCompanies(json?.result);
}

const toNumber = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const round2 = (value) => Math.round(value * 100) / 100;

/**
 * Derives a quote object from a merolagani TechnicalChartHandler response.
 *
 * @param {object} json
 * @returns {{ ltp: number|null, prevClose: number|null, open: number|null, high: number|null, low: number|null, volume: number|null, change: number|null, changePercent: number|null }|null}
 * @since 4.12.0
 */
function deriveQuote(json) {
  const { c, o, h, l, v } = json;
  if (!Array.isArray(c) || c.length === 0) return null;
  const last = c.length - 1;
  const ltp = toNumber(c[last]);
  const prevClose = last > 0 ? toNumber(c[last - 1]) : null;
  const open = toNumber(o?.[last]);
  const high = toNumber(h?.[last]);
  const low = toNumber(l?.[last]);
  const volume = toNumber(v?.[last]);
  const change = ltp !== null && prevClose !== null ? round2(ltp - prevClose) : null;
  const changePercent =
    change !== null && prevClose ? round2((change / prevClose) * 100) : null;
  return { ltp, prevClose, open, high, low, volume, change, changePercent };
}

// ── get_nepali_date ─────────────────────────────────────────────────────────

async function getNepaliDate(args, deps) {
  const timezone = args.timezone || 'Asia/Kathmandu';
  const now = deps?.now ?? new Date();

  let adYear;
  let adMonth;
  let adDay;
  let weekday;
  try {
    const dateFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = dateFmt.formatToParts(now);
    const get = (type) => parts.find((p) => p.type === type)?.value;
    adYear = Number(get('year'));
    adMonth = Number(get('month'));
    adDay = Number(get('day'));
    weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'long',
    }).format(now);
  } catch {
    return fail(`Invalid timezone "${timezone}". Use an IANA timezone name such as Asia/Kathmandu.`);
  }

  const bs = adToBs(adYear, adMonth, adDay);
  if (!bs) {
    return fail(
      `AD ${adYear}-${pad(adMonth)}-${pad(adDay)} is outside the supported Bikram Sambat range.`,
    );
  }
  const [bsYear, bsMonth, bsDay] = bs.split(' ').map(Number);

  return ok(
    {
      bsYear,
      bsMonth,
      bsDay,
      adDate: `${adYear}-${pad(adMonth)}-${pad(adDay)}`,
      weekday,
      timezone,
    },
    `Today is Bikram Sambat ${bsYear}-${pad(bsMonth)}-${pad(bsDay)} (AD ${adYear}-${pad(adMonth)}-${pad(adDay)}), ${weekday}, in ${timezone}.`,
  );
}

// ── convert_date ────────────────────────────────────────────────────────────

async function convertDate(args) {
  const { from, year, month, day } = args;

  if (from === 'ad') {
    const bs = isRealAdDate(year, month, day) ? adToBs(year, month, day) : null;
    if (!bs) {
      return fail(`AD ${year}-${pad(month)}-${pad(day)} is not a date, or is outside the supported range (AD 1944 to 2133).`);
    }
    const [bsYear, bsMonth, bsDay] = bs.split(' ').map(Number);
    return ok(
      {
        from: 'ad',
        to: 'bs',
        ad: { year, month, day },
        bs: { year: bsYear, month: bsMonth, day: bsDay },
      },
      `AD ${year}-${pad(month)}-${pad(day)} is Bikram Sambat ${bsYear}-${pad(bsMonth)}-${pad(bsDay)}.`,
    );
  }

  const ad = bsToAd(year, month, day);
  if (!ad) {
    return fail(
      `Bikram Sambat ${year}-${pad(month)}-${pad(day)} is outside the supported range (BS ${BS_TABLE_START_YEAR} to ${BS_TABLE_END_YEAR}).`,
    );
  }
  const [adYear, adMonth, adDay] = ad.split('-').map(Number);
  return ok(
    {
      from: 'bs',
      to: 'ad',
      bs: { year, month, day },
      ad: { year: adYear, month: adMonth, day: adDay },
    },
    `Bikram Sambat ${year}-${pad(month)}-${pad(day)} is AD ${ad}.`,
  );
}

// ── get_nepali_month_calendar ───────────────────────────────────────────────

async function getNepaliMonthCalendar(args) {
  const { bsYear, bsMonth } = args;
  const months = NEPALI_YEARS_AND_DAYS_IN_MONTHS[bsYear];
  if (!months || bsMonth < 1 || bsMonth > 12) {
    return fail(
      `Bikram Sambat ${bsYear}-${bsMonth} is outside the supported range (BS ${BS_TABLE_START_YEAR} to ${BS_TABLE_END_YEAR}).`,
    );
  }

  const daysInMonth = months[bsMonth - 1];
  const days = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const ad = bsToAd(bsYear, bsMonth, day);
    const weekday = ad ? WEEKDAYS[new Date(`${ad}T00:00:00Z`).getUTCDay()] : null;
    days.push({ day, adDate: ad, weekday });
  }

  return ok(
    { bsYear, bsMonth, daysInMonth, days },
    `Bikram Sambat ${bsYear}-${pad(bsMonth)} has ${daysInMonth} days, from AD ${days[0].adDate} to AD ${days[daysInMonth - 1].adDate}.`,
  );
}

// ── list_nepali_holidays ────────────────────────────────────────────────────

async function listNepaliHolidays(args) {
  const { bsYear, bsMonth, adStart, adEnd } = args;

  // An empty answer would read as "there are no holidays", so say what is wrong.
  for (const [name, value] of [['adStart', adStart], ['adEnd', adEnd]]) {
    if (value && !isAdDateText(value)) return fail(`${name} must be a real date as YYYY-MM-DD.`);
  }
  if (bsMonth !== undefined && (bsMonth < 1 || bsMonth > 12)) return fail('bsMonth must be 1 to 12.');

  let holidays = HOLIDAYS;

  if (adStart) holidays = holidays.filter((h) => h.date >= adStart);
  if (adEnd) holidays = holidays.filter((h) => h.date <= adEnd);

  if (bsYear !== undefined || bsMonth !== undefined) {
    holidays = holidays.filter((h) => {
      const [y, m, d] = h.date.split('-').map(Number);
      const bs = adToBs(y, m, d);
      if (!bs) return false;
      const [by, bm] = bs.split(' ').map(Number);
      if (bsYear !== undefined && by !== bsYear) return false;
      if (bsMonth !== undefined && bm !== bsMonth) return false;
      return true;
    });
  }

  holidays = [...holidays].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const preview = holidays.slice(0, 8).map((h) => `${h.date} ${h.name}`).join('; ');
  const suffix =
    holidays.length > 8 ? `; and ${holidays.length - 8} more` : '';
  const text =
    holidays.length === 0
      ? 'No Nepali holidays match the given filters.'
      : `${holidays.length} holiday(s): ${preview}${suffix}`;

  return ok(
    { generatedAt: HOLIDAYS_GENERATED_AT, count: holidays.length, holidays },
    text,
  );
}

// ── search_nepse_companies ──────────────────────────────────────────────────

async function searchNepseCompanies(args, deps) {
  const query = String(args.query ?? '').trim().toLowerCase();
  if (!query) return fail('query must be a non-empty string.');

  let companies;
  try {
    companies = await getCompanies(deps);
  } catch (error) {
    return fail(error.message);
  }

  const results = companies
    .filter(
      (c) =>
        (c.symbol ?? '').toLowerCase().includes(query) ||
        (c.name ?? '').toLowerCase().includes(query),
    )
    .slice(0, 25);

  const text =
    results.length === 0
      ? `No NEPSE companies match "${args.query}".`
      : `${results.length} match(es): ${results.map((c) => `${c.symbol} (${c.name})`).join('; ')}`;

  return ok({ query: args.query, count: results.length, results }, text);
}

// ── get_nepse_quote ─────────────────────────────────────────────────────────

async function getNepseQuote(args, deps) {
  const symbol = String(args.symbol ?? '').trim().toUpperCase();
  if (!symbol) return fail('symbol must be a non-empty string.');

  // The provider takes Unix seconds. Given dates it redirects to an error page.
  const rangeEnd = Math.floor(Date.now() / 1000);
  const rangeStart = rangeEnd - 90 * 24 * 60 * 60;
  const url =
    `${MEROLAGANI_CHART_URL}?type=get_advanced_chart&symbol=${encodeURIComponent(symbol)}` +
    `&resolution=1D&rangeStartDate=${rangeStart}&rangeEndDate=${rangeEnd}&from=&isAdjust=1`;

  let json;
  try {
    const res = await cachedFetch(
      deps,
      `nepse-quote:${symbol.toLowerCase()}`,
      QUOTE_CACHE_TTL_SECONDS,
      url,
      { method: 'GET', headers: { 'User-Agent': NEPSE_UA } },
    );
    if (!res.ok) {
      return fail(`NEPSE quote for ${symbol} failed with status ${res.status}.`);
    }
    json = await res.json();
  } catch (error) {
    return fail(`NEPSE quote for ${symbol} failed: ${error.message}`);
  }

  if (json?.s !== 'ok') {
    return fail(`No quote data for symbol ${symbol}.`);
  }
  const quote = deriveQuote(json);
  if (!quote || quote.ltp === null) {
    return fail(`No quote data for symbol ${symbol}.`);
  }

  const asOf = new Date().toISOString();
  return ok(
    {
      symbol,
      quote,
      source: 'merolagani.com (NEPSE)',
      asOf,
      disclaimer: 'Prices are delayed and this is not financial advice.',
    },
    `${symbol}: LTP Rs ${quote.ltp} (previous close ${quote.prevClose}), open ${quote.open}, high ${quote.high}, low ${quote.low}. Delayed, not financial advice.`,
  );
}

/**
 * The remote-tool handler table, keyed by tool name. The Worker's
 * createServer() registers each remote tool from the manifest against the
 * matching entry here; a missing entry is a programmer error caught at
 * registration time.
 *
 * @type {Record<string, (args: object, deps?: object) => Promise<object>>}
 * @since 4.12.0
 */
export const HANDLERS = {
  get_nepali_date: getNepaliDate,
  convert_date: convertDate,
  get_nepali_month_calendar: getNepaliMonthCalendar,
  list_nepali_holidays: listNepaliHolidays,
  search_nepse_companies: searchNepseCompanies,
  get_nepse_quote: getNepseQuote,
};
