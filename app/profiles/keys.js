/**
 * What belongs to a profile and what belongs to this browser.
 *
 * A profile is a whole workspace: every key NOT listed here is parked and
 * brought back when you switch. Listing the browser's own keys (and not the
 * profile's) is deliberate: a key added later moves with its profile, so two
 * accounts can never end up sharing it by accident.
 *
 * Pure: no DOM, no storage.
 */

/** Every profile on this browser, with its account (chrome.storage.local). */
export const REGISTRY_KEY = 'um_profiles';
/** The same list without account details, for the first paint (localStorage). */
export const VIEW_KEY = 'um_profiles_view';
/** A new value here means another profile is in use now (localStorage). */
export const EPOCH_KEY = 'um_ws_epoch';
/** Set while a switch is under way (localStorage). */
export const JOURNAL_KEY = 'um_ws_journal';
/** The profile just switched to, until a page has run its routines (localStorage). */
export const ARRIVED_KEY = 'um_ws_arrived';
/** A switch the service worker asked a page to make: `{ id, at }`. */
export const REQUEST_KEY = 'um_profile_request';
/** The parked workspace of a profile that is not in use. */
export const parkedKey = (id) => `um_ws:${id}`;

const DEVICE_KEYS = new Set([
  REGISTRY_KEY,
  VIEW_KEY,
  EPOCH_KEY,
  JOURNAL_KEY,
  REQUEST_KEY,
  ARRIVED_KEY,

  // Blocking is a promise you made on this browser: a switch must not lift it.
  'blocked_sites',

  // This install
  'um_tour_outcome',
  'um_usage_snapshot',
  'um_welcome_tab',
  'um_browser_start_time',
  'review_prompt',
  'support_last_shown',
  'chrome_media_sessions',
  'events_fired',
  'fm_center_on_dark',

  // Unread mail counts, kept by profile id (mail/counts.js)
  'um_mail_unread',

  // Where the computer is
  'location_state',

  // Caches of public data, the same for everyone
  'um_icon_colors',
  'um_datahub',
  'weather_cache_v1',
  'weather_quip',
  'fm_photos_cache',
  'um_photo_looks',
  'dailys_joke_cache',
]);

const DEVICE_PREFIXES = [
  'um_ws:',
  'um_install_',
  'um_ph_',
  'um_daily_',
  'um_mcp',
  'um_flow', // flows and the recorder: their passwords are locked to this browser
  'auto_theme_coords',
  'lookaway_',
  'rain_audio_',
  'rss_cache_',
  'dailys_today_',
  'holidays_',
];

/** True when `key` stays put on a switch. */
export const isDeviceKey = (key) =>
  DEVICE_KEYS.has(key) || DEVICE_PREFIXES.some((prefix) => key.startsWith(prefix));

/** True when `key` is parked with its profile. */
export const isWorkspaceKey = (key) => typeof key === 'string' && !isDeviceKey(key);

/**
 * Settings that hold for the whole browser although they are stored with the
 * rest: carried into the profile you switch to.
 */
export const CARRIED_SETTINGS = Object.freeze([
  'strictBlocking',
  'quickTourSeenVersion',
  'whatsNewSeenVersion',
]);
