/** Finding a stock: the Nepali list and the international search as one. Pure. */
import { INTL_PREFIX } from './utils';
import { INDEX } from './portfolio';

/** Rows in the list. More than this is a reason to keep typing. */
export const ROWS = 5;
/** Rows that Nepali stocks may take while there are international ones too. */
const SHARE = 3;

export const NEPSE_MARKET = 'NEPSE';
const INDEX_ROW = { symbol: INDEX, name: 'The whole market', market: 'Index' };

/** Offered before anything is typed. */
export const POPULAR = [
  INDEX_ROW,
  { symbol: 'NABIL', name: 'Nabil Bank', market: NEPSE_MARKET },
  { symbol: 'NTC', name: 'Nepal Telecom', market: NEPSE_MARKET },
  { symbol: `${INTL_PREFIX}AAPL`, name: 'Apple Inc.', market: 'NASDAQ' },
  { symbol: `${INTL_PREFIX}TSLA`, name: 'Tesla, Inc.', market: 'NASDAQ' },
  { symbol: 'NICA', name: 'NIC Asia Bank', market: NEPSE_MARKET },
  { symbol: `${INTL_PREFIX}MSFT`, name: 'Microsoft Corporation', market: 'NASDAQ' },
  { symbol: `${INTL_PREFIX}NVDA`, name: 'NVIDIA Corporation', market: 'NASDAQ' },
];

// The ticker itself, then how it starts, then how a word of the name starts.
function rank(symbol, name, q) {
  const s = symbol.toLowerCase();
  const n = name.toLowerCase();
  if (s === q) return 0;
  if (s.startsWith(q)) return 1;
  if (n.startsWith(q) || n.includes(` ${q}`)) return 2;
  return s.includes(q) || n.includes(q) ? 3 : null;
}

/** Nepali stocks for `query`, best match first. */
export function findCompanies(companies, query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const list = [INDEX_ROW, ...companies.map((c) => ({ symbol: c.symbol, name: c.name, market: NEPSE_MARKET }))];
  return list
    .map((row) => ({ row, at: rank(row.symbol, row.name, q) }))
    .filter((r) => r.at != null)
    .sort((a, b) => a.at - b.at || a.row.symbol.length - b.row.symbol.length || a.row.symbol.localeCompare(b.row.symbol))
    .map((r) => r.row);
}

/** What the international search answered, as rows. */
export const toRows = (quotes) => quotes.map((q) => ({
  symbol: `${INTL_PREFIX}${q.symbol}`,
  name: q.name || q.symbol,
  market: q.exchange || '',
}));

/**
 * The rows to show. Nepali matches come first because they are there at once, so
 * nothing moves when the international ones arrive: `waiting` slots stand in.
 *
 * @returns {{ rows: object[], waiting: number, more: number }}
 */
export function mergeResults(nepali, foreign, loading) {
  const share = loading || foreign.length ? SHARE : ROWS;
  const room = loading ? 0 : Math.max(0, ROWS - share - foreign.length);
  const here = nepali.slice(0, share + room);
  const there = foreign.slice(0, ROWS - here.length);
  return {
    rows: [...here, ...there],
    waiting: loading ? ROWS - here.length : 0,
    more: nepali.length - here.length + foreign.length - there.length,
  };
}
