/**
 * Tests for the pure BS ↔ AD converters in utilities/nepaliDate.js.
 *
 * What can go wrong:
 *  – The day-count anchor is off by one, shifting every converted date.
 *  – The two directions disagree: they must be exact inverses for every
 *    date both can represent.
 *  – Out-of-range / invalid dates throw instead of returning null.
 *  – The legacy convertEnglishToNepali alias drifts from adToBs.
 */
import { describe, it, expect } from 'vitest';
import { adToBs, bsToAd } from '../../../app/utilities/nepaliDate';
import { convertEnglishToNepali } from '../../../app/utilities/index';
import {
  NEPALI_YEARS_AND_DAYS_IN_MONTHS,
  BS_TABLE_START_YEAR,
  BS_TABLE_END_YEAR,
} from '../../../app/data/bikramSambatCalendar.js';
import { parseHolidaysFromWikitext } from '../../../api/_holidays.js';

const toBsParts = (bs) => bs.split(' ').map(Number);
const toAdParts = (ad) => ad.split('-').map(Number);
const formatBs = (y, m, d) => `${y} ${m} ${d}`;
const formatAd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Walk `count` consecutive AD days starting at y-m-d (UTC, no DST issues). */
function forEachAdDay(startYear, startMonth, startDay, count, fn) {
  const start = Date.UTC(startYear, startMonth - 1, startDay);
  for (let i = 0; i < count; i++) {
    const d = new Date(start + i * 86400000);
    fn(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
}

describe('bsToAd', () => {
  it('matches the anchor (BS 2000 Poush 17 = 1944-01-01)', () => {
    expect(bsToAd(2000, 9, 17)).toBe('1944-01-01');
  });

  it('matches a known real-world date (BS 2080 Baisakh 1 = 2023-04-14)', () => {
    expect(bsToAd(2080, 1, 1)).toBe('2023-04-14');
  });

  it('round-trips against convertEnglishToNepali across several years', () => {
    const samples = [
      [2023, 4, 14],
      [2023, 12, 25],
      [2024, 1, 1],
      [2024, 6, 15],
      [2025, 10, 30],
      [2026, 1, 1],
      [2026, 7, 4],
      [2027, 3, 8],
    ];
    for (const [y, m, d] of samples) {
      const bs = convertEnglishToNepali(y, m, d).split(' ').map(Number);
      expect(bsToAd(bs[0], bs[1], bs[2])).toBe(
        `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      );
    }
  });

  it('returns null for out-of-range or invalid inputs', () => {
    expect(bsToAd(1999, 1, 1)).toBeNull(); // before table
    expect(bsToAd(3000, 1, 1)).toBeNull(); // after table
    expect(bsToAd(2080, 13, 1)).toBeNull(); // bad month
    expect(bsToAd(2080, 1, 40)).toBeNull(); // bad day
  });
});

describe('adToBs', () => {
  it('matches the shared anchor (AD 1944-01-01 = BS 2000 Poush 17)', () => {
    expect(adToBs(1944, 1, 1)).toBe('2000 9 17');
  });

  it('matches a known real-world date (AD 2023-04-14 = BS 2080 Baisakh 1)', () => {
    expect(adToBs(2023, 4, 14)).toBe('2080 1 1');
  });

  it('keeps the legacy convertEnglishToNepali contract', () => {
    const samples = [
      [1944, 1, 1],
      [2023, 4, 14],
      [2024, 1, 1],
      [2026, 11, 27],
      [2133, 12, 31],
    ];
    for (const [y, m, d] of samples) {
      expect(convertEnglishToNepali(y, m, d)).toBe(adToBs(y, m, d));
      expect(typeof convertEnglishToNepali(y, m, d)).toBe('string');
    }
    expect(convertEnglishToNepali(1943, 12, 31)).toBe('Invalid date!');
    expect(convertEnglishToNepali(2134, 1, 1)).toBe('Invalid date!');
  });

  it('round-trips AD → BS → AD for every day of the first BS year', () => {
    // AD 1944-01-01 starts at BS 2000-09-17; 365 days covers the BS 2001
    // new year and several month rolls inside the table start.
    forEachAdDay(1944, 1, 1, 365, (y, m, d) => {
      const ad = formatAd(y, m, d);
      const bs = adToBs(y, m, d);
      expect(bs).not.toBeNull();
      expect(bsToAd(...toBsParts(bs))).toBe(ad);
    });
  });

  it('round-trips AD → BS → AD for the last 122 days of the AD cap', () => {
    // 2133-09-01 through 2133-12-31, ending exactly on BS 2190-09-15.
    forEachAdDay(2133, 9, 1, 122, (y, m, d) => {
      const ad = formatAd(y, m, d);
      const bs = adToBs(y, m, d);
      expect(bs).not.toBeNull();
      expect(bsToAd(...toBsParts(bs))).toBe(ad);
    });
    expect(adToBs(2133, 12, 31)).toBe('2190 9 15');
  });

  it('round-trips BS → AD → BS across the table start (BS 2000 Poush to Chaitra)', () => {
    const months = NEPALI_YEARS_AND_DAYS_IN_MONTHS[BS_TABLE_START_YEAR];
    for (let m = 9; m <= 12; m++) {
      const firstDay = m === 9 ? 17 : 1; // Poush 1–16 fall in AD 1943
      for (let d = firstDay; d <= months[m - 1]; d++) {
        const ad = bsToAd(BS_TABLE_START_YEAR, m, d);
        expect(ad).not.toBeNull();
        expect(adToBs(...toAdParts(ad))).toBe(formatBs(BS_TABLE_START_YEAR, m, d));
      }
    }
  });

  it('round-trips BS → AD → BS across the table end (BS 2190 through Poush 15)', () => {
    const months = NEPALI_YEARS_AND_DAYS_IN_MONTHS[BS_TABLE_END_YEAR];
    for (let m = 1; m <= 9; m++) {
      const lastDay = m === 9 ? 15 : months[m - 1]; // Poush 16+ falls in AD 2134
      for (let d = 1; d <= lastDay; d++) {
        const ad = bsToAd(BS_TABLE_END_YEAR, m, d);
        expect(ad).not.toBeNull();
        expect(adToBs(...toAdParts(ad))).toBe(formatBs(BS_TABLE_END_YEAR, m, d));
      }
    }
  });

  it('derives the AD cap from the table end', () => {
    expect(adToBs(BS_TABLE_END_YEAR - 57, 12, 31)).not.toBeNull();
    expect(adToBs(BS_TABLE_END_YEAR - 56, 1, 1)).toBeNull();
  });

  it('documents the exact table extremes (outside the range is null)', () => {
    // The BS table starts one day before the AD anchor.
    expect(bsToAd(BS_TABLE_START_YEAR, 9, 16)).toBe('1943-12-31');
    expect(adToBs(1943, 12, 31)).toBeNull();
    // BS 2190-09-16 and later land in AD 2134, past the AD cap.
    expect(bsToAd(BS_TABLE_END_YEAR, 9, 16)).toBe('2134-01-01');
    expect(adToBs(2134, 1, 1)).toBeNull();
  });

  it('returns null for out-of-range or invalid inputs', () => {
    expect(adToBs(1943, 12, 31)).toBeNull(); // before the AD anchor
    expect(adToBs(2134, 1, 1)).toBeNull(); // after the AD cap
    expect(adToBs(2026, 0, 1)).toBeNull(); // bad month
    expect(adToBs(2026, 13, 1)).toBeNull(); // bad month
    expect(adToBs(2026, 1, 0)).toBeNull(); // bad day
    expect(adToBs(2026, 1, 32)).toBeNull(); // bad day
  });
});

describe('parseHolidaysFromWikitext', () => {
  const wikitext = `
==General holidays==
===Day holiday===
{| class="wikitable"
|-
! Date
! Name
|-
|Jestha 15 || [[Republic Day (Nepal)|Republic Day]] || गणतन्त्र दिवस || Republic Day in Nepal.
|-
|May 1 || [[International Workers' Day]] || मजदुर दिवस || International Workers' Day
|}
===Festival holiday===
{| class="wikitable"
|-
|Baishak 1 || [[Nepali New Year]] || नयाँ बर्ष || First day of Bikram Sambat.
|-
|Kartik 4 ||[[Dashain#Day 10: Bijaya Dashami|Vijayadashami]] || विजया दशमी || Tika day.
|-
|Shawwal 1
| [[Eid al-Fitr]]
| इद उल फित्र
| End of Ramadan.
|-
| || [[Rama Navami|Ram Nawami]] || राम नवमी || Birth date of Lord Ram
|}
==Optional holidays==
{| class="wikitable"
|-
|Bhadra 13 || [[Gai Jatra]] || गाइ जात्रा || Newar community only
|}
`.trim();

  it('extracts BS and Gregorian holidays and skips lunar/optional/empty rows', () => {
    const holidays = parseHolidaysFromWikitext(wikitext, { adYears: [2026, 2027] });
    const byName = new Map(holidays.map((h) => [h.name, h.date]));

    // BS-date holiday present (Jestha 15 → AD in 2026/2027)
    expect(byName.has('Republic Day')).toBe(true);
    // Gregorian fixed-date holiday present for both years
    expect(byName.has('International Workers\' Day')).toBe(true);
    // Festival present
    expect(byName.has('Nepali New Year')).toBe(true);
    expect(byName.has('Vijayadashami')).toBe(true);

    // Lunar (Shawwal), empty-date (Ram Nawami) and Optional-section (Gai Jatra) excluded
    expect(byName.has('Eid al-Fitr')).toBe(false);
    expect(byName.has('Ram Nawami')).toBe(false);
    expect(byName.has('Gai Jatra')).toBe(false);

    // Gregorian dates expanded into both requested years
    const mayDays = holidays.filter((h) => h.name === 'International Workers\' Day').map((h) => h.date);
    expect(mayDays).toContain('2026-05-01');
    expect(mayDays).toContain('2027-05-01');
  });

  it('produces sorted, deduplicated dates', () => {
    const holidays = parseHolidaysFromWikitext(wikitext, { adYears: [2026] });
    const dates = holidays.map((h) => h.date);
    expect([...dates].sort()).toEqual(dates);
    expect(new Set(holidays.map((h) => `${h.date}|${h.name}`)).size).toBe(holidays.length);
  });

  it('tags every parsed holiday as Nepali', () => {
    const holidays = parseHolidaysFromWikitext(wikitext, { adYears: [2026] });
    expect(holidays.length).toBeGreaterThan(0);
    for (const h of holidays) expect(h.kind).toBe('nepali');
  });
});
