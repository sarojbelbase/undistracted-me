import { CYCLE_MAP } from './constants';

/**
 * Dependency-free next-renewal date for the service worker.
 *
 * The page-side utils.js computes this with dayjs; the service worker must
 * not import dayjs, so this module reimplements `nextRenewal` in plain Date
 * arithmetic. Mirrors utils.js exactly (count from anchor, month-end clamp)
 * and returns a YYYY-MM-DD string instead of a dayjs object.
 */

const pad = (n) => String(n).padStart(2, '0');

const parseYmd = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
};

const formatYmd = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;

const cmp = (a, b) => a.y - b.y || a.m - b.m || a.d - b.d;

// Clamp day-of-month to the target month's last day (Jan 31 + 1mo -> Feb 28).
const clamp = (y, m, d) => {
  const last = new Date(y, m, 0).getDate();
  return { y, m, d: Math.min(d, last) };
};

const addMonths = ({ y, m, d }, n) => {
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = total - ny * 12 + 1;
  return clamp(ny, nm, d);
};

const addYears = ({ y, m, d }, n) => clamp(y + n, m, d);

const addWeeks = ({ y, m, d }, n) => {
  const dt = new Date(y, m - 1, d + n * 7);
  return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
};

const addStep = (base, unit, k) => {
  if (unit === 'week') return addWeeks(base, k);
  if (unit === 'year') return addYears(base, k);
  return addMonths(base, k);
};

/** Whole-number estimate of steps between two dates in a unit (floor, never over). */
const estimateSteps = (base, today, unit) => {
  if (unit === 'week') {
    const ms = new Date(today.y, today.m - 1, today.d) - new Date(base.y, base.m - 1, base.d);
    return Math.max(0, Math.floor(ms / (7 * 86400000)));
  }
  if (unit === 'year') return Math.max(0, today.y - base.y);
  return Math.max(0, (today.y - base.y) * 12 + (today.m - base.m));
};

/** Next billing date (YYYY-MM-DD) on or after `today` (YYYY-MM-DD). */
export const nextRenewalDate = (anchor, cycleId, today) => {
  const c = CYCLE_MAP[cycleId] ?? CYCLE_MAP.monthly;
  const base = parseYmd(anchor);
  const todayDate = parseYmd(today);
  if (cmp(base, todayDate) >= 0) return formatYmd(base);

  let k = Math.max(0, Math.floor(estimateSteps(base, todayDate, c.unit) / c.step));
  let next = addStep(base, c.unit, k * c.step);
  while (cmp(next, todayDate) < 0) {
    k += 1;
    next = addStep(base, c.unit, k * c.step);
  }
  return formatYmd(next);
};
