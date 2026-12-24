import dayjs from 'dayjs';
import { PRESET_MAP } from './presets';
import { CURRENCIES, CYCLES, CYCLE_MAP, MAX_ROWS } from './constants';

export { CURRENCIES, CYCLES, CYCLE_MAP, MAX_ROWS };
export { formatMoney as fmtMoney } from '../../data/currencies';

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

/** The same to start a line with: "In 5 days", "Next year". */
export const billWords = (days) => {
  const words = formatIn(days).toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** What a subscription costs in a month. */
export const monthlyCost = (sub) => Number(sub.amount) * (CYCLE_MAP[sub.cycle] ?? CYCLE_MAP.monthly).perMonth;

// Same tiers as the Occasions DaysChip.
export const chipTone = (days) =>
  days <= 0 ? 'today' : days === 1 ? 'soon' : days <= 7 ? 'near' : 'far';

const cents = (n) => Math.round(n * 100) / 100;

/**
 * What everything that runs costs: one sum per currency, since there are no
 * exchange rates to add them up with. The currency used most comes first.
 */
export const totalsByCurrency = (subs) => {
  const sums = new Map();
  for (const s of subs) {
    if (s.paused) continue;
    const sum = sums.get(s.currency) ?? { currency: s.currency, count: 0, month: 0 };
    sum.count += 1;
    sum.month += monthlyCost(s);
    sums.set(s.currency, sum);
  }
  return [...sums.values()]
    .map((sum) => ({ ...sum, month: cents(sum.month), year: cents(sum.month * 12) }))
    .sort((a, b) => b.count - a.count);
};

/** The currencies in use, paused ones included, most used first. */
export const currenciesInUse = (subs) =>
  totalsByCurrency(subs.map((s) => ({ ...s, paused: false }))).map((t) => t.currency);

const PALETTE = ['#C2410C', '#B45309', '#A16207', '#4D7C0F', '#0F766E', '#1D4ED8', '#7C3AED', '#BE185D'];
const hash = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

export const colorFor = (sub) =>
  PRESET_MAP[sub.presetId]?.color ?? PALETTE[hash(sub.name) % PALETTE.length];
