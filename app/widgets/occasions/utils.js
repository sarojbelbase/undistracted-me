/**
 * Birthdays widget utilities
 */

import { humanizeTime } from '../../utilities/humanizeTime';
import { OCCASIONS_COPY as COPY } from './copy';

// ─── Date helpers ─────────────────────────────────────────────────────────────

/**
 * Returns the next calendar occurrence of a month/day as a JS Date.
 * If the date has already passed this year, returns next year's date.
 */
export const nextOccurrence = (month, day) => {
  // Clamp month/day to valid ranges so JS Date auto-normalization (Feb 30 → Mar 2,
  // month 13 → next Jan, day 0 → last day of prev month) can't silently corrupt
  // the date.
  const m = Math.max(1, Math.min(12, Math.trunc(month) || 1));
  const d = Math.max(1, Math.min(31, Math.trunc(day) || 1));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const build = (year) => {
    const candidate = new Date(year, m - 1, d);
    // If the day overflowed the month (e.g. Feb 30 → Mar 2, or Feb 29 in a
    // non-leap year → Mar 1), snap to the last valid day of the intended month.
    return candidate.getMonth() !== m - 1 ? new Date(year, m, 0) : candidate;
  };

  const thisYear = build(now.getFullYear());
  if (thisYear >= today) return thisYear;
  return build(now.getFullYear() + 1);
};

/**
 * Days from today (midnight) to a target Date. Always >= 0.
 */
export const daysAway = (date) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((target - today) / 86_400_000));
};

/**
 * Enriches a raw cache entry { id, name, type, month, day }
 * with live computed fields: nextDate, daysAway.
 */
export const enrich = (entry) => {
  const next = nextOccurrence(entry.month, entry.day);
  return { ...entry, nextDate: next, daysAway: daysAway(next) };
};

/**
 * Sorts and slices a raw entries array into a max-3 upcoming list.
 * Returns enriched entries sorted by daysAway ascending.
 * Deduplicates by (name, type, month, day): keeping the soonest occurrence
 * (handles overlap between Google Contacts and manual entries).
 */
export const computeUpcoming = (raw, limit = 3) => {
  const seen = new Set();
  return raw
    .map(enrich)
    .filter(e => e.daysAway >= 0)
    .sort((a, b) => a.daysAway - b.daysAway)
    .filter(e => {
      const key = `${(e.name || '').toLowerCase()}|${e.type}|${e.month}|${e.day}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
};

// ─── Display helpers ──────────────────────────────────────────────────────────

/**
 * Human-readable "days away" label.
 * Today → "Today", tomorrow → "Tomorrow", further out → "in N days/weeks/months".
 */
export const daysLabel = (n) => {
  if (n <= 0) return COPY.today;
  if (n === 1) return COPY.tomorrow;
  const target = new Date(Date.now() + n * 86400000);
  return humanizeTime(target).full;
};

export const typeLabel = (type) => COPY.types[type] ?? COPY.types.birthday;

/**
 * What it is called: "Asha's birthday". A day somebody typed in is called what
 * they typed and so is a name that says the occasion already.
 */
export const occasionTitle = ({ name, type, _source }) => {
  const own = _source === 'manual' && type === 'other';
  if (own || /birthday|anniversary/i.test(name)) return name;
  return (COPY.names[type] ?? COPY.names.birthday)(name);
};

/** "December 27": the day, without a year that would only be the next one. */
export const dayLabel = ({ month, day }, length = 'long') =>
  new Date(2000, month - 1, day).toLocaleDateString('en', { day: 'numeric', month: length });

// ─── Avatar color ─────────────────────────────────────────────────────────────

// One hue per person. The disc is a light mix of it (.occ-avatar), so it sits
// well on a light and on a dark card.
const AVATAR_PALETTE = ['#c0392b', '#c0732b', '#b08800', '#1e8c5a', '#1a6aa0', '#5b3db8', '#a0359c', '#6b6b6b']
  .map((fg) => ({ fg }));

export const avatarColor = (name) => {
  const s = String(name || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
};

/** First letter of the first word, uppercase. */
export const avatarLetter = (name) => (name || '?')[0].toUpperCase();

// ─── Age formatting ───────────────────────────────────────────────────────────
// Sourced from utilities/index.js: single canonical implementation.
export { humanizeAge } from '../../utilities';
