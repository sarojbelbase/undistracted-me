// The merge rules of app/sync/merge.js: joining, list order, forgetting, edits and stamps.
import {
  KEEP_REMOVED_MS, forgetOld, join, makeStamp, oldest, orderedIds, recordEdits, stampTime, stamper,
} from '../../../app/sync/merge.js';

const NOW = 1798800000000;
const A = 'aaaaaaaaaaaa';
const B = 'bbbbbbbbbbbb';
const C = 'cccccccccccc';
const at = (n, device = A, count = 1) => makeStamp(NOW + n, count, device);

const note = (text, id = 'n1') => ({ id, text, updatedAt: NOW });
const N = 'n/notes/n1';
const reg = (stamp, text, seen) => [stamp, text === null ? null : note(text), seen];
const pair = (a, b) => [[a, b], [b, a]];

const joins = [
  ...pair({ 's/a': [at(1), 'old'] }, { 's/a': [at(2, B), 'new'] }),
  ...pair({ 's/a': [at(1), 'x'] }, { 's/b': [at(2, B), 'y'] }),
  // Equal stamp, other value: settled by the text of the register.
  ...pair({ 's/a': [at(1), 'x'] }, { 's/a': [at(1), 'y'] }),
  ...pair({ 's/a': [at(1), { 10: 1, b: 2 }] }, { 's/a': [at(1), { 2: 1, a: 2 }] }),
  ...pair({ 's/a': [at(1), '\ud83d'] }, { 's/a': [at(1), '\ue000'] }),
  ...pair({ 's/a': [at(1), 9] }, { 's/a': [at(1), 10] }),
  // [s] against [s, null].
  ...pair({ 's/a': [at(1)] }, { 's/a': [at(1), null] }),
  ...pair({ 's/a': [at(2)] }, { 's/a': [at(1), 'x'] }),
  ...pair({ 's/a': [at(1)] }, { 's/a': [at(2), null] }),
  // Notes: removed against edited, neither knowing of the other.
  ...pair({ [N]: reg(at(5), null, { [A]: 2 }) }, { [N]: reg(at(2, B), 'kept', { [A]: 1, [B]: 1 }) }),
  ...pair({ [N]: reg(at(1), null, { [A]: 2 }) }, { [N]: reg(at(2, B), 'kept', { [A]: 1, [B]: 1 }) }),
  ...pair({ [N]: reg(at(1), null, { [A]: 2 }) }, { [N]: reg(at(2, B), null, { [B]: 1 }) }),
  ...pair({ [N]: [at(9)] }, { [N]: reg(at(2, B), 'text', { [B]: 1 }) }),
  ...pair({ [N]: [at(9), note('two parts')] }, { [N]: reg(at(2, B), 'text', { [B]: 1 }) }),
  // One has seen the other, whatever the stamps say.
  ...pair({ [N]: reg(at(1), 'first', { [A]: 1 }) }, { [N]: reg(at(2, B), 'second', { [A]: 1, [B]: 1 }) }),
  ...pair({ [N]: reg(at(9), 'first', { [A]: 1 }) }, { [N]: reg(at(2, B), 'second', { [A]: 1, [B]: 1 }) }),
  ...pair({ [N]: reg(at(9), 'first', { [A]: 1 }) }, { [N]: reg(at(2, B), null, { [A]: 1, [B]: 1 }) }),
  ...pair({ [N]: reg(at(1), 'same', { [A]: 1 }) }, { [N]: reg(at(2), 'same?', { [A]: 1 }) }),
  ...pair({ [N]: reg(at(1), 'same', { [A]: 1 }) }, { [N]: reg(at(1), 'same', { [A]: 1 }) }),
  // Both edited: the older text becomes a copy.
  ...pair({ [N]: reg(at(1), 'from a', { [A]: 1 }) }, { [N]: reg(at(2, B), 'from b', { [B]: 1 }) }),
  ...pair({ [N]: reg(at(1), 'from a', { [B]: 1, [A]: 3 }) }, { [N]: reg(at(2, B), 'from b', { [C]: 1, [A]: 2, [B]: 2 }) }),
  ...pair({ 'n/w%2F1/a%20b': [at(1), note('क from a', 'a b'), {}] }, { 'n/w%2F1/a%20b': [at(1, B), note('from b', 'a b'), { [B]: 1 }] }),
  // The loser is empty or is all inside the winner: no copy.
  ...pair({ [N]: reg(at(1), ' \n\ufeff\u00a0', { [A]: 1 }) }, { [N]: reg(at(2, B), 'from b', { [B]: 1 }) }),
  ...pair({ [N]: reg(at(1), '  milk \n', { [A]: 1 }) }, { [N]: reg(at(2, B), 'milk and bread', { [B]: 1 }) }),
  ...pair({ [N]: reg(at(1), '\u001c', { [A]: 1 }) }, { [N]: reg(at(2, B), 'from b', { [B]: 1 }) }),
  ...pair({ [N]: reg(at(3), 'milk and bread', { [A]: 1 }) }, { [N]: reg(at(2, B), 'milk', { [B]: 1 }) }),
  // The copy is already there, and was edited.
  ...pair(
    { [N]: reg(at(1), 'from a', { [A]: 1 }), [`${N}-cmpzmiv`]: [at(1), note('old copy', 'n1-cmpzmiv'), { [A]: 1 }] },
    { [N]: reg(at(2, B), 'from b', { [B]: 1 }) },
  ),
  // The order of notes is a plain register.
  ...pair({ 'n/notes/~': [at(1), ['a']] }, { 'n/notes/~': [at(2, B), ['b', 'a']] }),
];
// A copy made again from what was already merged.
joins.push([join(...joins.at(-18)), joins.at(-18)[0]]);

// Three devices, one note, every order.
const three = [
  { [N]: reg(at(1), 'one', { [A]: 1 }) },
  { [N]: reg(at(2, B), 'two', { [B]: 1 }) },
  { [N]: reg(at(3, C), 'three', { [C]: 1 }) },
];
for (const [x, y, z] of [[0, 1, 2], [2, 1, 0], [1, 0, 2], [0, 2, 1]]) {
  joins.push([join(three[x], three[y]), three[z]], [three[z], join(three[x], three[y])]);
}
// Not the same in every grouping: c builds on a, so it simply wins over it, unless b
// was merged into a first. Then the text of a is kept as a copy. The extension does this.
const built = { [N]: reg(at(3, C), 'one, then more by c', { [A]: 1, [C]: 1 }) };
const rewritten = { [N]: reg(at(3, C), 'rewritten by c', { [A]: 1, [C]: 1 }) };
joins.push([join(three[0], three[1]), rewritten], [join(three[0], rewritten), three[1]], [join(three[0], three[1]), built]);

// Nor here: c removed the note after writing it, b removed it without seeing that.
// Merging a with b first brings the note back for this one merge.
const wrote = { [N]: reg(at(1, C), 'written by c', { [C]: 1 }) };
const goneB = { [N]: reg(at(3, B), null, { [B]: 2 }) };
const goneC = { [N]: reg(at(2, C), null, { [C]: 2 }) };
const back = join(join(wrote, goneB), goneC);
const gone = join(wrote, join(goneB, goneC));
joins.push([join(wrote, goneB), goneC], [wrote, join(goneB, goneC)], [back, gone], [gone, back]);

// ─── Histories of three devices from a fixed seed ────────────────────────────

let seed = 20270102;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const below = (n) => Math.floor(random() * n);
const pick = (list) => list[below(list.length)];

const PATHS = ['s/a', 's/b', 'tk/1', 'tk/2', 'n/w/1', 'n/w/2'];
const TEXTS = ['', ' ', 'milk', 'milk and bread', 'bread', 'क', 'line\nline', '\ud83d\ude00'];

function edit(regs, device, now) {
  const path = pick(PATHS);
  const remove = random() < 0.25;
  const id = path.split('/').at(-1);
  const value = path.startsWith('n/') ? note(pick(TEXTS), id) : pick([1, 'x', null, { id, done: true }, [1, 2]]);
  const values = Object.fromEntries(Object.entries(regs).filter(([p]) => p !== path && !p.endsWith('/~')).map(([p, r]) => [p, r[1]]));
  if (!remove) values[path] = value;
  const covered = remove ? [path] : [];
  // Removed pieces must not be in `values`, or they come back.
  for (const [p, r] of Object.entries(regs)) {
    if (p !== path && (r.length < 2 || (p.startsWith('n/') && r[1] == null))) delete values[p];
  }
  const lists = [{ at: 'tk', ids: random() < 0.5 ? ['2', '1'] : ['1', '2'], newestFirst: random() < 0.5 }];
  return recordEdits(regs, { values, covered, lists, isDefault: () => false }, { device, now }).regs;
}

const states = [];
for (let h = 0; h < 120; h++) {
  const devices = [{}, {}, {}];
  let now = NOW;
  for (let step = 0; step < 14; step++) {
    now += below(5) - 2; // clocks that stand or run back
    const i = below(3);
    if (random() < 0.3) devices[i] = join(devices[i], devices[below(3)]);
    else devices[i] = edit(devices[i], [A, B, C][i], now);
  }
  states.push(devices);
}
for (const [a, b, c] of states) joins.push([a, b], [b, a], [join(a, b), c]);

/** Each register of a join as its text. */
const written = (a, b) => Object.fromEntries(Object.entries(join(a, b)).map(([path, r]) => [path, JSON.stringify(r)]));

const ordered = { // as the lists of the extension: dead and unknown ids in `~`
  'tk/a': [at(1), 1], 'tk/b': [at(3), 2], 'tk/c': [at(3), 3], 'tk/d': [at(2), 4], 'tk/gone': [at(4)],
  'tk/nil': [at(0), null], 'tk/e/f': [at(9), 1], 'tkx/z': [at(1), 1],
  'tk/~': [at(5), ['d', 'gone', 'never', 'b', 7]],
};
const noteList = {
  'n/w/b': reg(at(1), 'b', {}), 'n/w/a': reg(at(1), 'a', {}), 'n/w/gone': reg(at(2), null, {}),
  'n/w/bare': [at(2)], 'n/w/~': [at(3)],
};
const orders = [
  [ordered, 'tk'], [noteList, 'n/w'], [{}, 'tk'], [{ 'tk/~': [at(1), ['a']] }, 'tk'],
  ...states.map(([a]) => [a, 'tk']), ...states.map(([a, b]) => [join(a, b), 'n/w']),
].flatMap(([regs, list]) => [[regs, list, false], [regs, list, true]]);

const LIMIT = NOW - KEEP_REMOVED_MS;
const old = (ms) => makeStamp(ms, 1, A);
const forgets = [
  {},
  { 's/a': [old(LIMIT)], 's/b': [old(LIMIT + 1)], 's/c': [old(0), 'live'], 's/d': [old(0), null] },
  { 'tk/~': [old(0)], 'n/w/1': [old(0), null, { [A]: 1 }], 'n/w/2': [old(LIMIT + 1), null, {}], 'n/w/3': [old(0), note('x'), {}] },
  { 's/a': ['?', 1], 's/b': ['?'] },
].map((regs) => [regs, NOW]);

const local = (values = {}, covered = [], lists = []) => ({ values, covered, lists });
const record = (regs, own, options, defaults = []) =>
  recordEdits(regs, { ...own, isDefault: (path) => defaults.includes(path) }, options);
const me = { device: B, now: NOW };

const records = [
  [{}, local({ 's/a': 1, 's/b': 2 }), me, ['s/b']],
  [{ 's/b': [at(1), 3] }, local({ 's/b': 2 }), me, ['s/b']],
  // A clock two days behind still writes a newer stamp.
  [{ 's/a': [at(2 * 86400000, A, 7), 1] }, local({ 's/a': 2, 's/b': 1 }), me],
  [{ 's/a': [at(0, A, 7), 1] }, local({ 's/a': 2 }), me],
  [{ 's/a': [at(1), { a: 1, b: 2 }] }, local({ 's/a': { b: 2, a: 1 } }), me],
  [{ 's/a': [at(1), 'x'], 's/b': [at(1), 'x'], 'tk/~': [at(1), []], 'q/c': [at(1), 1] }, local({}, ['s/', 'tk/']), me],
  [{ 's/a': [at(1)] }, local({}, ['s/']), me],
  [{ 's/a': [at(1)] }, local({ 's/a': 1 }), me, ['s/a']],
  [{}, local({ [N]: note('new') }), me],
  [{ [N]: reg(at(1), 'old', { [A]: 4 }) }, local({ [N]: note('new') }), me],
  [{ [N]: reg(at(1), 'old', { [B]: 4 }) }, local({}, ['n/notes/']), me],
  [{ [N]: reg(at(1), null, { [A]: 4 }) }, local({}, ['n/notes/']), me],
  [{ [N]: reg(at(1), null, { [A]: 4 }) }, local({ [N]: note('back') }), me],
  [{ [N]: reg(at(1), 'same', { [A]: 1 }) }, local({ [N]: { id: 'n1', text: 'same', updatedAt: 5 } }), me],
  [{ [N]: [at(1), note('no seen')] }, local({ [N]: note('edited') }), me],
  [{}, local({ 'tk/1': 1, 'tk/2': 2 }, ['tk/'], [{ at: 'tk', ids: ['2', '1'] }]), me],
  [{}, local({ 'tk/1': 1, 'tk/2': 2 }, ['tk/'], [{ at: 'tk', ids: ['1', '2'] }]), me],
  [{}, local({ 'tk/1': 1, 'tk/2': 2 }, ['tk/'], [{ at: 'tk', ids: ['9', '2', '1'], newestFirst: true }]), me],
];

const stamps = [
  [0, 0, A], [NOW, 1, '0123456789ab'], [-5, 2, A], [1, 36 ** 4, 'v4'], [36 ** 9 - 1, 35, A],
];

export default {
  module: 'sync',
  join: { fn: join, cases: joins.map((args) => ({ args })) },
  // The bytes count too: ties between two devices are settled by this text.
  written: { fn: written, cases: joins.slice(0, 120).map((args) => ({ args })) },
  orderedIds: {
    fn: (regs, list, newestFirst) => orderedIds(regs, list, { newestFirst }),
    cases: orders.map((args) => ({ args })),
  },
  forgetOld: { fn: forgetOld, cases: forgets.map((args) => ({ args })) },
  recordEdits: { fn: record, cases: records.map((args) => ({ args })) },
  makeStamp: { fn: makeStamp, cases: stamps.map((args) => ({ args })) },
  stampTime: {
    fn: stampTime,
    cases: [...stamps.map((s) => makeStamp(...s)), '', '?', 'zz', '00000000z-0001-a', '12 45-'].map((s) => ({ args: [s] })),
  },
  oldest: { fn: oldest, cases: [[A], [B, NOW], ['v4', 0]].map((args) => ({ args })) },
  // One batch: `after` of each stamp in turn.
  stamper: {
    fn: (now, device, afters) => { const next = stamper(now, device); return afters.map((s) => next(s)); },
    cases: [
      [NOW, A, [null, null, '', at(0), at(-1, B, 9), at(172800000, B, 35), at(0, B, 1295), '?']],
      [0, A, [null, at(0)]],
    ].map((args) => ({ args })),
  },
};
