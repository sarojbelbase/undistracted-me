/**
 * What syncs, and where it is stored on this device.
 *
 * `readLocal` turns a snapshot of storage into pieces, `toStorage` turns merged
 * pieces back into the storage keys that differ. Both are pure. A snapshot is
 * `{ ls: { key: string }, cl: { key: any }, profile: { name, color, icon } }`:
 * localStorage, extension storage and the profile's own look.
 *
 * Stays on this device: blocked sites, watched pages, flows, tokens, caches,
 * timers and which note is open.
 *
 * To sync something new, add it to one of the tables below.
 */
import { APP_SETTINGS_DEFAULTS, WIDGET_SETTINGS_DEFAULTS } from '../constants/defaults';
import { HOME_NAME } from '../profiles/registry';
import { ORDER, isLive, orderedIds, sameValue } from './merge';

const SETTINGS = 'undistracted_settings';
const INSTANCES = 'widget_instances';
const LAYOUT = 'widget_grid_layouts';
const EXPENSES = 'expense_data_';

/** Settings about this browser. The last four are left from the old sync. */
const LOCAL_SETTINGS = new Set([
  'quickTourSeenVersion', 'whatsNewSeenVersion', 'strictBlocking',
  'searchHistory', // goes with a permission only this browser has
  'syncEnabled', 'syncNotes', 'syncPocket', 'quiet',
]);
/** Settings that are a group: each part syncs on its own. */
const GROUPS = ['focusPanels', 'notificationTypes', 'notchBehavior', 'notchOptions', 'modePrefs'];
/** Widget settings that say what is open, not how it is set up. */
const LOCAL_WIDGET_SETTINGS = new Set(['notes', 'idx', 'text']);

/** Single values, kept as the text they are stored as. */
const PLAIN = new Set([
  'fm_bg_source', 'fm_custom_bg_url', 'fm_orb_palette_id', 'fm_selected_photo_id',
  'fm_world_clocks', 'fm_search_engine', 'hidden_top_sites',
]);
const isPlain = (key) => PLAIN.has(key) || key.startsWith('countdown_pinned_');

const fromGoogle = (event) => !!event?.calendarId || event?.source === 'gcal' || !!event?.gcalEventId;

/** Lists of things with an id. `skip` marks entries that come from elsewhere. */
const LISTS = [
  { at: 'ev', key: 'widget_events', skip: fromGoogle },
  { at: 'bm', key: 'um_bookmarks', id: 'url', newestFirst: true },
  { at: 'cd', key: 'countdown_events' },
  { at: 'bd', key: 'birthdays_manual' },
  { at: 'tk', key: 'local_tasks', newestFirst: true },
  { at: 'rt', key: 'um_routines' },
  { at: 'pi', key: 'pocket:items', cl: true, newestFirst: true },
  { at: 'pf', key: 'pocket:folders', cl: true },
  { at: 'sb', key: 'subscriptions:items', cl: true },
];
/** The `prefs` of a store's own record. */
const PREFS = [
  { at: 'pm', key: 'pocket:meta' },
  { at: 'sm', key: 'subscriptions:meta' },
];

/** Every extension storage key read or written here. */
export const CL_KEYS = [...LISTS.filter((l) => l.cl), ...PREFS].map((entry) => entry.key);

/** Is a change to this localStorage key worth a sync? */
export const isSyncedKey = (key) =>
  key === SETTINGS || key === INSTANCES || key === LAYOUT || isPlain(key) ||
  key.startsWith(EXPENSES) || LISTS.some((list) => !list.cl && list.key === key);

/** Which file a piece goes in, so a new task does not send every note again. */
const SHARD_OF = {
  s: 'setup', w: 'setup', ws: 'setup', l: 'setup', k: 'setup', p: 'setup',
  n: 'notes', pi: 'pocket', pf: 'pocket', pm: 'pocket',
};
export const SHARDS = ['setup', 'data', 'notes', 'pocket'];
export const shardOf = (path) => SHARD_OF[path.slice(0, path.indexOf('/'))] ?? 'data';

/** Pieces that are your content, not how the page looks. */
export const isContent = (path) => shardOf(path) !== 'setup' || path.startsWith('k/countdown_pinned_');

// ─── Reading ──────────────────────────────────────────────────────────────────

const enc = encodeURIComponent;
const dec = decodeURIComponent;
export const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

const parse = (raw) => {
  try {
    return raw == null ? undefined : JSON.parse(raw);
  } catch {
    return undefined; // unreadable is not the same as empty
  }
};

const idOf = (item, field = 'id') => {
  const id = item?.[field];
  return id == null || id === '' ? null : enc(String(id));
};

const isNote = (note) => isObject(note) && typeof note.text === 'string' && note.id;

const expenseLists = (keys) =>
  keys.filter((key) => key.startsWith(EXPENSES)).map((key) => ({
    at: `x/${enc(key.slice(EXPENSES.length))}`, key, newestFirst: true,
  }));

/**
 * Where a piece from the old sync goes now, or null when it does not sync.
 * `setting` and `widget` give `[path, value]` pairs: they were one piece then.
 */
export function legacyPath(at, item, id) {
  const spec = LISTS.find((list) => list.at === at);
  if (id == null || (item && spec?.skip?.(item))) return null;
  return `${at}/${enc(String(id))}`;
}
legacyPath.setting = (field, value) => {
  if (LOCAL_SETTINGS.has(field) || value === undefined) return [];
  if (!GROUPS.includes(field)) return [[`s/${field}`, value]];
  return Object.entries(isObject(value) ? value : {}).map(([part, v]) => [`s/${field}/${enc(part)}`, v]);
};
legacyPath.widget = (id, own) =>
  Object.entries(isObject(own) ? own : {})
    .filter(([field, value]) => !LOCAL_WIDGET_SETTINGS.has(field) && value !== undefined)
    .map(([field, value]) => [`ws/${enc(id)}/${enc(field)}`, value]);

/** Position only: the grid adds the rest on every load. */
const cleanLayout = (items) =>
  items
    .filter((item) => item?.i)
    .map(({ i, x, y, w, h }) => ({ i, x, y, w, h }))
    .sort((a, b) => (a.i < b.i ? -1 : 1));

const typeOf = (id) => id.replace(/_\d+_[a-z0-9]+$/, '');

function isDefault(path, value) {
  const [at, first, second] = path.split('/');
  if (at === 's') {
    const known = APP_SETTINGS_DEFAULTS[first];
    // Notification types have no entry there: each one is on until turned off.
    if (first === 'notificationTypes') return value === true;
    return sameValue(second === undefined ? known : known?.[second], value);
  }
  if (at === 'ws') return sameValue(WIDGET_SETTINGS_DEFAULTS[typeOf(dec(first))]?.[dec(second)], value);
  if (at === 'p') return { name: HOME_NAME, color: 'Rose', icon: 'lotus' }[first] === value;
  // A blank note is only a place to type.
  if (at === 'n' && second !== ORDER) return !value.text.trim();
  return false;
}

/** @returns the `local` that `recordEdits` in merge.js takes */
export function readLocal({ ls, cl, profile }) {
  const values = {};
  const covered = [];
  const lists = [];

  const addList = ({ at, id: field, skip, newestFirst }, items) => {
    if (!Array.isArray(items)) return; // missing or broken: never a removal
    covered.push(`${at}/`);
    const ids = [];
    for (const item of items) {
      const id = idOf(item, field);
      if (!id || skip?.(item) || `${at}/${id}` in values) continue;
      values[`${at}/${id}`] = item;
      ids.push(id);
    }
    lists.push({ at, ids, newestFirst });
  };

  const settings = parse(ls[SETTINGS])?.state;
  if (isObject(settings)) {
    for (const [field, value] of Object.entries(settings)) {
      if (LOCAL_SETTINGS.has(field)) continue;
      if (GROUPS.includes(field) && isObject(value)) {
        for (const [part, v] of Object.entries(value)) values[`s/${field}/${enc(part)}`] = v;
      } else values[`s/${field}`] = value;
    }
    covered.push('s/notchOptions/', 'k/');
  }

  const widgets = parse(ls[INSTANCES])?.state;
  addList({ at: 'w' }, widgets?.instances);
  if (isObject(widgets?.widgetSettings)) {
    for (const [id, own] of Object.entries(widgets.widgetSettings)) {
      if (!isObject(own)) continue;
      const at = enc(id);
      covered.push(`ws/${at}/`);
      for (const [field, value] of Object.entries(own)) {
        if (!LOCAL_WIDGET_SETTINGS.has(field) && value !== undefined) values[`ws/${at}/${enc(field)}`] = value;
      }
      if (Array.isArray(own.notes) && own.notes.some(isNote)) {
        addList({ at: `n/${at}` }, own.notes.filter(isNote));
      }
    }
  }

  const layout = parse(ls[LAYOUT]);
  if (isObject(layout)) {
    for (const [size, items] of Object.entries(layout)) {
      if (Array.isArray(items) && items.length) values[`l/${enc(size)}`] = cleanLayout(items);
    }
  }

  for (const key of Object.keys(ls)) if (isPlain(key)) values[`k/${enc(key)}`] = ls[key];
  for (const list of LISTS) addList(list, list.cl ? cl[list.key] : parse(ls[list.key]));
  for (const list of expenseLists(Object.keys(ls))) addList(list, parse(ls[list.key]));
  for (const { at, key } of PREFS) {
    for (const [field, value] of Object.entries(cl[key]?.prefs ?? {})) values[`${at}/${enc(field)}`] = value;
  }
  for (const [field, value] of Object.entries(profile ?? {})) values[`p/${field}`] = value;

  return { values, covered, lists, isDefault };
}

// ─── Writing ──────────────────────────────────────────────────────────────────

/** A blank note this fresh is about to be written in: leave it. */
const FRESH_NOTE_MS = 60 * 60 * 1000;

/**
 * The storage keys that must change so this device shows `regs`.
 * @returns {{ ls: Object, cl: Object, profile: Object | null }} only what differs;
 *   a null in `ls` removes the key
 */
export function toStorage(regs, snapshot, now = Date.now()) {
  const out = { ls: {}, cl: {}, profile: null };

  // Every path once, grouped by where it goes.
  const groups = new Map();
  for (const [path, reg] of Object.entries(regs)) {
    const [at, ...rest] = path.split('/');
    if (!groups.has(at)) groups.set(at, []);
    groups.get(at).push({ rest: rest.map(dec), live: isLive(path, reg), value: reg[1] });
  }
  const each = (at, fn) => (groups.get(at) ?? []).forEach(fn);

  const setText = (key, value) => {
    if ((snapshot.ls[key] ?? null) !== value) out.ls[key] = value;
  };
  const setJson = (key, value) => {
    const before = parse(snapshot.ls[key]);
    if (before === undefined || !sameValue(before, value)) out.ls[key] = JSON.stringify(value);
  };

  const list = ({ at, key, id: field, skip, newestFirst }, stored) => {
    const ids = orderedIds(regs, at, { newestFirst });
    // Never synced and nothing stored: do not create the key.
    if (!ids.length && !Array.isArray(stored) && !regs[`${at}/${ORDER}`]) return undefined;
    // What does not sync stays: Google's own events, and anything without an id.
    const kept = (Array.isArray(stored) ? stored : []).filter((item) => !idOf(item, field) || skip?.(item));
    return { key, items: [...ids.map((id) => regs[`${at}/${id}`][1]), ...kept] };
  };

  if (groups.has('s')) {
    const before = parse(snapshot.ls[SETTINGS]) ?? {};
    const state = { ...before.state };
    each('s', ({ rest: [field, part], live, value }) => {
      if (LOCAL_SETTINGS.has(field)) return;
      if (part === undefined) {
        if (live) state[field] = value;
        return;
      }
      state[field] = { ...(isObject(state[field]) ? state[field] : APP_SETTINGS_DEFAULTS[field]) };
      if (live) state[field][part] = value;
      else delete state[field][part];
    });
    setJson(SETTINGS, { ...before, state });
  }

  if (groups.has('w') || groups.has('ws') || groups.has('n')) {
    const before = parse(snapshot.ls[INSTANCES]) ?? {};
    const state = { ...before.state, widgetSettings: { ...before.state?.widgetSettings } };
    const instances = list({ at: 'w' }, state.instances);
    if (instances) state.instances = instances.items;
    const touched = new Set();
    const own = (id) => {
      if (!touched.has(id)) state.widgetSettings[id] = { ...state.widgetSettings[id] };
      touched.add(id);
      return state.widgetSettings[id];
    };
    each('ws', ({ rest: [id, field], live, value }) => {
      if (live) own(id)[field] = value;
      else if (state.widgetSettings[id]) delete own(id)[field];
    });
    for (const id of new Set((groups.get('n') ?? []).map(({ rest }) => rest[0]))) {
      const merged = list({ at: `n/${enc(id)}` }, []).items.filter(isNote);
      const stored = state.widgetSettings[id]?.notes;
      const blank = (Array.isArray(stored) ? stored : []).filter(
        (note) => isNote(note) && !note.text.trim() &&
          !regs[`n/${enc(id)}/${enc(note.id)}`] && now - (note.updatedAt ?? 0) < FRESH_NOTE_MS,
      );
      const notes = [...merged, ...blank];
      if (notes.length || Array.isArray(stored)) own(id).notes = notes;
    }
    setJson(INSTANCES, { ...before, state });
    // The copy that older code and the first load read.
    for (const id of touched) setJson(`widgetSettings_${id}`, state.widgetSettings[id]);
  }

  if (groups.has('l')) {
    const before = parse(snapshot.ls[LAYOUT]) ?? {};
    const layout = { ...before };
    each('l', ({ rest: [size], live, value }) => {
      if (!live || sameValue(cleanLayout(layout[size] ?? []), value)) return;
      const extras = new Map((layout[size] ?? []).map((item) => [item.i, item]));
      layout[size] = value.map((item) => ({ ...extras.get(item.i), ...item }));
    });
    setJson(LAYOUT, layout);
  }

  each('k', ({ rest: [key], live, value }) => {
    if (isPlain(key)) setText(key, live ? value : null);
  });

  const expenseKeys = new Set((groups.get('x') ?? []).map(({ rest }) => EXPENSES + rest[0]));
  for (const spec of [...LISTS, ...expenseLists([...expenseKeys])]) {
    const stored = spec.cl ? snapshot.cl[spec.key] : parse(snapshot.ls[spec.key]);
    const next = list(spec, stored);
    if (!next) continue;
    if (!spec.cl) setJson(spec.key, next.items);
    else if (!sameValue(stored, next.items)) out.cl[spec.key] = next.items;
  }

  for (const { at, key } of PREFS) {
    if (!groups.has(at)) continue;
    const prefs = { ...snapshot.cl[key]?.prefs };
    each(at, ({ rest: [field], live, value }) => { if (live) prefs[field] = value; });
    if (!sameValue(prefs, snapshot.cl[key]?.prefs)) out.cl[key] = { ...snapshot.cl[key], prefs };
  }

  if (snapshot.profile && groups.has('p')) {
    const profile = { ...snapshot.profile };
    each('p', ({ rest: [field], live, value }) => { if (live && field in profile) profile[field] = value; });
    if (!sameValue(profile, snapshot.profile)) out.profile = profile;
  }
  return out;
}

/** Is there anything in it? */
export const hasChanges = ({ ls, cl, profile }) =>
  !!profile || Object.keys(ls).length > 0 || Object.keys(cl).length > 0;

// ─── The first sync ───────────────────────────────────────────────────────────

/** Widgets that hold content, which must not vanish with a layout. */
function contentWidgets(values) {
  const out = new Set();
  for (const path of Object.keys(values)) {
    const [at, id, last] = path.split('/');
    if (last && last !== ORDER && (at === 'x' || (at === 'n' && values[path].text.trim()))) out.add(`w/${id}`);
  }
  return out;
}

/**
 * This device joins an account that already has a setup: that setup is taken
 * over, and your own content (tasks, notes, events) is added to it.
 * @returns {{ keep: Object, snapshot: Object }} what to merge in, and the storage
 *   to apply the merged setup onto
 */
export function joinAccount(snapshot, stampFor) {
  const { values } = readLocal(snapshot);
  const holders = contentWidgets(values);
  const keep = {};
  for (const [path, value] of Object.entries(values)) {
    if (!isContent(path) && !holders.has(path)) continue;
    if (isDefault(path, value)) continue;
    const stamp = stampFor(value, path);
    keep[path] = path.startsWith('n/') ? [stamp, value, {}] : [stamp, value];
  }

  const settings = parse(snapshot.ls[SETTINGS]);
  const widgets = parse(snapshot.ls[INSTANCES]);
  const ls = { ...snapshot.ls };
  if (settings?.state) {
    // Back to the defaults: a value nobody changed is not in the account's copy.
    const state = Object.fromEntries(Object.entries(settings.state).map(([field, value]) =>
      [field, !LOCAL_SETTINGS.has(field) && field in APP_SETTINGS_DEFAULTS ? APP_SETTINGS_DEFAULTS[field] : value]));
    delete state.notificationTypes;
    ls[SETTINGS] = JSON.stringify({ ...settings, state });
  }
  if (isObject(widgets?.state?.widgetSettings)) {
    const own = Object.fromEntries(Object.entries(widgets.state.widgetSettings).map(([id, all]) => [
      id, Object.fromEntries(Object.entries(all ?? {}).filter(([field]) => LOCAL_WIDGET_SETTINGS.has(field))),
    ]));
    ls[INSTANCES] = JSON.stringify({ ...widgets, state: { ...widgets.state, widgetSettings: own } });
  }
  return { keep, snapshot: { ...snapshot, ls } };
}
