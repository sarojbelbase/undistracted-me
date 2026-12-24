/**
 * What someone owns, worked out from their buys and the last prices. Pure.
 *
 * Two rules hold everywhere: different currencies are never added together, and
 * a price we do not have is `null`, never 0.
 */
import { displaySymbol, isIntlSymbol, intlTicker } from './utils';

/** The market index. It can be watched, nobody can buy it. */
export const INDEX = 'NEPSE';
export const canOwn = (symbol) => symbol !== INDEX;

/** How many stocks the card shows. */
export const MAX_WATCHED = 3;

// The last part of an international ticker says where it is traded, so what it
// is paid in. London, Tel Aviv and Johannesburg quote in hundredths.
const CURRENCY_BY_SUFFIX = {
  NS: 'INR', BO: 'INR', L: 'GBX', T: 'JPY', HK: 'HKD', SS: 'CNY', SZ: 'CNY',
  DE: 'EUR', F: 'EUR', PA: 'EUR', AS: 'EUR', MI: 'EUR', MC: 'EUR', BR: 'EUR',
  LS: 'EUR', HE: 'EUR', VI: 'EUR', IR: 'EUR', AT: 'EUR', TO: 'CAD', V: 'CAD',
  AX: 'AUD', NZ: 'NZD', SW: 'CHF', KS: 'KRW', KQ: 'KRW', SI: 'SGD', TW: 'TWD',
  TWO: 'TWD', SA: 'BRL', MX: 'MXN', ST: 'SEK', OL: 'NOK', CO: 'DKK', BK: 'THB',
  KL: 'MYR', JK: 'IDR', IS: 'TRY', SR: 'SAR', WA: 'PLN', TA: 'ILA', JO: 'ZAC',
};

export function currencyOf(symbol) {
  if (!isIntlSymbol(symbol)) return 'NPR';
  const suffix = intlTicker(symbol).split('.')[1];
  return CURRENCY_BY_SUFFIX[suffix?.toUpperCase()] ?? 'USD';
}

const number = (v) => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const positive = (v) => {
  const n = number(v);
  return n != null && n > 0 ? n : null;
};

const percent = (part, whole) => (whole > 0 ? (part / whole) * 100 : null);

/** One stock someone owns, or null when none of its buys has units. */
export function position(symbol, lots, chart, today) {
  let units = 0;
  let cost = 0;
  // `index` is the place in what is saved, so an edit finds the right buy.
  const rows = (lots ?? []).map((lot, index) => ({ ...lot, index }));
  const counted = rows.filter((lot) => positive(lot.units) && number(lot.price) != null);
  for (const lot of counted) {
    units += Number(lot.units);
    cost += Number(lot.units) * Number(lot.price);
  }
  if (!units) return null;

  const price = positive(chart?.ltp);
  const before = positive(chart?.prevClose);
  const value = price == null ? null : units * price;
  const gain = value == null ? null : value - cost;
  // A buy of today did not live through the whole day: it counts from its price.
  const change = price == null || before == null ? null : counted.reduce(
    (sum, lot) => sum + Number(lot.units) * (price - (lot.date === today ? Number(lot.price) : before)),
    0,
  );
  return {
    symbol,
    currency: currencyOf(symbol),
    units,
    cost,
    avgCost: cost / units,
    price,
    value,
    gain,
    gainPct: gain == null ? null : percent(gain, cost),
    today: change,
    todayPct: change == null ? null : percent(change, value - change),
    prices: chart?.prices ?? null,
    lots: rows
      .map((lot) => ({ ...lot, gain: price == null ? null : Number(lot.units) * (price - Number(lot.price)) }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date))),
  };
}

/** The total of one currency. Stocks without a price are named, not counted. */
function total(currency, positions) {
  const priced = positions.filter((p) => p.value != null);
  const sum = (key, of = priced) => of.reduce((n, p) => n + p[key], 0);
  const known = priced.filter((p) => p.today != null);
  const value = priced.length ? sum('value') : null;
  const gain = priced.length ? sum('gain') : null;
  const today = known.length ? sum('today', known) : null;
  return {
    currency,
    count: positions.length,
    value,
    paid: sum('cost', positions),
    gain,
    gainPct: gain == null ? null : percent(gain, sum('cost')),
    today,
    todayPct: today == null ? null : percent(today, sum('value', known) - today),
    missing: positions.filter((p) => p.value == null).map((p) => displaySymbol(p.symbol)),
  };
}

/**
 * Everything the Holdings page shows.
 *
 * @param {string[]} symbols                       the stocks on the card
 * @param {Record<string, {lots: object[]}>} holdings
 * @param {Record<string, object|null>} charts     the last prices by symbol
 * @param {string} today                           YYYY-MM-DD
 * @returns {{ positions, totals, watching }} positions and totals start with the
 *   currency most stocks are in, then the largest value
 */
export function buildPortfolio({ symbols, holdings, charts, today }) {
  const byCurrency = new Map();
  for (const [symbol, held] of Object.entries(holdings ?? {})) {
    const p = position(symbol, held?.lots, charts[symbol], today);
    if (p) byCurrency.set(p.currency, [...(byCurrency.get(p.currency) ?? []), p]);
  }
  const groups = [...byCurrency].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const positions = groups.flatMap(([, list]) => (
    list.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || b.cost - a.cost)
  ));
  const owned = new Set(positions.map((p) => p.symbol));
  return {
    positions,
    totals: groups.map(([currency, list]) => total(currency, list)),
    watching: symbols.filter((s) => !owned.has(s)),
  };
}

/** Today as YYYY-MM-DD, by the clock of the person. */
export function todayISO(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
