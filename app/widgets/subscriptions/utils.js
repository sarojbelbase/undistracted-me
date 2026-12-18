import dayjs from 'dayjs';
import { PRESET_MAP } from './presets';
import { CURRENCIES, CYCLES, CYCLE_MAP, MAX_ROWS } from './constants';

export { CURRENCIES, CYCLES, CYCLE_MAP, MAX_ROWS };

/**
 * Next billing date on or after today. `anchor` is any known billing date
 * (past or future). We always count from the anchor (never from the previous
 * result) so month-end dates do not drift: Jan 31 -> Feb 28 -> Mar 31.
 */
export const nextRenewal = (anchor, cycleId, now = dayjs()) => {
  const c = CYCLE_MAP[cycleId] ?? CYCLE_MAP.monthly;
  const base = dayjs(anchor).startOf('day');
  const today = now.startOf('day');
  if (!base.isBefore(today)) return base;

  let k = Math.max(0, Math.floor(today.diff(base, c.unit, true) / c.step));
  let next = base.add(k * c.step, c.unit);
  while (next.isBefore(today)) {
    k += 1;
    next = base.add(k * c.step, c.unit);
  }
  return next;
};

export const computeRows = (subs, now = dayjs()) =>
  subs
    .map((s) => {
      const next = nextRenewal(s.startDate, s.cycle, now);
      return { ...s, next, daysAway: next.diff(now.startOf('day'), 'day') };
    })
    .sort(
      (a, b) =>
        Number(!!a.paused) - Number(!!b.paused) || a.daysAway - b.daysAway,
    );

// "Today", "Tomorrow", "in 5 days", "in 3 weeks", "in 5 months", "Next Year"
export const formatIn = (days) => {
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 14) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  if (days < 365) return `in ${Math.round(days / 30.44)} months`;
  return 'Next Year';
};

// Same tiers as the Occasions DaysChip.
export const chipTone = (days) =>
  days <= 0 ? 'today' : days === 1 ? 'soon' : days <= 7 ? 'near' : 'far';

const _moneyFormats = new Map();
export const fmtMoney = (n, currency = 'USD') => {
  const min = Number.isInteger(n) ? 0 : 2;
  try {
    const key = `${currency}|${min}`;
    let fmt = _moneyFormats.get(key);
    if (!fmt) {
      fmt = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
        minimumFractionDigits: min,
        maximumFractionDigits: 2,
      });
      _moneyFormats.set(key, fmt);
    }
    return fmt.format(n);
  } catch {
    return `${currency} ${n.toFixed(min)}`;
  }
};

// Paused subscriptions do not count. Currencies are never mixed, so the
// result is one total per currency: { USD: 24.97, NPR: 1500 }.
export const totalsByCurrency = (subs) =>
  subs.reduce((acc, s) => {
    if (s.paused) return acc;
    const perMonth = (CYCLE_MAP[s.cycle] ?? CYCLE_MAP.monthly).perMonth;
    acc[s.currency] = (acc[s.currency] ?? 0) + Number(s.amount) * perMonth;
    return acc;
  }, {});

export const formatTotals = (totals, months = 1) =>
  Object.entries(totals)
    .map(([cur, amt]) => fmtMoney(Math.round(amt * months * 100) / 100, cur))
    .join(' · ');

const PALETTE = ['#C2410C', '#B45309', '#A16207', '#4D7C0F', '#0F766E', '#1D4ED8', '#7C3AED', '#BE185D'];
const hash = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

export const colorFor = (sub) =>
  PRESET_MAP[sub.presetId]?.color ?? PALETTE[hash(sub.name) % PALETTE.length];
