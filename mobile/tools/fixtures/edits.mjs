// Edits as the phone makes them, judged by the extension's own readLocal and recordEdits
// (app/sync/map.js and merge.js). A case is a history of storage snapshots, the last of
// which is the change, and the operations the phone does for that same change.
import { readLocal, shardOf, isContent, SHARDS } from '../../../app/sync/map.js';
import { recordEdits } from '../../../app/sync/merge.js';
import { APP_SETTINGS_DEFAULTS, WIDGET_SETTINGS_DEFAULTS } from '../../../app/constants/defaults';

const NOW = 1798800000000;
const DAY = 24 * 60 * 60 * 1000;
const ME = 'aaaaaaaaaaaa';
const ID = 'a b/é😀~1';
const enc = encodeURIComponent;

const snap = ({ settings, instances, widgetSettings, ls = {}, cl = {}, profile = null } = {}) => {
  const out = { ...ls };
  if (settings) out.undistracted_settings = JSON.stringify({ state: settings, version: 4 });
  if (instances || widgetSettings) {
    out.widget_instances = JSON.stringify({ state: { instances: instances ?? [], widgetSettings: widgetSettings ?? {} } });
  }
  return { ls: out, cl, profile };
};

/** What the edit changed, each register as its exact text. */
function record(history, now) {
  let regs = {};
  history.slice(0, -1).forEach((s, i) => {
    const at = history.times?.[i] ?? NOW - DAY + i * 1000;
    regs = recordEdits(regs, readLocal(s), { device: ME, now: at }).regs;
  });
  const out = recordEdits(regs, readLocal(history.at(-1)), { device: ME, now });
  return { start: regs, changed: Object.fromEntries(out.changed.map((p) => [p, JSON.stringify(out.regs[p])])) };
}

const put = (path, value) => ({ put: path, value });
const remove = (path) => ({ remove: path });
const arrange = (at, ids, newestFirst = false) => ({ arrange: at, ids: ids.map(enc), newestFirst });

const cases = [];
/** `times[i]` is when snapshot i was recorded, for a clock that has since gone back. */
const edit = (name, history, ops, times) => cases.push([name, history, times ?? null, ops, ME, NOW]);

// ─── Lists ────────────────────────────────────────────────────────────────────

const stored = (key, cl) => (items) => (cl ? snap({ cl: { [key]: items } }) : snap({ ls: { [key]: JSON.stringify(items) } }));

const LISTS = [
  ['ev', stored('widget_events'), 'id', false],
  ['bm', stored('um_bookmarks'), 'url', true],
  ['cd', stored('countdown_events'), 'id', false],
  ['bd', stored('birthdays_manual'), 'id', false],
  ['tk', stored('local_tasks'), 'id', true],
  ['rt', stored('um_routines'), 'id', false],
  ['pi', stored('pocket:items', true), 'id', true],
  ['pf', stored('pocket:folders', true), 'id', false],
  ['sb', stored('subscriptions:items', true), 'id', false],
  ['x/expense_1_ab', stored('expense_data_expense_1_ab'), 'id', true],
  ['x/w%2F1%20x', stored('expense_data_w/1 x'), 'id', true],
];

for (const [at, store, field, newestFirst] of LISTS) {
  const item = (id, extra = {}) => ({ [field]: id, title: 'milk', amount: 12.5, ...extra });
  const path = (id) => `${at}/${enc(id)}`;
  const old = item('one');
  const added = item(ID);
  const both = newestFirst ? [added, old] : [old, added];
  const order = (...items) => arrange(at, items.map((i) => i[field]), newestFirst);

  edit(`${at} first ever`, [store([]), store([added])], [put(path(ID), added), order(added)]);
  edit(`${at} add`, [store([old]), store(both)], [put(path(ID), added), order(...both)]);
  const changed = { ...added, title: 'bread' };
  const after = both.map((i) => (i === added ? changed : i));
  edit(`${at} change one field`, [store([old]), store(both), store(after)], [put(path(ID), changed), order(...after)]);
  edit(`${at} change nothing`, [store([old]), store(both), store(both)], [put(path(ID), added), order(...both)]);
  edit(`${at} remove`, [store([old]), store(both), store([old])], [remove(path(ID)), order(old)]);
  edit(`${at} add again`, [store([old]), store(both), store([old]), store(both)], [put(path(ID), added), order(...both)]);
  // Not where a new one would go: the order is written too.
  const odd = newestFirst ? [old, added] : [added, old];
  edit(`${at} add out of order`, [store([old]), store(odd)], [put(path(ID), added), order(...odd)]);
  edit(`${at} remove again`, [store([old]), store(both), store([old]), store([old])], [remove(path(ID))]);
}

const spend = (id, date) => ({ id, amount: 1250, category: 'food', date });
const x = stored('expense_data_e');
edit('an expense with an older date', [x([spend('a', '2026-12-30'), spend('b', '2026-12-20')]),
  x([spend('a', '2026-12-30'), spend('c', '2026-12-25'), spend('b', '2026-12-20')])],
[put('x/e/c', spend('c', '2026-12-25')), arrange('x/e', ['a', 'c', 'b'], true)]);
edit('an arranged list is arranged again', [x([spend('a', '1')]), x([spend('a', '1'), spend('b', '2')]),
  x([spend('b', '2'), spend('a', '1')])], [arrange('x/e', ['b', 'a'], true)]);

// ─── Settings and widget settings ─────────────────────────────────────────────

const s = (settings) => snap({ settings });
edit('s change', [s({ accent: 'Rose' }), s({ accent: 'Blueberry' })], [put('s/accent', 'Blueberry')]);
edit('s change nothing', [s({ accent: 'Rose' }), s({ accent: 'Rose' })], [put('s/accent', 'Rose')]);
edit('s back to the default', [s({ accent: 'Rose' }), s({ accent: 'Cocoa' })], [put('s/accent', 'Cocoa')]);
edit('s default never chosen', [s({}), s({ accent: 'Cocoa', canvasBg: { url: null, type: 'solid', orbId: 'accent' } })],
  [put('s/accent', 'Cocoa'), put('s/canvasBg', { url: null, type: 'solid', orbId: 'accent' })]);
edit('s first choice', [s({}), s({ accent: 'Rose', unknownThing: [1] })], [put('s/accent', 'Rose'), put('s/unknownThing', [1])]);
edit('s nested', [s({}), s({ focusPanels: { pomodoro: false, event: true } })],
  [put('s/focusPanels/pomodoro', false), put('s/focusPanels/event', true)]);
edit('s nested back', [s({ focusPanels: { pomodoro: false } }), s({ focusPanels: { pomodoro: true } })], [put('s/focusPanels/pomodoro', true)]);
edit('s notification types', [s({}), s({ notificationTypes: { events: true, countdown: false } })],
  [put('s/notificationTypes/events', true), put('s/notificationTypes/countdown', false)]);
edit('s odd part name', [s({}), s({ notchOptions: { [ID]: 1 } })], [put(`s/notchOptions/${enc(ID)}`, 1)]);
edit('s part removed', [s({ notchOptions: { a: 1 } }), s({ notchOptions: {} })], [remove('s/notchOptions/a')]);
edit('s part added again', [s({ notchOptions: { a: 1 } }), s({ notchOptions: {} }), s({ notchOptions: { a: 1 } })], [put('s/notchOptions/a', 1)]);

const ws = (own, id = 'expense') => snap({ instances: [{ id, type: 'expense' }], widgetSettings: { [id]: own } });
edit('ws change', [ws({ currency: 'EUR' }), ws({ currency: 'NPR' })], [put('ws/expense/currency', 'NPR')]);
edit('ws default never chosen', [ws({}, 'expense_17_ab12'), ws({ currency: 'USD', weekBudget: '' }, 'expense_17_ab12')],
  [put('ws/expense_17_ab12/currency', 'USD'), put('ws/expense_17_ab12/weekBudget', '')]);
edit('ws back to the default', [ws({ currency: 'EUR' }), ws({ currency: 'USD' })], [put('ws/expense/currency', 'USD')]);
edit('ws a null value', [ws({ location: 'x' }, 'weather'), ws({ location: null }, 'weather')], [put('ws/weather/location', null)]);
edit('ws odd ids', [ws({}, ID), ws({ [ID]: { b: 1, 10: 2 } }, ID)], [put(`ws/${enc(ID)}/${enc(ID)}`, { b: 1, 10: 2 })]);
edit('ws field removed', [ws({ currency: 'EUR' }), ws({})], [remove('ws/expense/currency')]);
edit('ws field added again', [ws({ currency: 'EUR' }), ws({}), ws({ currency: 'EUR' })], [put('ws/expense/currency', 'EUR')]);
edit('ws same number written another way', [ws({ amount: 1 }), ws({ amount: 1.0 })], [put('ws/expense/amount', 1)]);

// ─── Instances, layout, plain values, profile, prefs ──────────────────────────

const w = (...instances) => snap({ instances, widgetSettings: {} });
const clock = { id: 'clock', type: 'clock' };
const second = { id: ID, type: 'notes', unknown: true };
edit('w add', [w(clock), w(clock, second)], [put(`w/${enc(ID)}`, second), arrange('w', ['clock', ID])]);
edit('w change', [w(clock, second), w(clock, { ...second, title: 't' })], [put(`w/${enc(ID)}`, { ...second, title: 't' })]);
edit('w change nothing', [w(clock), w(clock)], [put('w/clock', clock)]);
edit('w remove', [w(clock, second), w(clock)], [remove(`w/${enc(ID)}`), arrange('w', ['clock'])]);
edit('w add again', [w(clock, second), w(clock), w(clock, second)], [put(`w/${enc(ID)}`, second), arrange('w', ['clock', ID])]);

const box = (i, x0) => ({ i, x: x0, y: 0, w: 2, h: 2 });
const l = (lg) => snap({ ls: { widget_grid_layouts: JSON.stringify({ lg }) } });
edit('l add', [l([]), l([box('clock', 0)])], [put('l/lg', [box('clock', 0)])]);
edit('l change', [l([box('clock', 0)]), l([box('clock', 2)])], [put('l/lg', [box('clock', 2)])]);
edit('l change nothing', [l([box('clock', 0)]), l([box('clock', 0)])], [put('l/lg', [box('clock', 0)])]);

const k = (value, key = 'fm_search_engine') => snap({ settings: {}, ls: value === null ? {} : { [key]: value } });
edit('k add', [k(null), k('ddg')], [put('k/fm_search_engine', 'ddg')]);
edit('k change', [k('ddg'), k('brave')], [put('k/fm_search_engine', 'brave')]);
edit('k change nothing', [k('ddg'), k('ddg')], [put('k/fm_search_engine', 'ddg')]);
edit('k remove', [k('ddg'), k(null)], [remove('k/fm_search_engine')]);
edit('k add again', [k('ddg'), k(null), k('ddg')], [put('k/fm_search_engine', 'ddg')]);
edit('k odd key', [k(null), k('e1', `countdown_pinned_${ID}`)], [put(`k/${enc(`countdown_pinned_${ID}`)}`, 'e1')]);

const p = (profile) => snap({ profile });
const home = { name: 'Personal', color: 'Rose', icon: 'lotus' };
edit('p default never chosen', [p(null), p(home)], [put('p/name', 'Personal'), put('p/color', 'Rose'), put('p/icon', 'lotus')]);
edit('p change', [p(home), p({ ...home, name: 'Work' })], [put('p/name', 'Work')]);
edit('p back to the default', [p({ ...home, name: 'Work' }), p(home)], [put('p/name', 'Personal')]);

for (const [at, key] of [['pm', 'pocket:meta'], ['sm', 'subscriptions:meta']]) {
  const m = (prefs) => snap({ cl: { [key]: { prefs } } });
  edit(`${at} add`, [m({}), m({ view: 'grid' })], [put(`${at}/view`, 'grid')]);
  edit(`${at} change`, [m({ view: 'grid' }), m({ view: 'list' })], [put(`${at}/view`, 'list')]);
  edit(`${at} change nothing`, [m({ view: 'grid' }), m({ view: 'grid' })], [put(`${at}/view`, 'grid')]);
}

// ─── Notes ────────────────────────────────────────────────────────────────────

const note = (id, text, extra = {}) => ({ id, text, updatedAt: NOW, ...extra });
const n = (...notes) => ws({ notes }, 'notes');
const first = note('n1', 'first');
const path = `n/notes/${enc(ID)}`;
const mine = note(ID, 'क text', { color: 'x', future: { b: 1, 2: 2 } });
const order = (...ids) => arrange('n/notes', ids);
edit('n add', [n(first), n(first, mine)], [put(path, mine), order('n1', ID)]);
edit('n change', [n(first, mine), n(first, { ...mine, text: 'more' })], [put(path, { ...mine, text: 'more' })]);
edit('n only the time changed', [n(first, mine), n(first, { ...mine, updatedAt: NOW + 1 })], [put(path, { ...mine, updatedAt: NOW + 1 })]);
edit('n made blank', [n(first, mine), n(first, { ...mine, text: '  ' })], [put(path, { ...mine, text: '  ' })]);
edit('n blank and new', [n(first), n(first, note(ID, ' \n'))], [put(path, note(ID, ' \n')), order('n1', ID)]);
edit('n remove', [n(first, mine), n(first)], [remove(path), order('n1')]);
edit('n add again', [n(first, mine), n(first), n(first, mine)], [put(path, mine), order('n1', ID)]);
edit('n remove twice', [n(first, mine), n(first), n(first)], [remove(path)]);
edit('n third edit', [n(mine), n({ ...mine, text: '2' }), n({ ...mine, text: '3' })], [put(path, { ...mine, text: '3' })]);

// ─── The clock and several at once ────────────────────────────────────────────

edit('the clock went back', [s({ accent: 'Rose' }), s({ accent: 'Blueberry' })], [put('s/accent', 'Blueberry')], [NOW + 2 * DAY]);
edit('many at once', [s({ accent: 'Rose', mode: 'dark' }), s({ accent: 'Blueberry', mode: 'light', clockFormat: '12h' })],
  [put('s/accent', 'Blueberry'), put('s/mode', 'light'), put('s/clockFormat', '12h')]);

// ─── Paths and defaults ───────────────────────────────────────────────────────

const PATHS = [
  's/accent', 's/focusPanels/pomodoro', 'ws/notes/showClock', 'w/clock', 'w/~', 'l/lg', 'n/notes/n1', 'n/notes/~',
  'k/fm_search_engine', 'k/countdown_pinned_x', 'k/countdown_pinned', 'p/name', 'ev/1', 'bm/u', 'cd/1', 'bd/1', 'tk/1',
  'rt/1', 'pi/1', 'pf/1', 'pm/view', 'sb/1', 'sm/view', 'x/e/1', 'x/e/~', 'm/unknown', 'zz/1',
];
const DEFAULT_CASES = [
  ['s/accent', 'Cocoa'], ['s/accent', 'Rose'], ['s/nobody', 'x'], ['s/canvasBg', { orbId: 'accent', url: null, type: 'solid' }],
  ['s/focusPanels/stock', true], ['s/focusPanels/stock', false], ['s/focusPanels/nobody', true], ['s/modePrefs/dark', { cardStyle: 'paper' }],
  ['s/notificationTypes/anything', true], ['s/notificationTypes/anything', false], ['s/notificationTypes/anything', 'true'],
  ['s/notchOptions/a', 1], ['s/lookAwayInterval', 20], ['s/lookAwayInterval', '20'], ['s/notchModules', APP_SETTINGS_DEFAULTS.notchModules],
  ['ws/expense/currency', 'USD'], ['ws/expense_1_a2/currency', 'USD'], ['ws/expense_x_a2/currency', 'USD'],
  ['ws/clock/timezones', []], ['ws/weather_12_zz/location', null], ['ws/nobody/x', null], ['ws/date%54oday/language', 'system'],
  ['p/name', 'Personal'], ['p/name', 'Lotus'], ['p/color', 'Rose'], ['p/icon', 'lotus'], ['p/other', 'x'],
  ['n/notes/n1', { text: ' \ufeff\n' }], ['n/notes/n1', { text: '\u001c' }], ['n/notes/~', []],
  ['tk/1', {}], ['l/lg', []], ['k/fm_search_engine', ''],
];

const defaults = (list) => {
  const { isDefault } = readLocal({ ls: {}, cl: {}, profile: null });
  return list.map(([at, value]) => isDefault(at, value));
};

export default {
  module: 'sync',
  record: {
    fn: (name, history, times, ops, device, now) => {
      history.times = times;
      return record(history, now);
    },
    cases: cases.map((args) => ({ args })),
  },
  shards: { fn: () => SHARDS, cases: [{ args: [] }] },
  paths: {
    fn: (list) => list.map((at) => [shardOf(at), isContent(at)]),
    cases: [{ args: [PATHS] }],
  },
  isDefault: {
    fn: (list) => defaults(list),
    cases: [{ args: [DEFAULT_CASES, APP_SETTINGS_DEFAULTS, WIDGET_SETTINGS_DEFAULTS] }],
  },
};
