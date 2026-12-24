/**
 * Pure URL builders for the welcome tab and the uninstall survey. No imports
 * from posthog: safe for the service worker.
 */

const LANDING = 'https://undistracted.me';
const MAX_LEN = 1023; // chrome.runtime.setUninstallURL limit

const TOUR_CODES = ['done', 'skip', 'seen', 'none'];

const num = (n) => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v >= 0 ? String(v) : null;
};

/** Whole days between install date and now (never negative). */
export function daysSince(installDate, now = Date.now()) {
  if (!installDate) return 0;
  return Math.max(0, Math.floor((now - Number(installDate)) / 86400000));
}

/** ISO week label YYYY-Www for an epoch ms (UTC based). */
export function isoWeek(ms) {
  const d = new Date(ms);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dow);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function toQuery(pairs) {
  return pairs
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
}

/**
 * @param {{ iid?: string, version: string, browser: string, days?: number,
 *   opens?: number, widgets?: number, tour?: string, consent?: boolean, dev?: boolean }} p
 * consent=false omits iid/o/w/t. dev=true adds dev=1 so the page sends nothing.
 */
export function buildUninstallUrl({ iid, version, browser, days, opens, widgets, tour, consent = true, dev = false }) {
  const t = TOUR_CODES.includes(tour) ? tour : 'none';
  const pairs = [
    ['iid', consent ? iid : null],
    ['v', version],
    ['b', browser],
    ['d', num(days) ?? '0'],
    ['o', consent ? num(opens) ?? '0' : null],
    ['w', consent ? num(widgets) ?? '0' : null],
    ['t', consent ? t : null],
    ['dev', dev ? '1' : null],
  ];
  const url = `${LANDING}/uninstalled?${toQuery(pairs)}`;
  if (url.length <= MAX_LEN) return url;
  // Pathological input (huge id): drop the id rather than exceed the limit.
  return `${LANDING}/uninstalled?${toQuery(pairs.filter(([k]) => k !== 'iid'))}`.slice(0, MAX_LEN);
}

/**
 * Welcome tab URL. No iid when consent is off (Firefox without consent).
 * `ext` (the extension id) lets the page message the extension back; it is
 * only passed where the page can do so (Chromium, externally_connectable).
 * `dev` (unpacked build) adds dev=1 so the landing page sends no events.
 */
export function buildWelcomeUrl({ iid, version, browser, ext = null, consent = true, dev = false }) {
  return `${LANDING}/welcome?${toQuery([
    ['iid', consent ? iid : null],
    ['v', version],
    ['b', browser],
    ['x', ext],
    ['dev', dev ? '1' : null],
  ])}`;
}
