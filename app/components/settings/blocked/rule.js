/**
 * What the site dialog and the list have in common: reading an address, the four
 * ways to block a site and how long each of them lasts.
 *
 * A rule is what the dialog holds:
 *   { kind: 'timed' | 'until' | 'daily' | 'forever', minutes, limit, date, time }
 * An entry is what siteBlocker.js stores.
 */
import { toLocalDateStr } from '../../../utilities/date';
import { blockSite, extractDomain, isDailyLimitEntry, setDailyLimit } from '../../../utilities/siteBlocker';

const MINUTE = 60_000;

/**
 * The sites in what someone typed or pasted: one address, a link or several with
 * spaces or commas between them. "youtube" means youtube.com.
 * @returns {{ sites: string[], wrong: string | null }} `wrong` is the first word
 *   that is no site or may not be blocked
 */
export function readSites(typed) {
  const sites = [];
  for (const word of typed.split(/[\s,]+/).filter(Boolean)) {
    const domain = extractDomain(word);
    let host = null;
    try {
      host = domain && new URL(`https://${domain.includes('.') ? domain : `${domain}.com`}`).hostname;
    } catch { /* not an address */ }
    if (!host || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(host)) return { sites, wrong: word };
    if (!sites.includes(host)) sites.push(host);
  }
  return { sites, wrong: null };
}

const dayAndTime = (ms) => {
  const d = new Date(ms);
  return { date: toLocalDateStr(d), time: d.toTimeString().slice(0, 5) };
};

/** The end of the working day, or nine in the morning when that is close or past. */
function nextStop(now) {
  const at = new Date(now);
  if (at.getHours() < 16) at.setHours(17, 0, 0, 0);
  else {
    at.setDate(at.getDate() + 1);
    at.setHours(9, 0, 0, 0);
  }
  return dayAndTime(at.getTime());
}

export const newRule = (now) => ({ kind: 'timed', minutes: 60, limit: 30, ...nextStop(now) });

/** How long this entry still blocks, whatever the daily limit under it says. */
export const isRunning = (entry, now) => entry.infinite === true || entry.blockedUntil > now;

/** The rule an entry follows now, to edit it. */
export function ruleOf(entry, now) {
  const rule = { ...newRule(now), limit: entry.dailyLimitMinutes ?? 30 };
  if (entry.infinite) return { ...rule, kind: 'forever' };
  if (isRunning(entry, now)) return { ...rule, kind: 'until', ...dayAndTime(entry.blockedUntil) };
  return { ...rule, kind: 'daily' };
}

/** When a rule made now stops by itself. Null when it does not. NaN without a full date. */
export function endOf(rule, now) {
  if (rule.kind === 'timed') return now + rule.minutes * MINUTE;
  if (rule.kind === 'until') return new Date(`${rule.date}T${rule.time}`).getTime();
  return null;
}

/**
 * Put a rule on a site.
 * @returns {Promise<boolean>} false when the locked list kept a stricter one
 */
export async function applyRule(domain, rule, now = Date.now()) {
  if (rule.kind === 'daily') {
    const after = await setDailyLimit(domain, rule.limit);
    return after.find((s) => s.domain === domain)?.dailyLimitMinutes === rule.limit;
  }
  const minutes = rule.kind === 'forever' ? -1 : (endOf(rule, now) - now) / MINUTE;
  const after = (await blockSite(domain, minutes)).find((s) => s.domain === domain);
  if (minutes === -1) return after?.infinite === true;
  return !!after && !after.infinite && Math.abs(after.blockedUntil - (now + minutes * MINUTE)) < 5_000;
}

/** Bring a removed entry back. */
export async function restore(entry, now = Date.now()) {
  if (isDailyLimitEntry(entry)) await setDailyLimit(entry.domain, entry.dailyLimitMinutes);
  if (entry.infinite) await blockSite(entry.domain, -1);
  else if (isRunning(entry, now)) await blockSite(entry.domain, (entry.blockedUntil - now) / MINUTE);
}

/** "45m", "2h 14m", "3d 4h". */
export function fmtDuration(ms) {
  const mins = Math.max(0, Math.round(ms / MINUTE));
  const parts = mins >= 1440
    ? [[Math.floor(mins / 1440), 'd'], [Math.floor((mins % 1440) / 60), 'h']]
    : [[Math.floor(mins / 60), 'h'], [mins % 60, 'm']];
  return parts.filter(([n]) => n > 0).map(([n, unit]) => `${n}${unit}`).join(' ') || '0m';
}

/** A time of day, the way this device writes it. With the day when it is a day or more away. */
export function fmtWhen(ts, now = Date.now()) {
  const far = ts - now >= 1440 * MINUTE;
  return new Date(ts).toLocaleString(undefined, {
    ...(far && { weekday: 'short', month: 'short', day: 'numeric' }), hour: 'numeric', minute: '2-digit',
  });
}
