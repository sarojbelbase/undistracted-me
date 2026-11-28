/**
 * Bikram Sambat ↔ Gregorian (AD) conversion.
 *
 * Pure, dependency-light so it can be imported by the client, the service
 * worker and the holidays scraper (scripts/scrape-holidays.mjs →
 * api/_holidays.js) without pulling dayjs in. Both directions share the same
 * canonical BS table (app/data/bikramSambatCalendar.js) and the same day-count
 * anchor, so they are exact inverses (verified by round-trip tests).
 *
 * Anchor: BS 2000 Poush 17 === AD 1944-01-01.
 */
import {
  NEPALI_YEARS_AND_DAYS_IN_MONTHS,
  BS_TABLE_START_YEAR,
  BS_TABLE_END_YEAR,
} from '../data/bikramSambatCalendar.js';

// Base anchor: the day-count origin shared by both directions.
const BASE_BS_YEAR = 2000;
const BASE_BS_MONTH = 9; // Poush
const BASE_BS_DAY = 17; // Poush 17, 2000 === 1944-01-01
const BASE_AD_UTC = Date.UTC(1944, 0, 1);

// AD→BS starts counting from the day before the anchor (BS 2000-09-16 ===
// AD 1943-12-31), exactly as the original converter did.
const BASE_AD_YEAR = 1944;
const BASE_BS_START_DAY = 16;
// The table ends at BS_TABLE_END_YEAR, which starts in mid-April of
// (BS_TABLE_END_YEAR - 57) AD.
const MAX_AD_YEAR = BS_TABLE_END_YEAR - 57;

const DAYS_IN_MONTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const LEAP_YEAR_DAYS_IN_MONTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const pad = (n) => String(n).padStart(2, '0');

const isLeapYear = (year) => (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);

const isAdDateInRange = (year, month, day) => (
  year >= BASE_AD_YEAR && year <= MAX_AD_YEAR
  && month >= 1 && month <= 12
  && day >= 1 && day <= 31
);

// Pure-function memo: one entry per unique (yy, mm, dd) triple. The new-tab
// page asks for today's BS date every second, so even a trivial cache removes
// ~86 400 redundant algorithm runs per day. Memoisation is referentially
// transparent: same input, same output, no observable side effect.
const _adToBsCache = new Map();

/**
 * Convert a Gregorian date to a Bikram Sambat "YYYY M D" string.
 *
 * Pure and dependency-free: no dayjs, no DOM, no storage.
 *
 * @param {number} adYear  Gregorian year (1944–2133, derived from the BS table)
 * @param {number} adMonth 1–12
 * @param {number} adDay   1–31
 * @returns {string|null} "2083 1 1", or null when out of range / invalid.
 * @since 4.12.0
 */
export function adToBs(adYear, adMonth, adDay) {
  const cacheKey = `${adYear}|${adMonth}|${adDay}`;
  const cached = _adToBsCache.get(cacheKey);
  if (cached !== undefined) return cached;

  if (!isAdDateInRange(adYear, adMonth, adDay)) return null;

  // ── Gregorian day count ─────────────────────────────────────────────────
  // Count total days elapsed from 1944-01-01 (BASE_AD_YEAR) to the input date.
  // Use direct 365/366 addition: avoids a per-year array reduce + allocation.
  let totalEnglishDays = 0;
  for (let year = BASE_AD_YEAR; year < adYear; year++) {
    totalEnglishDays += isLeapYear(year) ? 366 : 365;
  }
  // Accumulate elapsed months via index loop: avoids .slice() allocation.
  const monthDays = isLeapYear(adYear) ? LEAP_YEAR_DAYS_IN_MONTHS : DAYS_IN_MONTHS;
  for (let m = 0; m < adMonth - 1; m++) {
    totalEnglishDays += monthDays[m];
  }
  totalEnglishDays += adDay;

  // ── BS calendar advance ─────────────────────────────────────────────────
  // Advance from BS 2000-09-16 by month-by-month jumps instead of
  // one-day-at-a-time. Worst-case iterations drop from ~30 000 (day loop
  // over ~82 years) to ~984 (12 months × ~82 years).
  let nepaliYear = BASE_BS_YEAR;
  let nepaliMonth = BASE_BS_MONTH;
  let nepaliDay = BASE_BS_START_DAY;

  // Safety net: never walk past the end of the table.
  if (!NEPALI_YEARS_AND_DAYS_IN_MONTHS[nepaliYear]) return null;

  // Step 1: exhaust the partial starting BS month in a single subtraction.
  const daysInStartMonth = NEPALI_YEARS_AND_DAYS_IN_MONTHS[nepaliYear][nepaliMonth - 1];
  const daysRemainingInStartMonth = daysInStartMonth - nepaliDay;

  if (totalEnglishDays <= daysRemainingInStartMonth) {
    // Target is still within the starting partial month: done.
    nepaliDay += totalEnglishDays;
    const result = `${nepaliYear} ${nepaliMonth} ${nepaliDay}`;
    _adToBsCache.set(cacheKey, result);
    return result;
  }

  // Step 2: skip past the partial starting month, then advance full months.
  totalEnglishDays -= daysRemainingInStartMonth + 1;
  nepaliMonth++;
  nepaliDay = 1;
  if (nepaliMonth > 12) { nepaliYear++; nepaliMonth = 1; }

  while (totalEnglishDays > 0) {
    const months = NEPALI_YEARS_AND_DAYS_IN_MONTHS[nepaliYear];
    if (!months) return null;
    const dm = months[nepaliMonth - 1];
    if (totalEnglishDays < dm) {
      nepaliDay = 1 + totalEnglishDays;
      break;
    }
    totalEnglishDays -= dm;
    nepaliMonth++;
    if (nepaliMonth > 12) { nepaliYear++; nepaliMonth = 1; }
  }

  const result = `${nepaliYear} ${nepaliMonth} ${nepaliDay}`;
  _adToBsCache.set(cacheKey, result);
  return result;
}

/**
 * Convert a Bikram Sambat date to a Gregorian 'YYYY-MM-DD' string.
 *
 * @param {number} bsYear  BS year (e.g. 2083)
 * @param {number} bsMonth 1–12 (1 = Baisakh … 12 = Chaitra)
 * @param {number} bsDay   1–32
 * @returns {string|null} 'YYYY-MM-DD', or null when out of range / invalid.
 */
export function bsToAd(bsYear, bsMonth, bsDay) {
  const table = NEPALI_YEARS_AND_DAYS_IN_MONTHS;
  if (!table[bsYear] || bsMonth < 1 || bsMonth > 12 || bsDay < 1) return null;
  if (bsDay > table[bsYear][bsMonth - 1]) return null;

  // Count days from the anchor (BS 2000 Poush 17) to the target BS date.
  let days = 0;
  let y = BASE_BS_YEAR;
  let m = BASE_BS_MONTH;
  let d = BASE_BS_DAY;

  while (y < bsYear || (y === bsYear && m < bsMonth)) {
    days += table[y][m - 1] - d + 1; // remaining days in current month (inclusive)
    d = 1;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  days += bsDay - d;

  const ad = new Date(BASE_AD_UTC + days * 86400000);
  return `${ad.getUTCFullYear()}-${pad(ad.getUTCMonth() + 1)}-${pad(ad.getUTCDate())}`;
}
