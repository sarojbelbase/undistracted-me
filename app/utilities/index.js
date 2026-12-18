import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { NUMBER_MAPPING, MONTH_NAMES } from "../constants";
import { adToBs } from './nepaliDate';
import { humanizeTime } from './humanizeTime';

dayjs.extend(utc);
dayjs.extend(timezone);

// Legacy name kept for existing call sites (widgets, tests, FocusMode).
// The converter itself is pure and lives in ./nepaliDate so the service worker
// and the holidays scraper can use it without dayjs.
const convertEnglishToNepali = (yy, mm, dd) => adToBs(yy, mm, dd) ?? 'Invalid date!';

// Pre-built lookup for numbers 0–32 (covers all day/month/year-digit values used in the
// date widget). Falls back to the char-by-char path for larger numbers (years).
const _numToNepaliCache = {};
const convertThisNumberToNepali = (theNumber) => {
    if (_numToNepaliCache[theNumber] !== undefined) return _numToNepaliCache[theNumber];
    const result = String(theNumber).split('').map(digit => NUMBER_MAPPING[digit]).join('');
    if (theNumber >= 0 && theNumber <= 32) _numToNepaliCache[theNumber] = result;
    return result;
};

// Nepal is a fixed UTC+5:45 with no DST (since 1986), so a plain offset gives
// the same wall-clock fields as `.tz('Asia/Kathmandu')` without the tz plugin's
// per-call Intl formatting (the single slowest call on new-tab mount).
const NEPAL_OFFSET_MIN = 5 * 60 + 45;
const getTimeZoneAwareDayJsInstance = () => dayjs().utcOffset(NEPAL_OFFSET_MIN);

export const ENGLISH_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const GREGORIAN_MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

/** Returns { dow, month, day, year } for today in the Gregorian calendar. */
export const getGregorianDateParts = () => {
    const now = getTimeZoneAwareDayJsInstance();
    return { dow: ENGLISH_DAYS[now.day()], month: GREGORIAN_MONTHS[now.month()], day: now.date(), year: now.year() };
};

/** Returns { dow, month, day, year } for today in the Bikram Sambat calendar. */
export const getBikramSambatDateParts = () => {
    const now = getTimeZoneAwareDayJsInstance();
    const [year, month, day] = now.format('YYYY M D').split(' ').map(Number);
    const result = convertEnglishToNepali(year, month, day);
    if (result === 'Invalid date!') return { dow: ENGLISH_DAYS[now.day()], month: '-', day: 0, year: 0 };
    const [ny, nm, nd] = result.split(' ').map(Number);
    return { dow: ENGLISH_DAYS[now.day()], month: MONTH_NAMES[nm - 1], day: nd, year: ny };
};

export {
    convertEnglishToNepali,
    convertThisNumberToNepali,
    getTimeZoneAwareDayJsInstance,
    humanizeAge,
    makeUid,
};

// Re-export local-time date helpers (dependency-free, safe for the SW bundle).
export { todayStr, toLocalDateStr } from './date';

// Re-export unified humanizer
export { humanizeTime } from './humanizeTime';

/**
 * Format a timestamp (ms) as a human-readable age string.
 * e.g. "just now", "3m ago", "2h ago", "1d ago"
 * Returns null when ts is falsy.
 * Delegates to humanizeTime: single source of truth.
 */
function humanizeAge(ts) {
    if (!ts) return null;
    const { compact } = humanizeTime(new Date(ts), { now: Date.now() });
    return compact;
}

/**
 * Generates a short unique ID with an optional prefix.
 * e.g. makeUid('cd') → "cd_1712345678901_3f2a"
 */
function makeUid(prefix = '') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const suffix = `${Date.now()}_${buf[0].toString(36)}`;
    return prefix ? `${prefix}_${suffix}` : suffix;
}

/**
 * Leading subdomain labels that don't identify the underlying service. When
 * they precede a real domain + TLD (e.g. `app.rigohr.com`), they are skipped so
 * the shorthand shows the actual site name ("Rigohr", not "App"). Deliberately
 * excludes meaningful labels like `mail` (mail.google.com → "Mail") and `docs`
 * (docs.google.com → "Docs").
 */
const GENERIC_SUBDOMAINS = new Set([
    'www', 'app', 'web', 'm', 'mobile', 'my', 'go', 'login', 'auth', 'api',
    'dev', 'staging', 'beta', 'secure', 'portal',
]);

/**
 * Extract a human-readable shorthand from a URL.
 *   https://www.github.com/saroj  →  "Github"
 *   https://app.rigohr.com/       →  "Rigohr"
 *   https://mail.google.com/      →  "Mail"
 *   not-a-url                     →  "N" (first-letter fallback)
 */
export function shorthandFromUrl(url) {
    try {
        const labels = new URL(url).hostname.toLowerCase().split('.');
        // Only skip a leading label when a real domain + TLD remain (≥ 3
        // labels): for `app.com`, `app` IS the domain, so keep it.
        let idx = 0;
        while (labels.length - idx > 2 && GENERIC_SUBDOMAINS.has(labels[idx])) {
            idx++;
        }
        const part = labels[idx] || labels[0];
        return part.charAt(0).toUpperCase() + part.slice(1);
    } catch {
        return (url || '?').charAt(0).toUpperCase();
    }
}

/**
 * Maps a raw error to a user-facing message.
 * Handles known OAuth, network and API error patterns.
 */

/** Shared check: are we running inside a Chrome/Firefox extension? */
// Re-exported from a dependency-free leaf so the service worker can import it
// without pulling dayjs + the calendar table into the MV3 bundle.
export { isExtension } from './isExtension';

/**
 * Fetch the browser's top sites, cross-browser (Chrome + Firefox).
 *
 * Firefox exposes `browser.topSites.get()` (Promise) and, under the `chrome`
 * namespace, also supports callbacks. Chrome's `chrome.topSites.get()` is
 * callback-based before Chrome 96 and Promise-based after. This helper accepts
 * either shape and resolves to an array (never rejects).
 */
export const getTopSites = async () => {
    const api = globalThis.chrome?.topSites || globalThis.browser?.topSites;
    if (!api) return [];
    try {
        // Promise style: Firefox (browser.topSites / chrome.topSites) and Chrome 96+.
        const sites = await api.get();
        return Array.isArray(sites) ? sites : [];
    } catch {
        // Callback-only APIs (Chrome 88–95) reject a bare get() call: retry with a callback.
        return new Promise((resolve) => {
            try {
                api.get((sites) => resolve(Array.isArray(sites) ? sites : []));
            } catch {
                resolve([]);
            }
        });
    }
};

export function friendlyError(err) {
    const msg = err?.message || '';
    if (!msg) return 'Something went wrong. Please try again.';
    if (/failed to fetch|network|networkerror/i.test(msg)) return 'Network error: check your connection.';
    if (/popup_closed|user_cancelled|cancelled|Sign-in cancelled/i.test(msg)) return 'Sign-in was cancelled.';
    if (/popup.*blocked|blocked.*popup/i.test(msg)) return 'Pop-up was blocked: allow pop-ups for this site and try again.';
    if (/invalid_grant/i.test(msg)) return 'Your session expired. Please sign in again.';
    if (/authorization page could not be loaded/i.test(msg)) return "The sign-in page couldn't load. Make sure your extension's redirect URI is registered with the provider, then try again.";
    if (/not_authenticated|not authenticated/i.test(msg)) return 'Please sign in to Google first.';
    if (/interrupted|no authorization code/i.test(msg)) return 'Sign-in was interrupted. Please try again.';
    return msg;
}
