/**
 * The pictures of the widgets on the site: what each one shows and at what size.
 * `node scripts/widget-shots.mjs --landing` shoots them (see landing-shots.mjs).
 *
 * Everything here is made up: people, headlines, prices and sites in the data are
 * samples, never somebody's own and never passed off as a news outlet's.
 */
import fs from 'node:fs';

const HOLIDAYS = JSON.parse(fs.readFileSync(new URL('../../public/holidays.json', import.meta.url), 'utf8'));

/** A Friday afternoon in Kathmandu, Kartik 27, 2083. */
export const NOW = Date.parse('2026-11-13T14:02:00+05:45');
export const TIMEZONE = 'Asia/Kathmandu';

/** The widget styles, in the order the dots on the site show them. */
export const STYLES = ['paper', 'glass', 'retro', 'solid'];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (hours) => NOW - hours * HOUR;
const dayKey = (offset) => new Date(NOW + offset * DAY + 5.75 * HOUR).toISOString().slice(0, 10);
const FRESH = 4_102_444_800_000; // a cache this new is never fetched again

const settings = (s) => ({ settings: s });
const storage = (s, set = {}) => ({ settings: set, storage: s });
const hub = (slots) => ({ um_datahub: slots });

// ── Events: the calendar and the list read the same ones ────────────────────
const event = (id, title, day, from, to) => ({
  id, title, startDate: dayKey(day), startTime: from, endDate: dayKey(day), endTime: to,
});
const EVENTS = [
  event(1, 'Design review', 0, '15:00', '15:45'),
  event(8, 'Pick up the camera lens', 0, '17:00', '17:30'),
  event(2, 'Call with Mum', 0, '18:30', '19:00'),
  event(3, 'Morning run at Shivapuri', 1, '06:30', '08:00'),
  event(4, 'Ship the winter release', 3, '11:00', '12:00'),
  event(5, 'Flight to Pokhara', 6, '09:15', '09:50'),
  event(6, 'Quarterly planning', 9, '10:00', '11:30'),
  event(7, 'Dentist', 12, '16:00', '16:45'),
];

const calendar = storage(
  { widget_events: EVENTS, ...hub({ holidays: { data: HOLIDAYS, updatedAt: FRESH } }) },
  { calendarType: 'bs', showHolidays: true },
);

// ── Stocks ─────────────────────────────────────────────────────────────────
/** A day of prices that ends on `last`, drawn the same way every run. */
const day = (from, last, swing) => Array.from({ length: 90 }, (_, i) => {
  const t = i / 89;
  const wave = Math.sin(i / 6.5) * 0.6 + Math.sin(i / 2.3) * 0.25 + Math.sin(i / 17) * 0.8;
  return Math.round((from + (last - from) * t + wave * swing * Math.sin(Math.PI * t)) * 100) / 100;
});
const quote = (sym, open, ltp, prevClose, swing) => {
  const prices = day(open, ltp, swing);
  return { sym, data: { prices, ltp, prevClose, open, high: Math.max(...prices), low: Math.min(...prices), volume: 182000 } };
};
const QUOTES = {
  NEPSE: quote('NEPSE', 2649.9, 2642.87, 2655.22, 9),
  SBL: quote('SBL', 437.2, 436, 436.48, 1.6),
  UNL: quote('UNL', 48010, 48500, 47910.7, 160),
  NABIL: quote('NABIL', 512, 518.4, 511.2, 3),
  NTC: quote('NTC', 892, 887.1, 893.5, 4),
  CHCL: quote('CHCL', 461, 468, 459.8, 3),
};
const stocks = (...symbols) => storage(
  hub({ stocks: { data: symbols.map((s) => QUOTES[s]), symbolsKey: JSON.stringify(symbols), updatedAt: NOW - 3 * 60_000 } }),
  { symbols, holdings: {} },
);

// ── Weather ────────────────────────────────────────────────────────────────
const weather = (style) => storage({
  weather_cache_v1: {
    weather: { temperature: 22, feelsLike: 22, code: 1, description: 'mostly clear', isDay: true, precipitation: 0, windGust: 9, city: 'Kathmandu' },
    forecast: { description: 'mostly clear', code: 1, hours: 4, type: 'persist' },
    aqi: { value: 68, pm25: 21 },
    locationKey: '27.72,85.32', unit: 'metric', ts: FRESH,
  },
}, { location: { lat: 27.7172, lon: 85.324, name: 'Kathmandu, Nepal' }, unit: 'metric', style, showAQI: true, showSunTimes: true });

// ── News: sample headlines under made-up feed names ────────────────────────
const feed = (label, titles) => storage(
  hub({
    rss: {
      data: titles.map((title, i) => ({ title, link: `https://example.com/${i}`, isoDate: new Date(ago(2 + i)).toISOString(), source: label })),
      feedsKey: 'https://example.com/feed',
      updatedAt: NOW - 3 * 60_000,
    },
  }),
  { sourceMode: 'custom', customFeeds: [{ label, url: 'https://example.com/feed', active: true }], viewMode: 'spotlight' },
);

// ── The rest ───────────────────────────────────────────────────────────────
const NOTE = [
  'Pokhara weekend',
  'Early bus is booked, seats 12 and 13.',
  'Pack the rain jacket and the camera.',
  '',
  'Sunrise at Sarangkot',
  'Boat across Phewa lake',
  'Momo place by the dam',
].join('\n');

const spend = (id, amount, category, note, hours) => ({ id, amount, currency: 'NPR', category, note, createdAt: ago(hours) });

const task = (id, title, due, completed = false) => ({
  id: `local_${id}`, title, completed, due, notes: null, listId: 'local', createdAt: ago(id), updatedAt: ago(id),
});

const sub = (id, name, amount, cycle, offset, presetId) => ({
  id: `s${id}`, name, amount, currency: 'USD', cycle, startDate: dayKey(offset), ...(presetId ? { presetId } : {}),
});

const watched = (id, title, value, prevValue, status, hours) => ({
  id: `w${id}`, url: `https://example.com/${id}`, title, selector: '', regex: '', interval: 30, enabled: true,
  createdAt: ago(240), signature: 'x', value, prevValue, newChange: status === 'changed',
  lastCheckedAt: ago(0.2), lastChangedAt: ago(hours), status, error: null,
});

const saved = (id, kind, text, title, host, hours) => ({
  id: `p${id}`, kind, text, title, host, sourceUrl: host ? `https://${host}` : '', favicon: '', folderIds: [],
  kindLocked: false, createdAt: ago(hours), updatedAt: ago(hours), deletedAt: null,
});

const countdown = (title, offset, time) => storage({
  countdown_events: [{ id: 'c1', title, targetDate: dayKey(offset), targetTime: time, repeat: 'none', mode: 'countdown' }],
});

export const TOP_SITES = ['youtube.com', 'github.com', 'figma.com', 'wikipedia.org', 'news.ycombinator.com']
  .map((host) => ({ url: `https://${host}/`, title: host }));

export const TRACK = {
  tabId: 1, host: 'youtube.com', title: 'Rain on tin roofs', artist: 'Hill Station Sessions', playbackState: 'playing',
};

/**
 * One entry per card on the site. `grid` is the widget's size on the canvas,
 * which picks its face, and `size` the card in CSS px for the picture. `slides`
 * follows STYLES: one state per dot.
 */
const all = (seed) => [seed, seed, seed, seed];
const turns = (a, b) => [a, b, a, b];

export const CARDS = {
  expenses: {
    type: 'expense', grid: [8, 10], size: [279, 240],
    slides: all(storage({
      expense_migrated_w0: '1',
      expense_data_w0: [
        spend('e1', 2150, 'groceries', 'Weekly shop', 2),
        spend('e2', 480, 'food', 'Momo with the team', 20),
        spend('e3', 1500, 'transport', 'Bus to Pokhara', 70),
        spend('e4', 899, 'entertainment', 'Cinema', 120),
        spend('e5', 3400, 'shopping', 'Trekking shoes', 200),
      ],
    }, { currency: 'NPR', timeRange: 'month', monthBudget: '25000' })),
  },
  calendar: {
    type: 'calendar', grid: [12, 15], size: [430, 400],
    slides: turns(calendar, { ...calendar, click: /^Next (month|week)$/ }),
  },
  progress: {
    type: 'progress', grid: [8, 8], size: [280, 234.5],
    slides: turns(settings({ period: 'month', calendar: 'ad' }), settings({ period: 'day', calendar: 'ad' })),
  },
  topsites: { type: 'quickAccess', grid: [10, 4], size: [604.5, 170.5], slides: all({}) },
  countdown: {
    type: 'countdown', grid: [7, 8], size: [279, 234.5],
    slides: turns(countdown('Trek to Annapurna Base Camp', 145, '07:00'), countdown('Demo for the team', 0, '14:30')),
  },
  events: { type: 'events', grid: [14, 10], size: [420, 253], slides: all(storage({ widget_events: EVENTS })) },
  stocks: { type: 'stock', grid: [7, 8], size: [476, 328], slides: turns(stocks('NEPSE'), stocks('NEPSE', 'SBL', 'UNL', 'NABIL', 'NTC', 'CHCL')) },
  weather: {
    type: 'weather', grid: [8, 8], size: [279, 234.5],
    slides: [weather('minimal'), weather('expressive'), weather('expressive'), weather('minimal')],
  },
  notes: {
    type: 'notes', grid: [8, 10], size: [429, 298.5],
    slides: all(settings({ notes: [{ id: 'n1', text: NOTE, updatedAt: ago(3) }], idx: 0 })),
  },
  clock: {
    type: 'clock', grid: [8, 8], size: [279, 234.5],
    slides: all(settings({ format: '24h', timezones: ['Europe/London', 'America/New_York'] })),
  },
  date: {
    type: 'dateToday', grid: [8, 8], size: [279, 234.5],
    slides: turns(settings({ language: 'en' }), settings({ language: 'ne' })),
  },
  focustimer: {
    type: 'pomodoro', grid: [8, 10], size: [279, 298.5],
    slides: all(storage({
      pomodoro_timer_state_w0: { phase: 'timer', preset: '25 min', duration: 1500, remaining: 1112, running: false, sessionType: 'focus' },
    })),
  },
  nowplaying: { type: 'media', grid: [8, 10], size: [232, 232], slides: all({}) },
  specialdays: {
    type: 'occasions', grid: [8, 10], size: [401.5, 290.5],
    slides: all(storage({
      birthdays_manual: [
        { id: 'm1', name: 'Aarav Sharma', type: 'birthday', month: 11, day: 15 },
        { id: 'm2', name: 'Maya and Daniel', type: 'anniversary', month: 11, day: 21 },
        { id: 'm3', name: 'Priya Thapa', type: 'birthday', month: 12, day: 4 },
        { id: 'm4', name: 'Grandma', type: 'birthday', month: 1, day: 3 },
      ],
    })),
  },
  dailyread: {
    type: 'dailys', grid: [10, 8], size: [352, 233],
    slides: ['quote', 'joke', 'fact', 'quote'].map((mode) => storage(
      hub({ joke: { data: { date: dayKey(0), joke: 'I told my new tab to stay focused. It opened a clock and said nothing.' }, updatedAt: FRESH } }),
      { mode, autoSlide: false },
    )),
  },
  news: {
    type: 'rss', grid: [8, 10], size: [423, 414],
    slides: turns(
      feed('मेरो फिड', [
        'हिउँदको पहिलो हिमपातसँगै पदयात्रा मार्गहरू सेताम्मे', 'बिहानको पहिलो घण्टा किन सबैभन्दा काम लाग्छ',
        'घरमै रोप्न सकिने पाँच तरकारी', 'लामो यात्राअघि झोलामा के राख्ने', 'पढ्ने बानी बसाल्ने सजिलो तरिका',
      ]),
      feed('Trail Notes', [
        'The quiet case for doing one thing before you open anything else', 'A slower morning, one page at a time',
        'What a paper notebook still does better', 'Packing light for a week in the hills', 'How to end the workday on purpose',
      ]),
    ),
  },
  tasks: {
    type: 'tasks', grid: [8, 10], size: [279, 298.5],
    slides: all(storage({
      local_tasks: [
        task(1, 'Send the October invoice', dayKey(0)),
        task(2, 'Review the billing fix', dayKey(0)),
        task(3, 'Book the Pokhara hotel', dayKey(1)),
        task(4, 'Renew the domain', dayKey(4)),
        task(5, 'Water the plants', dayKey(0), true),
      ],
    })),
  },
  subscriptions: {
    type: 'subscriptions', grid: [8, 15], size: [279, 298.5],
    slides: all(storage({
      'subscriptions:items': [
        sub(1, 'Netflix', 15.49, 'monthly', 0, 'netflix'),
        sub(2, 'Spotify', 16.99, 'monthly', 5),
        sub(3, 'iCloud+', 2.99, 'monthly', -1),
        sub(4, 'Notion', 96, 'yearly', -312),
        sub(5, 'Gym', 30, 'monthly', 11),
      ],
    })),
  },
  watcher: {
    type: 'watcher', grid: [8, 10], size: [279, 298.5],
    slides: all(storage({
      'watcher:items': [
        watched(1, 'Mechanical keyboard', '$189', '$199', 'changed', 2),
        watched(2, 'Flight to Pokhara', '$31', '$38', 'changed', 9),
        watched(3, 'Release notes', 'v2.4', '', 'ok', 90),
      ],
    })),
  },
  pocket: {
    type: 'pocket', grid: [8, 10], size: [279, 298.5],
    slides: all(storage({
      'pocket:items': [
        saved(1, 'link', 'https://example.com/container-units', 'A guide to container query units', 'example.com', 1),
        saved(2, 'sentence', 'The best interface is the one that gets out of the way.', '', '', 5),
        saved(3, 'link', 'https://example.org/slow-mornings', 'Slow mornings, sharp afternoons', 'example.org', 26),
        saved(4, 'link', 'https://example.net/trail-food', 'Trail food that survives a week', 'example.net', 50),
      ],
    })),
  },
};

/** The wide picture at the top of the list: the whole page, in the default style. */
export const CANVAS = {
  size: [1600, 886],
  scale: 1.5,
  // [card, column, row, width, height] on the 48 column grid. Every card has
  // a smallest and a largest size, and outside them the grid moves or trims it.
  layout: [
    ['clock', 0, 0, 8, 8], ['calendar', 8, 0, 10, 8], ['date', 18, 0, 8, 8], ['stocks', 26, 0, 7, 8], ['progress', 33, 0, 8, 8], ['countdown', 41, 0, 7, 8],
    ['news', 0, 8, 8, 10], ['nowplaying', 8, 8, 8, 10], ['specialdays', 16, 8, 8, 10], ['dailyread', 24, 8, 10, 10], ['events', 34, 8, 14, 10],
    ['notes', 0, 18, 8, 10], ['expenses', 8, 18, 8, 10], ['focustimer', 16, 18, 8, 10], ['weather', 24, 18, 8, 10], ['tasks', 32, 18, 8, 10], ['subscriptions', 40, 18, 8, 10],
    ['topsites', 19, 28, 10, 4],
  ],
};
