// JSON text, sameValue, encodeURIComponent and trim, as the extension's JS does them.
import { sameValue } from '../../../app/utilities/mirrorStorage.js';

const rewrite = (text) => JSON.stringify(JSON.parse(text));
const same = (a, b) => sameValue(JSON.parse(a), JSON.parse(b));
const orError = (fn) => (s) => {
  try {
    return fn(s);
  } catch {
    return { error: true };
  }
};
/** Every code unit that trim() takes away. */
const trimmed = () => {
  const out = [];
  for (let u = 0; u <= 0xffff; u++) if (String.fromCharCode(u).trim() === '') out.push(u);
  return out;
};

// ─── Random values from a fixed seed ─────────────────────────────────────────

let seed = 20270101;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const below = (n) => Math.floor(random() * n);
const pick = (list) => list[below(list.length)];

const PIECES = [
  'a', 'B', 'z', '0', '7', ' ', '"', '\\', '/', '\b', '\t', '\n', '\f', '\r', '\u000b', '\u0000', '\u001f',
  '\u007f', '\u00a0', 'é', 'क', '\u2028', '\u2029', '\ufeff', '\ud83d\ude00', '\ud83d', '\ude00', '~', '*', "'",
  '(', ')', '%', '?', '#', '&', '=', '+', '-', '_', '.', '!',
];
const KEYS = [
  'a', 'b', 'id', 'note', '', '0', '1', '2', '10', '01', '-1', '1.5', '1e3', ' 1',
  '4294967294', '4294967295', '9007199254740993', 'é', '\ud83d', 'a/b', '\n',
];
const NUMBERS = [
  0, 1, -1, 10, 12.5, -0.25, 0.1 + 0.2, 1798800000000, 9007199254740991, 1e21, -1e21, 1.5e-7, 0.000001, 1e300, 5e-324,
];

const text = () => Array.from({ length: below(5) }, () => pick(PIECES)).join('');

function value(depth) {
  const kind = below(depth > 2 ? 5 : 8);
  if (kind === 0) return pick([null, true, false]);
  if (kind === 1) return pick(NUMBERS);
  if (kind === 2) return below(100000) / pick([1, 100]);
  if (kind < 5) return text();
  if (kind === 5) return Array.from({ length: below(4) }, () => value(depth + 1));
  return Object.fromEntries(Array.from({ length: below(5) }, () => [pick(KEYS), value(depth + 1)]));
}

/** The same value as text the way another writer might send it: other key order, other escapes, spaces. */
function messy(v) {
  const gap = () => pick(['', '', '', ' ', '\n']);
  const string = (s) => {
    if (random() < 0.7) return JSON.stringify(s);
    const units = Array.from({ length: s.length }, (_, i) => {
      if (s[i] === '/') return '\\/';
      return `\\u${s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')}`;
    });
    return `"${units.join('')}"`;
  };
  if (typeof v === 'string') return string(v);
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map((x) => gap() + messy(x) + gap()).join(',')}]`;
  const entries = Object.entries(v);
  if (random() < 0.5) entries.reverse();
  return `{${entries.map(([k, x]) => `${gap()}${string(k)}:${gap()}${messy(x)}`).join(',')}}`;
}

/** Keys of every object in another order. */
const reversed = (v) => {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(reversed);
  return Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reversed(x)]));
};

const deep = (open, close, n) => open.repeat(n) + '1' + close.repeat(n);

const written = [
  '{"b":1,"10":1,"2":1,"a":1}',
  '{"a":1,"4294967295":2,"4294967294":3,"01":4,"-0":5,"0":6}',
  '{"a":1,"b":2,"a":3}',
  '"\\ud83d"',
  '"\\uDE00x\\uD83D"',
  '"\\ud83d\\ude00"',
  JSON.stringify('\b\t\n\f\r\u000b\u0000\u001f\u007f'),
  '"a\\/b/c"',
  '"\\u2028\\u2029"',
  '[1798800000000,12.5,1e+21,-1.5e-7,0,0.30000000000000004]',
  '{}',
  '[]',
  '[{},[],"",null,true,false]',
  ' { "a" : [ 1 , 2 ] } ',
  deep('[', ']', 300),
  deep('{"a":', '}', 300),
];

const pairs = [
  ['{"a":1,"b":[1,2]}', '{"b":[1,2],"a":1}'],
  ['[1,2]', '[2,1]'],
  ['1', '"1"'],
  ['null', '0'],
  ['null', 'null'],
  ['true', '"true"'],
  ['{"a":null}', '{}'],
  ['[]', '{}'],
  ['{"a":{"b":{"c":1,"d":2}}}', '{"a":{"b":{"d":2,"c":1}}}'],
  ['1', '1.0'],
  ['1e+21', '1e21'],
  ['12.50', '12.5'],
  ['0', '-0'],
  ['"é"', '"e\\u0301"'],
];

const values = Array.from({ length: 2000 }, () => value(0));

const strings = [
  '', "a b/é~'()*😀", 'AZaz09-_.!~*\'()', ';/?:@&=+$,#', '"<>\\^`{|}%[]', 'खर्च १', '\u0000\u007f\u0080\u07ff\u0800\uffff',
  '\ud83d', 'a\ude00b', '\ud83d\ud83d', ...Array.from({ length: 300 }, () => text() + text()),
];

const encoded = [
  '', 'a%20b%2F%C3%A9', '%e2%82%ac', '%F0%9F%98%80', '%23%3B%2f', 'é ~ +', '100%', '%', '%2', '%zz', '%+1', '%1 ',
  '%80', '%C3', '%C3x%A9', '%C3%41', '%C0%AF', '%E0%80%80', '%ED%A0%80', '%F4%90%80%80', '%FF', 'a\ud83d%41',
];

const padded = [
  '', '   ', ' a b ', '\ufeff\u00a0x\u00a0\ufeff', '\u001cx\u001f', '\u0085x\u0085', '\u180ex', '\u200bx',
  '\t\n\u000b\f\r\u2028\u2029\u3000x\u1680\u202f\u205f\u2000\u200a',
];

export default {
  module: 'sync',
  rewrite: { fn: rewrite, cases: written.map((t) => ({ args: [t] })) },
  random: { fn: rewrite, cases: values.map((v) => ({ args: [messy(v)] })) },
  same: {
    fn: same,
    cases: [
      ...pairs,
      ...values.slice(0, 100).map((v) => [JSON.stringify(v), JSON.stringify(reversed(v))]),
      ...values.slice(0, 100).map((v, i) => [JSON.stringify(v), JSON.stringify(values[i + 100])]),
    ].map((args) => ({ args })),
  },
  encodeURIComponent: { fn: orError(encodeURIComponent), cases: strings.map((s) => ({ args: [s] })) },
  decodeURIComponent: {
    fn: orError(decodeURIComponent),
    cases: [...encoded, ...strings.filter((s) => s.isWellFormed()).map(encodeURIComponent)].map((s) => ({ args: [s] })),
  },
  trim: { fn: (s) => s.trim(), cases: padded.map((s) => ({ args: [s] })) },
  trimmedUnits: { fn: trimmed, cases: [{ args: [] }] },
};
