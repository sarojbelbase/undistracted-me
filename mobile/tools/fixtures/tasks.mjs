// Tasks: app/widgets/tasks/utils.js, the request bodies and answers of app/utilities/googleTasks.js
// (with a made up fetch) and what readLocal stores after the edits of localTasks.js.
import { setClock, DEFAULT_NOW } from './_env.mjs';
import {
  createLocalTask,
  isLocalTask,
  sortLocalTasks,
  partitionTasks,
  pendingCount,
  searchTasks,
  dueDetail,
  dueToRfc3339,
  dueLabel,
} from '../../../app/widgets/tasks/utils.js';
import {
  addGoogleTask,
  completeGoogleTask,
  loadGoogleTasks,
  updateGoogleTask,
} from '../../../app/utilities/googleTasks.js';
import {
  addLocalTask,
  clearLocalTasks,
  getLocalTasks,
  removeLocalTask,
  restoreLocalTask,
  toggleLocalTask,
  updateLocalTask,
} from '../../../app/widgets/tasks/localTasks.js';
import { readLocal } from '../../../app/sync/map.js';

const T = 1798800000000; // 2027-01-01 in Kathmandu
const DAY = 86400000;
const ZONES = ['Asia/Kathmandu', 'America/Los_Angeles', 'Pacific/Auckland', 'UTC'];

const task = (id, o = {}) => ({
  id,
  title: `task ${id}`,
  completed: false,
  due: null,
  notes: null,
  listId: 'local',
  createdAt: T,
  updatedAt: T,
  ...o,
});
const google = (id, o = {}) => ({ id, title: `g ${id}`, completed: false, due: null, notes: null, listId: 'L1', ...o });

const range = (n) => Array.from({ length: n }, (_, i) => i);

const mixed = range(100).map((i) => task(`m${i}`, { completed: i % 3 !== 0, updatedAt: T + (i % 7) * 1000 }));
const allDone = range(100).map((i) => task(`d${i}`, { completed: true }));
const noTimes = [google('a'), google('b'), { id: 'c', title: 'no times', completed: false, listId: 'local' }];

const LISTS = [
  [],
  [task('a')],
  [task('a', { completed: true })],
  [task('a'), task('b', { completed: true })],
  [task('a', { updatedAt: T - 5 }), task('b', { updatedAt: T + 5 }), task('c')],
  [task('a', { updatedAt: undefined, createdAt: T + 9 }), task('b')],
  [task('a', { updatedAt: null, createdAt: T - 9 }), task('b')],
  [task('a'), task('b'), task('c')],
  noTimes,
  [google('a'), task('b'), google('c')],
  mixed,
  allDone,
  [task('a', { futureField: { x: 1 } }), task('b', { updatedAt: T + 1 })],
  [task('a', { title: 'Send the INVOICE' }), task('b', { title: 'invoice again' }), task('c', { title: 'milk' })],
  [task('a', { title: 'नमस्ते संसार' }), task('b', { title: 'ÉCOLE' })],
  [task('a', { title: '' })],
  ...range(10).map((n) => range(n + 2).map((i) => task(`r${n}_${i}`, {
    completed: (i + n) % 2 === 0,
    updatedAt: T + ((i * 7 + n) % 5) * DAY,
    title: `Buy ${['milk', 'bread', 'eggs'][i % 3]} ${i}`,
  }))),
];

const QUERIES = [
  '', '   ', 'task', 'TASK', 'milk', ' Milk ', 'invoice', 'नमस्ते', 'école', 'zzz', 'a', '1', ' bread 1', '\u00a0eggs\u00a0',
];
const searches = [
  ...LISTS.map((list, i) => [list, QUERIES[i % QUERIES.length]]),
  ...QUERIES.map((q) => [LISTS[13], q]),
  [LISTS[14], 'École'],
];

const DUES = [
  null, '', '2027-01-01', '2027-01-01T00:00:00.000Z', '2027-01-02', '2027-01-02T00:00:00.000Z', '2027-01-03',
  '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2026-12-31', '2026-12-31T23:59:59.000Z', '2026-12-01',
  '2026-01-01', '2028-01-01', '2027-02-28', '2027-02-30', '2027-13-01', '2027-00-10', '2027-1-2', '2027/01/05',
  '20270105', '2027-01', '2027', 'someday', '2027-01-00',
];
const NOWS = [
  T, // 2027-01-01 in Kathmandu, still 2026-12-31 in Los Angeles
  Date.UTC(2027, 0, 1, 11, 30), // already the 2nd in Auckland
  Date.UTC(2027, 2, 14, 10, 30), // the clock goes forward in Los Angeles
];
const dueCases = [
  ...ZONES.flatMap((zone) => DUES.map((d) => ({ args: [d], zone }))),
  ...ZONES.flatMap((zone) => NOWS.flatMap((now) => [
    '2027-01-01', '2027-01-02', '2027-03-14', '2027-03-15', '2027-03-20',
  ].map((d) => ({ args: [d], zone, now })))),
];

const TITLES = [
  'Send the invoice', '  spaced  ', '', '   ', '\u00a0nbsp\u00a0', '\ufeffbom', 'नमस्ते', 'a'.repeat(500), 'tab\t', 'line\nline',
  null,
  ...range(15).map((i) => ` title ${i} `),
];

// ── Google, through a made up fetch ──────────────────────────────────────────

let sent = [];
function fakeGoogle(answer) {
  // Without chrome.identity the extension takes this for the website, which keeps its token here.
  const token = { access_token: 'token', refresh_token: 'r', expires_at: Date.now() + DAY };
  sessionStorage.setItem('google_tokens', JSON.stringify(token));
  chrome.storage.local.set({ google_tokens: token });
  sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const path = String(url).replace('https://tasks.googleapis.com/tasks/v1', '');
    const method = init.method ?? 'GET';
    sent.push({ method, path, body: init.body ? JSON.parse(init.body) : null });
    const body = answer(path, method);
    const ok = body !== null;
    return { ok, status: ok ? 200 : 500, json: async () => body ?? {} };
  };
}

const request = async (call) => {
  fakeGoogle(() => ({ id: 'x' }));
  await call();
  return sent.at(-1);
};

const RAW = [
  { id: 'a', title: 'A', status: 'needsAction' },
  { id: 'b', title: 'B', status: 'completed', completed: '2027-01-01T00:00:00.000Z' },
  { id: 'c', status: 'needsAction' },
  { id: 'd', title: '', status: 'completed' },
  { id: 'e', title: 'due', due: '2027-01-05T00:00:00.000Z', notes: 'n' },
  { id: 'f', title: null, notes: null, due: null },
  { id: 'g', title: 'empty notes', notes: '' },
  { id: 'h', title: 'extra', position: '0001', etag: 'x', parent: 'a' },
  ...range(20).map((i) => ({ id: `n${i}`, title: `raw ${i}`, status: i % 2 ? 'completed' : 'needsAction' })),
];
const normalize = async (raw, listId) => {
  fakeGoogle(() => raw);
  return updateGoogleTask(raw.id, {}, listId);
};

/** lists: ids, or null when they do not load. answers: id to raw tasks, absent or null when it fails. */
const load = async (lists, answers) => {
  fakeGoogle((path) => {
    if (path.startsWith('/users/@me/lists')) return lists === null ? null : { items: lists.map((id) => ({ id })) };
    const id = path.split('/')[2];
    return answers[id] ? { items: answers[id] } : null;
  });
  return loadGoogleTasks();
};
const done100 = range(100).map((i) => ({ id: `done${i}`, title: `done ${i}`, status: 'completed' }));
const LOADS = [
  [['L1'], { L1: RAW }],
  [['L1'], { L1: [] }],
  [['L1'], {}],
  [[], { '@default': RAW }],
  [null, { '@default': RAW }],
  [null, {}],
  [['L1', 'L2'], { L1: RAW.slice(0, 2), L2: RAW.slice(2, 4) }],
  [['L1', 'L2'], { L1: RAW.slice(0, 3), L2: RAW.slice(1, 4) }],
  [['L1', 'L2'], { L2: RAW.slice(2, 4) }],
  [['L1', 'L2', 'L3'], { L1: RAW.slice(0, 2), L3: RAW.slice(4, 6) }],
  [['L1'], { L1: done100 }],
  [['L1', 'L2'], { L1: done100, L2: done100 }],
  ...range(14).map((i) => [
    range(1 + (i % 3)).map((l) => `L${l}`),
    Object.fromEntries(range(1 + (i % 3)).filter((l) => (i + l) % 4 !== 0).map((l) => [`L${l}`, RAW.slice(l + i, l + i + 3)])),
  ]),
];

const adds = [
  ['Milk', {}],
  ['Milk', { notes: 'two' }],
  ['Milk', { due: '2027-01-05T00:00:00.000Z' }],
  ['Milk', { notes: 'two', due: '2027-01-05T00:00:00.000Z' }],
  ['Milk', { notes: '', due: '' }],
  ['Milk', { notes: null, due: null }],
  ['', {}],
  ...range(20).map((i) => [`task ${i}`, { notes: i % 2 ? `note ${i}` : null, due: i % 3 ? dueToRfc3339(`2027-01-${10 + i}`) : null }]),
];
const completes = range(28).map((i) => ({ args: [`id${i}`, i % 2 === 0, ['@default', 'L1', 'abc_-9'][i % 3]], now: T + i * 1234567 }));

// ── What the extension stores ───────────────────────────────────────────────

/** ops: [verb, now, ...]. Tasks are named by the order they were added in. */
const stored = (ops) => {
  clearLocalTasks();
  const added = [];
  const removed = {};
  for (const [verb, at, a, b] of ops) {
    setClock(at);
    if (verb === 'add') {
      crypto.randomUUID = () => `uuid-${added.length}`;
      added.push(addLocalTask(a, b ?? {}).id);
    } else if (verb === 'update') updateLocalTask(added[a], b);
    else if (verb === 'toggle') toggleLocalTask(added[a]);
    else if (verb === 'remove') {
      removed[a] = getLocalTasks().find((t) => t.id === added[a]);
      removeLocalTask(added[a]);
    } else if (verb === 'restore') restoreLocalTask(removed[a]);
  }
  setClock(DEFAULT_NOW);
  const { values, lists } = readLocal({ ls: { local_tasks: JSON.stringify(getLocalTasks()) }, cl: {}, profile: null });
  return {
    values: Object.fromEntries(Object.entries(values).filter(([k]) => k.startsWith('tk/'))),
    ids: lists.find((l) => l.at === 'tk').ids,
  };
};

const add = (i, title, extra) => ['add', T + i * 1000, title, extra];
const three = [add(0, 'one'), add(1, 'two'), add(2, 'three')];
const HISTORIES = [
  [],
  [add(0, 'one')],
  [add(0, '  spaced  ')],
  [add(0, 'noted', { notes: 'n', due: '2027-01-05' })],
  [add(0, 'empty extras', { notes: '', due: '' })],
  three,
  [...three, ['toggle', T + 5000, 0]],
  [...three, ['toggle', T + 5000, 0], ['toggle', T + 6000, 0]],
  [...three, ['update', T + 5000, 1, { title: 'TWO' }]],
  [...three, ['update', T + 5000, 1, { notes: 'note' }]],
  [...three, ['update', T + 5000, 1, { notes: null }]],
  [...three, ['update', T + 5000, 1, { due: '2027-02-01' }]],
  [...three, ['update', T + 5000, 1, { due: '2027-02-01' }], ['update', T + 6000, 1, { due: null }]],
  [...three, ['update', T + 5000, 2, { title: 'x', notes: 'y', due: '2027-03-03' }]],
  [...three, ['remove', T + 5000, 0]],
  [...three, ['remove', T + 5000, 1]],
  [...three, ['remove', T + 5000, 2]],
  [...three, ['remove', T + 5000, 0], ['restore', T + 6000, 0]],
  [...three, ['remove', T + 5000, 1], ['restore', T + 6000, 1]],
  [...three, ['remove', T + 5000, 2], ['restore', T + 6000, 2]],
  [...three, ['remove', T + 5000, 1], ['add', T + 5500, 'four'], ['restore', T + 6000, 1]],
  [...three, ['remove', T + 5000, 1], ['toggle', T + 5500, 0], ['restore', T + 6000, 1]],
  [add(0, 'नमस्ते ✓')],
  [add(0, 'a/b?c#d', { notes: 'line\nline' })],
  range(12).map((i) => add(i, `task ${i}`)),
  [...range(6).map((i) => add(i, `task ${i}`)), ['toggle', T + 9000, 3], ['remove', T + 9500, 4], ['update', T + 9900, 0, { title: 'first' }]],
];

export default {
  createLocalTask: {
    fn: (title, id) => {
      crypto.randomUUID = () => id;
      return createLocalTask(title);
    },
    cases: TITLES.map((title, i) => ({ args: [title, `id-${i}`], now: T + i })),
  },
  isLocalTask: {
    fn: isLocalTask,
    cases: [
      null,
      task('a'),
      google('a'),
      google('a', { listId: '@default' }),
      { id: 'a' },
      task('a', { listId: 'Local' }),
      task('a', { listId: '' }),
      ...range(20).map((i) => task(`t${i}`, { listId: i % 2 ? 'local' : `L${i}` })),
    ].map((t) => ({ args: [t] })),
  },
  sortLocalTasks: { fn: sortLocalTasks, cases: LISTS.map((l) => ({ args: [l] })) },
  partitionTasks: { fn: partitionTasks, cases: LISTS.map((l) => ({ args: [l] })) },
  pendingCount: { fn: pendingCount, cases: LISTS.map((l) => ({ args: [l] })) },
  searchTasks: { fn: searchTasks, cases: searches.map((args) => ({ args })) },
  dueLabel: { fn: (due) => dueLabel(due), cases: dueCases },
  dueDetail: { fn: (due) => dueDetail(due), cases: dueCases },
  dueToRfc3339: { fn: dueToRfc3339, cases: DUES.map((d) => ({ args: [d] })) },
  normalizeTask: { fn: normalize, cases: RAW.map((raw, i) => ({ args: [raw, ['@default', 'L1'][i % 2]] })) },
  loadGoogleTasks: { fn: load, cases: LOADS.map((args) => ({ args })) },
  addRequest: {
    fn: (title, extra) => request(() => addGoogleTask(title, extra)),
    cases: adds.map((args) => ({ args })),
  },
  completeRequest: {
    fn: (id, done, listId) => request(() => completeGoogleTask(id, done, listId)),
    cases: completes,
  },
  records: { fn: stored, cases: HISTORIES.map((ops) => ({ args: [ops] })) },
};
