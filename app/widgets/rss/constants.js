/** RSS widget timing. The names of the two layouts are in copy.js. */

/** Auto-advance interval for Marquee mode (ms). */
export const AUTO_ADVANCE_MS = 20_000;

/** Nobody goes through more than this in one card. */
export const MAX_STORIES = 100;

/** News older than this is loaded again when a page opens (ms). The worker keeps the same age. */
export const FRESH_FOR_MS = 30 * 60_000;

/** A feed that has not answered by then counts as failed (ms). */
export const FEED_TIMEOUT_MS = 12_000;
