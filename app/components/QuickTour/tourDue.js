/**
 * tourDue.js: the tiny "is a tour due?" logic, split out of tourModel.js so
 * App can decide whether to mount QuickTour without loading the tour chunk
 * (and the widget registry it pulls in). Import nothing heavy here.
 */

/** The major version that introduced the what's-new variant. */
export const TOUR_MAJOR = 5;

export function majorOf(version) {
  const n = Number.parseInt(String(version ?? '').split('.')[0], 10);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Which tour (if any) to show for the stored `quickTourSeenVersion`.
 * @param {string|null|undefined} seenVersion
 * @param {{ whatsNew?: boolean }} [opts]  set whatsNew:false to keep upgraders out
 * @returns {'full'|'whatsnew'|null}
 */
export function tourVariantFor(seenVersion, { whatsNew = true } = {}) {
  if (seenVersion === null || seenVersion === undefined) return 'full';
  if (whatsNew && majorOf(seenVersion) < TOUR_MAJOR) return 'whatsnew';
  return null;
}
