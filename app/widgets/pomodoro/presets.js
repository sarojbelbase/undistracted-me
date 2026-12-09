/**
 * Pomodoro presets: dependency-free, so the Notch content script can share the
 * exact list Note Mode and the widget use. `constants.js` re-exports these.
 *
 * `secs: null` means "Custom": the surface asks for minutes instead of starting.
 *
 * @since 5.4.0
 */

export const PRESETS = [
  { label: '25 min', secs: 25 * 60 },
  { label: '30 min', secs: 30 * 60 },
  { label: '1 hr', secs: 60 * 60 },
  { label: 'Custom', secs: null },
];

/** Presets that start straight away (no custom input). Used by Note Mode and the Notch. */
export const QUICK_PRESETS = PRESETS.filter((p) => p.secs != null);

export const BREAK_OPTIONS = [
  { label: '5 min', mins: 5 },
  { label: '10 min', mins: 10 },
  { label: '15 min', mins: 15 },
];

/**
 * Where a session started and where it finished. The Pomodoro expanded view
 * groups stats by these keys. `legacy` covers history saved before tracking.
 */
export const SOURCE = Object.freeze({
  CANVAS: 'canvas',
  FOCUS: 'focus',
  NOTE: 'note',
  WEBSITE: 'website',
  LEGACY: 'legacy',
});

export const SOURCE_META = {
  canvas: { label: 'Canvas', hint: 'The Pomodoro widget on your dashboard' },
  focus: { label: 'Focus mode', hint: 'Finished while Focus mode was open' },
  note: { label: 'Note mode', hint: 'Started or finished while writing' },
  website: { label: 'Websites', hint: 'Started or finished from the notch on a site' },
  legacy: { label: 'Earlier', hint: 'Saved before sources were tracked' },
};

export const SOURCE_ORDER = ['canvas', 'focus', 'note', 'website', 'legacy'];
