// Writes the data the phone shares with the extension, read from the extension's own files.
//   bun mobile/tools/export-shared.mjs          writes mobile/core/model/src/main/resources/shared/
//   bun mobile/tools/export-shared.mjs --check  fails when a written file differs
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const root = join(import.meta.dir, '../..');
const app = join(root, 'app');
const out = join(root, 'mobile/core/model/src/main/resources/shared');

// Some lists are not exported. Add the export while loading, so the extension stays as it is.
const HIDDEN = {
  'sync/map.js': ['LOCAL_SETTINGS', 'GROUPS', 'LOCAL_WIDGET_SETTINGS', 'PLAIN', 'LISTS', 'PREFS', 'SHARD_OF'],
  'theme/retro.js': ['BY_TYPE'],
  'data/greetings.js': ['GREETING_POOLS'],
  'widgets/occasions/utils.js': ['AVATAR_PALETTE'],
  'widgets/subscriptions/utils.js': ['PALETTE'],
};
Bun.plugin({
  name: 'hidden-exports',
  setup(build) {
    build.onLoad({ filter: /app[\\/](sync[\\/]map|theme[\\/]retro|data[\\/]greetings|widgets[\\/]occasions[\\/]utils|widgets[\\/]subscriptions[\\/]utils)\.js$/ }, ({ path }) => {
      const names = HIDDEN[relative(app, path).replaceAll('\\', '/')];
      return { contents: `${readFileSync(path, 'utf8')}\nexport { ${names.join(', ')} };\n`, loader: 'js' };
    });
  },
});

const load = (file) => import(join(app, file));
const defaults = await load('constants/defaults.js');
const nepali = await load('constants/nepali-calendar.js');
const { buildNotification } = await load('constants/notifications.js');
const { QUOTES } = await load('data/quotes.js');
const { FACTS } = await load('data/facts.js');
const { GREETING_POOLS } = await load('data/greetings.js');
const { CURRENCIES, CURRENCY_LIMIT } = await load('data/currencies.js');
const { TIMEZONES, TZ_REGIONS } = await load('data/timezones.js');
const { MESSAGES } = await load('data/lookawayMessages.js');
const { ACCENT_COLORS } = await load('constants/accents.js');
const { PALETTES } = await load('theme/palettes.js');
const retro = await load('theme/retro.js');
const { lookVars } = await load('theme/paint.js');
const feeds = await load('widgets/rss/feeds.js');
const { PRESETS } = await load('widgets/subscriptions/presets.js');
const occasionUtils = await load('widgets/occasions/utils.js');
const subscriptionUtils = await load('widgets/subscriptions/utils.js');
const map = await load('sync/map.js');
const registry = await load('profiles/registry.js');

// ─── Tokens ──────────────────────────────────────────────────────────────────

const hex2 = (n) => Math.round(n).toString(16).padStart(2, '0');
const argb = (r, g, b, a = 1) => `#${hex2(a * 255)}${hex2(r)}${hex2(g)}${hex2(b)}`;

/** A plain color as #aarrggbb, anything else as it is. */
function color(raw) {
  const value = String(raw).trim();
  if (value === 'transparent') return '#00000000';
  let m = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (m) {
    const h = (m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]).toLowerCase();
    return `#${h.slice(6) || 'ff'}${h.slice(0, 6)}`;
  }
  m = value.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)$/);
  if (m) return argb(+m[1], +m[2], +m[3], m[4] === undefined ? 1 : m[4] / (m[5] ? 100 : 1));
  // A color with some of it seen through, as the Solid dividers are written.
  m = value.match(/^color-mix\(in srgb, (#[0-9a-f]{6}) (\d+)%, transparent\)$/i);
  if (m) return argb(...[1, 3, 5].map((i) => parseInt(m[1].slice(i, i + 2), 16)), m[2] / 100);
  return value;
}

// An accent changes nothing in Solid and a palette nothing elsewhere: one set stands for
// all of them, with * in that place. The run stops if that is ever no longer true.
const tokens = {};
for (const style of ['paper', 'glass', 'retro', 'solid']) {
  for (const mode of ['light', 'dark']) {
    for (const { name: accent } of ACCENT_COLORS) {
      for (const { id: palette } of PALETTES) {
        const vars = lookVars({ cardStyle: style, accent, palette }, mode === 'dark');
        const set = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, color(v)]));
        const key = style === 'solid' ? `${style}/${mode}/*/${palette}` : `${style}/${mode}/${accent}/*`;
        if (tokens[key] && ordered(tokens[key]) !== ordered(set)) throw new Error(`two token sets for ${key}`);
        tokens[key] = set;
      }
    }
  }
}

// ─── Notice words ────────────────────────────────────────────────────────────

const words = (type, data) => {
  const { title, message, priority } = buildNotification(type, data);
  return { title, message, priority };
};
const MINS = 7919; // a number no sentence holds by chance
const events = (diffMs, endTime) => words('events', { title: '{title}', diffMs, endTime });
const soon = events(MINS * 60_000);
const notices = {
  'events.soon': { ...soon, message: soon.message.replace(String(MINS), '{mins}') },
  'events.now': events(0),
  'events.until': { ...events(0, '{endTime}'), message: events(0, '{endTime}').message.replace(events(0).message, '{timing}') },
  'occasion.birthday': words('occasion', { name: '{name}', occType: 'birthday' }),
  'occasion.anniversary': words('occasion', { name: '{name}', occType: 'anniversary' }),
  'occasion.special': words('occasion', { name: '{name}', occType: 'special' }),
  'occasion.noName': words('occasion', {}),
  'countdown.titled': words('countdown', { title: '{title}' }),
  'countdown.untitled': words('countdown', {}),
  'countdown.body': words('countdown', { title: '{title}', body: '{body}' }),
  'pomodoro.preset': words('pomodoro', { preset: '{preset}' }),
  'pomodoro.plain': words('pomodoro', {}),
  lookaway: words('lookaway', {}),
  'watcher.titled': words('watcher', { title: '{title}', message: '{message}' }),
  'watcher.plain': words('watcher', {}),
  'subscriptions.amount': words('subscriptions', { name: '{name}', amount: '{amount}' }),
  'subscriptions.plain': words('subscriptions', { name: '{name}' }),
  'subscriptions.noName': words('subscriptions', {}),
};

// ─── Files ───────────────────────────────────────────────────────────────────

/** Keys in rising order, so a second run gives the same bytes. */
function ordered(value, indent) {
  const sort = (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v;
  return JSON.stringify(value, sort, indent);
}

const list = (set) => [...set];

const files = {
  'defaults': {
    app: defaults.APP_SETTINGS_DEFAULTS,
    widgets: defaults.WIDGET_SETTINGS_DEFAULTS,
    notificationTypes: defaults.DEFAULT_NOTIFICATION_TYPES,
  },
  'nepali': {
    monthNames: nepali.MONTH_NAMES,
    digits: Object.values(nepali.NUMBER_MAPPING),
    years: nepali.NEPALI_YEARS_AND_DAYS_IN_MONTHS,
  },
  'quotes': QUOTES,
  'facts': FACTS,
  'greetings': GREETING_POOLS.map(({ from, greetings }) => ({
    from,
    greetings: greetings.map(([prefix, label]) => ({ prefix, label })),
  })),
  'currencies': { limit: CURRENCY_LIMIT, items: CURRENCIES },
  'timezones': { regions: TZ_REGIONS, items: TIMEZONES },
  'lookaway': MESSAGES,
  'accents': ACCENT_COLORS,
  'palettes': PALETTES,
  'retro': {
    colors: retro.RETRO_COLORS,
    tiles: retro.RETRO_TILES,
    black: retro.RETRO_BLACK,
    white: retro.RETRO_WHITE,
    byType: retro.BY_TYPE,
  },
  'tokens': tokens,
  'feeds': { items: feeds.PRESET_FEEDS, categories: feeds.PRESET_CATEGORIES },
  'subscriptions': PRESETS,
  // Colors the phone draws where the extension has none of its own: avatars and subscriptions.
  'widgetColors': { avatars: occasionUtils.AVATAR_PALETTE.map((p) => p.fg), subscriptionFallback: subscriptionUtils.PALETTE },
  'categories': defaults.DEFAULT_CATEGORIES,
  'notices': notices,
  'sync': {
    localSettings: list(map.LOCAL_SETTINGS),
    groups: map.GROUPS,
    localWidgetSettings: list(map.LOCAL_WIDGET_SETTINGS),
    plain: list(map.PLAIN),
    // `skip` is a function: only whether there is one can be written.
    lists: map.LISTS.map(({ skip, ...rest }) => ({ ...rest, skipsGoogle: !!skip })),
    prefs: map.PREFS,
    shardOf: map.SHARD_OF,
    shards: map.SHARDS,
  },
  'profiles': {
    homeId: registry.HOME_ID,
    homeName: registry.HOME_NAME,
    maxName: registry.MAX_NAME,
    maxProfiles: registry.MAX_PROFILES,
    colors: registry.PROFILE_COLORS,
    icons: registry.PROFILE_ICONS,
  },
  'holidays': JSON.parse(readFileSync(join(root, 'public/holidays.json'), 'utf8')),
};

const texts = Object.fromEntries(Object.entries(files).map(([name, data]) => [`${name}.json`, `${ordered(data, 1)}\n`]));

mkdirSync(out, { recursive: true });
const old = readdirSync(out);
if (process.argv.includes('--check')) {
  const read = (name) => (old.includes(name) ? readFileSync(join(out, name), 'utf8') : null);
  const wrong = [...new Set([...Object.keys(texts), ...old])].filter((name) => read(name) !== (texts[name] ?? null));
  for (const name of wrong) console.error(`differs: ${relative(root, join(out, name))}`);
  if (wrong.length) {
    console.error('run: bun mobile/tools/export-shared.mjs');
    process.exit(1);
  }
  console.log(`shared data is up to date (${Object.keys(texts).length} files)`);
} else {
  for (const name of old) if (!(name in texts)) rmSync(join(out, name));
  for (const [name, text] of Object.entries(texts)) writeFileSync(join(out, name), text);
  console.log(`wrote ${Object.keys(texts).length} files to ${relative(root, out)}`);
}
