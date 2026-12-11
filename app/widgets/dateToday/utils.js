/**
 * Date Today widget utilities
 */
import { getTimeZoneAwareDayJsInstance, convertEnglishToNepali } from '../../utilities';
import { LANGUAGES, MONTH_NAMES as NEPALI_MONTH_NAMES } from '../../constants';

export const EN_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Returns { weekday, month, day } for the current date in the given language.
 * @param {'en'|'ne'} language
 */
export const getDateParts = (language) => {
  const now = getTimeZoneAwareDayJsInstance();
  const weekdayIndex = now.day();

  if (language === LANGUAGES.ne) {
    const [y, m, d] = now.format('YYYY M D').split(' ').map(Number);
    const nepaliResult = convertEnglishToNepali(y, m, d);
    const [nepaliYear, nepaliMonthStr, nepaliDayStr] = nepaliResult.split(' ');
    return {
      weekday: EN_WEEKDAYS[weekdayIndex],
      month: NEPALI_MONTH_NAMES[parseInt(nepaliMonthStr) - 1],
      day: String(parseInt(nepaliDayStr)).padStart(2, '0'),
      year: nepaliYear,
    };
  }

  return {
    weekday: EN_WEEKDAYS[weekdayIndex],
    month: EN_MONTHS[now.month()],
    day: String(now.date()).padStart(2, '0'),
    year: String(now.year()),
  };
};

/** Day of the year (1-366) and ISO-8601 week number for `date`. */
export const getYearPosition = (date = new Date()) => {
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfYear = Math.round((today - start) / 86400000);
  // ISO week: the week containing the year's first Thursday is week 1.
  const t = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const week = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  return { dayOfYear, week };
};
