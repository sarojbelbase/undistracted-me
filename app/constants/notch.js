/**
 * The notch values every new tab needs: settings defaults, the saved-module
 * check and the break timing. The full model (content/notchModel.js) re-exports
 * them, so it only loads with the notch itself and its settings tab.
 * Pure: the service worker imports this through constants/defaults.
 */

/** Every module id, in registry order (a test keeps it in step with the registry). */
export const MODULE_IDS = [
  'pomodoro', 'events', 'tasks', 'alerts', 'media', 'budget', 'date', 'weather', 'topSites', 'bookmarks', 'actions', 'countdown', 'rain',
];

/** Default order. Self-hiding modules are on; bookmarks and countdown are opt-in. */
// `rain` is available (Settings > Notch) but not on by default: the default row is already full.
export const DEFAULT_MODULES = [
  'actions', 'pomodoro', 'events', 'tasks', 'alerts', 'media', 'budget', 'topSites', 'date', 'weather',
];

export const DEFAULT_BEHAVIOR = { trigger: 'hover', alerts: 'peek', density: 'cozy' };

/** An event without an end counts as running for this long. */
export const EVENT_MS = 15 * 60 * 1000;

export const BREAK_SECS = 60;
/** A due flag older than this is a leftover (browser was closed or asleep): drop it. */
export const BREAK_STALE_MS = 20 * 60 * 1000;

/** How long the break takes to come in through the fog, before its minute starts. */
export const BREAK_FOG_MS = 7000;

/** The framed break page posts this once it has drawn. */
export const BREAK_READY = 'um-break-ready';

/**
 * Seconds of the break still to go. `shownAt` is when its minute starts, which
 * is still ahead while the fog is coming in.
 */
export const breakLeft = (shownAt, now) =>
  Math.min(BREAK_SECS, Math.max(0, BREAK_SECS - Math.floor((now - shownAt) / 1000)));
