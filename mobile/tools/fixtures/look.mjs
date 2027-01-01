// The look: stored settings, retro inks, the sun and the pen.
import { box, line, makeRandom, strike, tick } from '../../../app/pen/pen.js';
import { cleanLook, styleOf } from '../../../app/theme/look.js';
import { inksOn, RETRO_COLORS, RETRO_TILES, retroFill, retroInk } from '../../../app/theme/retro.js';
import { computeAutoMode, getSunTimes } from '../../../app/utilities/sunTime.js';

const at = (iso) => Date.parse(iso);
const KTM = [27.7172, 85.324];

const states = [
  null,
  {},
  { accent: 'Cocoa' },
  ...['paper', 'glass', 'retro', 'solid', 'comic', 'adapt', '', 'Paper', 'toString', null, 7].map((cardStyle) => ({ cardStyle })),
  ...['nord', 'gruvbox', 'none', '', null].map((palette) => ({ palette })),
  { modePrefs: { light: { cardStyle: 'comic' }, dark: { cardStyle: 'adapt' } } },
  { modePrefs: { light: { cardStyle: 'glass', extra: 1 } } },
  { modePrefs: { light: {}, dark: null } },
  { modePrefs: { light: { cardStyle: '' }, other: true } },
  { modePrefs: null },
  { canvasBg: { type: 'theme', palette: 'dracula', url: null }, cardStyle: 'paper' },
  { canvasBg: { type: 'theme' } },
  { canvasBg: { type: 'theme', palette: 'gone', orbId: 'accent' }, palette: 'nord' },
  { canvasBg: { type: 'solid', palette: 'dracula' } },
  { canvasBg: null },
  { mode: 'dark', cardStyle: 'comic', accent: 'Rose', palette: 'carbon', unknownField: [1, 2] },
];

const places = [
  KTM, [0, 0], [51.5074, -0.1278], [40.7128, -74.006], [-33.8688, 151.2093], [35.6762, 139.6503],
  [64.1466, -21.9426], [78.22, 15.63], [-77.85, 166.67], [21.3069, -157.8583], [-54.8019, -68.303], [1.3521, 103.8198],
];
const moments = [
  '2027-01-01T00:00:00+05:45', '2027-01-01T12:00:00+05:45', '2027-03-21T06:00:00Z', '2027-06-21T23:59:59Z',
  '2027-09-23T18:30:00Z', '2027-12-31T12:00:00Z', '2028-02-29T03:00:00Z', '2027-03-28T00:30:00Z',
];

const sun = [
  // One date and place each: the JS keeps the last answer for the same pair.
  ...places.map(([lat, lon], i) => ({ args: [lat, lon, at(moments[i % moments.length])] })),
  ...moments.map((m, i) => ({ args: [KTM[0] + i / 10 + 0.1, KTM[1], at(m)] })),
  ...['Europe/London', 'America/New_York', 'Australia/Sydney', 'Pacific/Honolulu', 'Asia/Tokyo', 'UTC'].flatMap((zone, i) => [
    { args: [places[i][0] + 1, places[i][1], at('2027-04-10T01:00:00Z')], zone },
    { args: [places[i][0] + 2, places[i][1], at('2027-10-31T22:00:00Z')], zone },
  ]),
];

const auto = (ms, lat, lon) => {
  localStorage.setItem('location_state', JSON.stringify({ state: { source: 'browser', lat, lon } }));
  return computeAutoMode(new Date(ms));
};
const autoCases = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((h) => ({
  args: [at(`2027-05-${String(h + 1).padStart(2, '0')}T${String(h).padStart(2, '0')}:15:00+05:45`), ...KTM],
}));

const seeds = ['card', 'w-1', 'expense', 'notes', 'a', 'खर्च', '😀x', '0', 'clock-2', 'A much longer seed for one widget'];
const boxes = [[96, 96], [128, 128], [320, 143], [48, 48], [180, 56], [110, 220], [187, 187], [320, 300], [560, 480], [25, 25]];

const linePoints = [[0.5, 3], [40, 5], [90, 2], [150, 4]];

export default {
  cleanLook: { fn: cleanLook, cases: states.map((s) => ({ args: [s] })) },
  styleOf: { fn: styleOf, cases: ['comic', 'paper', 'x', null].map((s) => ({ args: [s] })) },
  getSunTimes: { fn: (lat, lon, ms) => getSunTimes(lat, lon, new Date(ms)), cases: sun },
  computeAutoMode: { fn: auto, cases: autoCases },
  retroInk: { fn: retroInk, cases: [...RETRO_TILES.map((c) => c.hex), '#000000', '#808080', '#757575'].map((h) => ({ args: [h] })) },
  inksOn: { fn: inksOn, cases: [...RETRO_TILES.map((c) => c.hex), '#808080'].map((h) => ({ args: [h] })) },
  retroFill: {
    fn: (type, chosen, name) => retroFill(type, chosen ?? undefined, name ?? undefined),
    cases: [
      ['clock'], ['notes', 'black'], ['notes', 'nope'], ['nothing'], ['bookmark'], ['bookmark', null, 'https://example.com'],
      ['bookmark', null, 'https://example.org/खर्च/😀'], ['clock', null, ''], ['clock', null, 'x'.repeat(60)],
      ...RETRO_COLORS.map((c) => ['search', c.id]),
    ].map((args) => ({ args })),
  },
  random: {
    fn: (seed) => {
      const r = makeRandom(seed);
      return [r(), r(), r(), r.range(2, 5), r.near()];
    },
    cases: seeds.map((s) => ({ args: [s] })),
  },
  penBox: {
    fn: (w, h, seed) => box(w, h, seed, { width: 2.5, inset: 0.3 }),
    cases: seeds.map((s, i) => ({ args: [...boxes[i], s] })),
  },
  penBoxPlain: { fn: (w, h, seed) => box(w, h, seed), cases: seeds.map((s, i) => ({ args: [...boxes[9 - i], s] })) },
  penLine: { fn: (seed) => line(linePoints, makeRandom(seed)), cases: seeds.map((s) => ({ args: [s] })) },
  penTick: { fn: (size, seed) => tick(size, seed), cases: seeds.map((s, i) => ({ args: [14 + i * 3, s] })) },
  penStrike: { fn: (w, y, seed) => strike(w, y, seed), cases: seeds.map((s, i) => ({ args: [40 + i * 31, 4, s] })) },
};
