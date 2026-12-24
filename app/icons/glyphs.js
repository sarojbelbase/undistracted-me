/**
 * glyphs.js: plain-data copy of the icons the Notch draws.
 *
 * The Notch content script is a dependency-free vanilla bundle, so it cannot import
 * the JSX registry in `app/icons/index.jsx`. This file holds the same paths as bare
 * data, keyed by the registry component name. `tests/unit/icons/glyphs.test.js` fails
 * if a path here stops matching the registry, so the notch and the extension can
 * never drift into two icon sets.
 *
 * LINES are the notch's own set: one line each, 2 wide on a 24 grid with round ends
 * (1.33px at 16px). `solid` in the notch fills the same shape for "on".
 * GLYPHS.RainNoise is the focus-mode rain icon (`app/assets/svg/RainNoiseIcon.jsx`),
 * which the Notch settings draw.
 *
 * To add one: write app/icons/components/<Name>.js, run scripts/split-icons.mjs and
 * paste its path here.
 *
 * @since 5.4.0
 */

/** @type {Record<string, string>} */
export const LINES = {
  BookmarkLine: 'M6 6a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v15l-6-4.3L6 21z',
  BinocularsLine: 'M10.5 16.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM21.5 16.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM10.5 16.5h3M2.9 14.7 4.7 6.4a2.4 2.4 0 0 1 4.8.5V13M21.1 14.7l-1.8-8.3a2.4 2.4 0 0 0-4.8.5V13M9.5 9h5',
  SlashCircleLine: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM5.7 5.7l12.6 12.6',
  PinLine: 'M8.5 3h7M9.5 3v6L6 13.5h12L14.5 9V3M12 13.5V21',
  EyeSlashLine: 'M4 4l16 16M9.6 5.8A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.4 3.1M6.3 7.4A16.6 16.6 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9.6 9.6 0 0 0 4.9-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2',
  GearLine: 'M12 2.4C13.4 2.4 13.6 4.6 14.8 5.2C16.1 5.7 17.8 4.3 18.8 5.2C19.7 6.2 18.3 7.9 18.8 9.2C19.4 10.4 21.6 10.7 21.6 12C21.6 13.4 19.4 13.6 18.8 14.8C18.3 16.1 19.7 17.8 18.8 18.8C17.8 19.7 16.1 18.3 14.8 18.8C13.6 19.4 13.4 21.6 12 21.6C10.7 21.6 10.4 19.4 9.2 18.8C7.9 18.3 6.2 19.7 5.2 18.8C4.3 17.8 5.7 16.1 5.2 14.8C4.6 13.6 2.4 13.4 2.4 12C2.4 10.7 4.6 10.4 5.2 9.2C5.7 7.9 4.3 6.2 5.2 5.2C6.2 4.3 7.9 5.7 9.2 5.2C10.4 4.6 10.7 2.4 12 2.4zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  StopwatchLine: 'M19.5 13.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0zM12 13.5v-4M9.5 2.5h5M12 2.5V6M18.7 6.8l1.1-1.1',
  CalendarLine: 'M7 4.5h10A3.5 3.5 0 0 1 20.5 8v9a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V8A3.5 3.5 0 0 1 7 4.5zM3.5 10h17M8 2.5v4M16 2.5v4',
  CheckCircleLine: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM8 12.3l2.8 2.8L16 9.4',
  BellLine: 'M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10zM9.8 20a2.4 2.4 0 0 0 4.4 0',
  ClockLine: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3.3 2',
  HourglassLine: 'M6 3h12M6 21h12M7.5 3v3.5c0 2.6 4.5 4 4.5 5.5s-4.5 2.9-4.5 5.5V21M16.5 3v3.5c0 2.6-4.5 4-4.5 5.5s4.5 2.9 4.5 5.5V21',
  HeadphonesLine: 'M4 17v-4.5a8 8 0 0 1 16 0V17M4 14.5h2.2a1.3 1.3 0 0 1 1.3 1.3v3.4a1.3 1.3 0 0 1-1.3 1.3h-.7A1.5 1.5 0 0 1 4 19zM20 14.5h-2.2a1.3 1.3 0 0 0-1.3 1.3v3.4a1.3 1.3 0 0 0 1.3 1.3h.7A1.5 1.5 0 0 0 20 19z',
  MusicLine: 'M9.5 17.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 15.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9.5 17.5V6L20 4v11.5',
  SunLine: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  MoonLine: 'M20 14.2A8.5 8.5 0 0 1 9.8 4a8.5 8.5 0 1 0 10.2 10.2z',
  CloudLine: 'M7.5 19a5 5 0 0 1-.8-9.9 6.3 6.3 0 0 1 12.1 1.6A4.2 4.2 0 0 1 18 19z',
  CloudSunLine: 'M9.5 20.5a4 4 0 0 1-.6-8 5 5 0 0 1 9.6 1.3 3.4 3.4 0 0 1-.5 6.7zM9 2.5v1M3.4 4.9l.8.7M1.8 10.5h1M14.6 4.9l-.8.7M5.6 11A4 4 0 1 1 12.2 7',
  CloudRainLine: 'M7.5 17a4.5 4.5 0 0 1-.7-8.9 5.8 5.8 0 0 1 11.1 1.5A3.8 3.8 0 0 1 17.5 17zM8 20.5l-.5 1M12.3 20.5l-.5 1M16.5 20.5l-.5 1',
  CloudSnowLine: 'M7.5 17a4.5 4.5 0 0 1-.7-8.9 5.8 5.8 0 0 1 11.1 1.5A3.8 3.8 0 0 1 17.5 17zM8 21h.01M12 21h.01M16 21h.01',
  CloudLightningLine: 'M7.5 15.5a4.5 4.5 0 0 1-.7-8.9 5.8 5.8 0 0 1 11.1 1.5 3.8 3.8 0 0 1 .1 7.4M12.7 12l-2.7 4.5h4L11.3 21',
  PlayLine: 'M7.5 5.5v13L18 12z',
  PauseLine: 'M7 5.5h2v13H7zM15 5.5h2v13h-2z',
  SkipEndLine: 'M6 6.5v11l8.5-5.5zM18.5 6v12',
  SkipStartLine: 'M18 6.5v11L9.5 12zM5.5 6v12',
  XLine: 'M6 6l12 12M18 6 6 18',
  ArrowUpRightLine: 'M7 17 17 7M8.5 7H17v8.5',
  TextLine: 'M4.5 6.5h15M4.5 12h15M4.5 17.5h8',
  FileLine: 'M8 3h5.5L19 8.5V18a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM13.5 3v5.5H19',
  CursorLine: 'M5 4.5l5 15 2.4-6.6 6.6-2.4z',
  ExclamationCircleLine: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7.5v5M12 16.3h.01',
  Link45deg: 'M15 12H9m6-5h1a5 5 0 0 1 0 10h-1M9 7H8a5 5 0 0 0 0 10h1',
};

/** @type {Record<string, Array<{ d: string }>>} */
export const GLYPHS = {
  RainNoise: [
    { d: "M4.362 11.717a3.4 3.4 0 0 0-.864.384 8.512 8.512 0 0 1 17.004 0 3.38 3.38 0 0 0-5.042 1.932l-1.05 3.657a3.378 3.378 0 1 0 6.495 1.862l1.042-3.633a10.5 10.5 0 0 0 .564-3.407C22.512 6.706 17.806 2 12 2S1.488 6.706 1.488 12.512c0 1.19.198 2.337.564 3.406l1.042 3.634A3.378 3.378 0 1 0 9.59 17.69l-1.05-3.657a3.38 3.38 0 0 0-4.177-2.316Z" },
  ],
};
