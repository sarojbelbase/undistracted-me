/**
 * Clock widget utilities
 */
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { getGreeting } from '../../data/greetings';
export { GREETINGS, getGreeting } from '../../data/greetings';

// The zone table is large and only extra clocks need it: loaded on first use.
let zoneMap = null;
let zoneRequest = null;
export const zonesLoaded = () => zoneMap !== null;
export const loadZones = () => {
  zoneRequest ??= import('../../data/timezones').then(
    (m) => { zoneMap = m.TZ_MAP; },
    () => { zoneMap = {}; }, // chunk missing: show the zone ids
  );
  return zoneRequest;
};

// dayjs plugins are already extended by utilities/index.js which is always
// imported first. We only extend here as a safety net in case this file is
// imported in isolation (e.g. unit tests that don't load the full app).
if (!dayjs.tz) {
  dayjs.extend(utc);
  dayjs.extend(timezone);
}



/**
 * Returns { time, period, greeting } using browser local time (no hardcoded TZ).
 * @param {'24h'|'12h'} format
/**
 * Core time formatter shared by getTimeParts and getTimeInZone.
 * @param {import('dayjs').Dayjs} dayjsInstance
 * @param {'24h'|'12h'} format
 * @returns {{ time: string, period: string|null }}
 */
const formatTime = (dayjsInstance, format) => {
  const h24 = dayjsInstance.hour();
  const minutes = String(dayjsInstance.minute()).padStart(2, '0');

  if (format === '24h') {
    return { time: String(h24).padStart(2, '0') + ':' + minutes, period: null };
  }

  const period = h24 < 12 ? 'AM' : 'PM';
  const h12 = String(h24 % 12 || 12).padStart(2, '0');
  return { time: h12 + ':' + minutes, period };
};

/**
 * Returns { time, period, greeting } using browser local time (no hardcoded TZ).
 * @param {'24h'|'12h'} format
 */
export const getTimeParts = (format) => {
  const now = dayjs();
  const { time, period } = formatTime(now, format);
  const greeting = getGreeting(now.hour());
  return { time, period, greeting, weekday: now.format('dddd') };
};

/**
 * Returns { time, period, label } for an extra TZ clock.
 * @param {string} tz : IANA timezone string
 * @param {'24h'|'12h'} format
 */
export const getTimeInZone = (tz, format) => {
  let now;
  try {
    now = dayjs().tz(tz);
  } catch {
    // Unknown/legacy IANA zone: degrade gracefully instead of throwing and
    // aborting the shared clock tick loop (see sharedClock.js).
    now = dayjs();
  }
  const { time, period } = formatTime(now, format);
  // Call loadZones() first: until then the label is the zone id.
  return { time, period, label: zoneMap?.[tz]?.name ?? tz };
};

/**
 * Returns the live UTC offset for an IANA timezone, e.g. "UTC-07:00" for
 * America/Los_Angeles during DST (PDT) and "UTC-08:00" otherwise (PST).
 *
 * dayjs' timezone plugin applies the zone's current DST rules, so this is the
 * DST-correct offset at "now": unlike the static `offset` in TZ_MAP which only
 * records standard time.
 *
 * Short-TTL cached: the picker renders ~240 rows per keystroke, so a per-call
 * dayjs().tz() lookup makes typing janky. A 60s TTL removes that cost while
 * still reflecting a DST transition within a minute of it happening.
 */
const OFFSET_CACHE_MS = 60_000;
const _offsetCache = new Map(); // tz -> { value, expires }
export const getUtcOffset = (tz) => {
  const now = Date.now();
  const cached = _offsetCache.get(tz);
  if (cached && cached.expires > now) return cached.value;
  let value;
  try {
    value = 'UTC' + dayjs().tz(tz).format('Z');
  } catch {
    const meta = zoneMap?.[tz];
    value = 'UTC' + (meta ? meta.offset : '+00:00');
  }
  _offsetCache.set(tz, { value, expires: now + OFFSET_CACHE_MS });
  return value;
};

/** Minutes a zone is ahead of this computer right now (negative: behind). */
export const minutesAhead = (tz) => {
  try {
    return dayjs().tz(tz).utcOffset() - dayjs().utcOffset();
  } catch {
    return 0; // unknown zone, shown as local time like everywhere else
  }
};
