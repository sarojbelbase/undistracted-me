// Notes: app/utilities/noteText.js, parseBlocks and renderInline of NotePreview.jsx, the editor's
// signs.js and address.js, and what readLocal stores for the notes of a widget.
import { readFileSync } from 'node:fs';
import './_env.mjs';
import { countWords, mergeNote, migrateNotes, noteLabel, splitNote } from '../../../app/utilities/noteText.js';
import { parseBlocks, renderInline } from '../../../app/components/notes/NotePreview.jsx';
import { asText, BREAK, escapeWords, HOLD, plainText, readable, tidy } from '../../../app/widgets/notes/editor/signs.js';
import { addressesIn, cleanAddress, isAddress } from '../../../app/widgets/notes/editor/address.js';
import { theme } from '../../../app/widgets/notes/editor/theme.js';
import { readLocal } from '../../../app/sync/map.js';

const T = 1798800000000;
const range = (n) => Array.from({ length: n }, (_, i) => i);

// The strings of "a note comes back as it was" in the extension's own test.
const testFile = readFileSync(new URL('../../../tests/unit/notes/noteMarkdown.test.js', import.meta.url), 'utf8');
const table = testFile.slice(testFile.indexOf('it.each([') + 'it.each('.length, testFile.indexOf("])('%s'") + 1);
const STORED = new Function(`return ${table}`)().map(([, text]) => text);

const ODD = [
  '', ' ', '\n', '\n\n\n', '#', '# ', '#x', '- ', '-x', '1.', '1. ', '> ', '```', '``````', '```js', '---', '***', '___  ',
  '[]', '[] a', '[ ] a', '[X] a', '- [] a', '-\t[x] a', '    - deep', '\t- tab', '1234567890. no', '123456789. yes',
  'a\r\nb', 'a\rb', '\u00a0- nbsp', '- a\u00a0b', 'नमस्ते **दुनिया**', '- [ ] दूध\n- [x] रोटी', '१. एक', '# शीर्षक',
  '**a** **b**', '**a**b', 'a**b**', '*a*b*', '_a_b_', '__a__', '~a~', '~~a~~', '~~~a~~~', '=a=', '==a==', '===a===', '++a++',
  '[a](b)', '[a\\]b](c\\)d)', '[**a**](b) c', '`a` ``b`c`` `', '\\*a\\*', '\\\\*a*', 'a\\', '\\', 'x\\==y==', '\\+\\+a++',
  '&#65;', '*&#65;*', '\\&#65;*', 'https://a.co', '(see https://a.co/x_(y)).', 'www.a.com?q=*1*', '==https://a.co==b',
  'HTTPS://A.CO/x!', 'http://localhost:3000', 'www.example', '**Time:**5pm', 're==write==n', 'a==b && c==d',
  '- a\n  two\n  - b\n      c', '> a\n> b\nc\n> d', '- a\n1. b\n- [ ] c', '2. a\n3. b\n\n5. c', '```\n- [ ] not\n```\n- [ ] yes',
  '```\nopen', '````\n```\n````', '  ```\ncode\n  ```', '```\na\n\n\n```', '\\# x', '1\\. x', '\\- x', '- \\- x\n  \\- y',
  '😀 **😀** _😀_', 'a&#9;b', 'a&#92;', '**a\nb**', '2*(3)*4', 'i++;j++', 'C:\\path\\to_file', '|a|b|', 'x ** y **',
];

let seed = 7;
const next = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = (list) => list[Math.floor(next() * list.length)];
const START = ['', '', '', ' ', '  ', '- ', '* ', '+ ', '1. ', '12. ', '# ', '### ', '> ', '```', '---', '[ ] ', '- [x] ',
  '    - ', '\\- ', '\\\\1. ', '\\', '1\\. ', '\\# '];
const PIECES = ['a', 'bc', ' ', ' ', ' ', '.', ',', '!', ':', '(', ')', '[', ']', '1', 'न', '-', '/', '_', '*', '~', '`', '**',
  '~~', '==', '++', '\\', '&#65;', '&', '#', 'https://a.co/_x_', 'www.a.com', '](', 'x=', '😀', '\u00a0', '\t', BREAK];
const line = () => pick(START) + range(Math.floor(next() * 7)).map(() => pick(PIECES)).join('');
const RANDOM = range(500).map(() => range(1 + Math.floor(next() * 4)).map(line).join('\n'));
const ONE_LINE = range(500).map(() => line().replaceAll('\n', ''));
const TEXTS = [...STORED, ...ODD, ...RANDOM];

const ADDRESSES = [
  null, '', '   ', 'example.com', 'Example.COM/Path', 'https://a.com', 'https://', 'mailto:', 'mailto:a@example.com',
  'tel:+1', 'test@example.com', 'a@b', 'localhost', 'localhost:3000/x', '127.0.0.1', '127.0.0.1:80?a', '1.2.3', 'a.b',
  'a.bc', 'ftp://a.com', 'http://a b', ' www.a.com ', 'नेपाल.कम', 'a-b.co#frag', 'HTTP://X.Y', 'www.', 'javascript:1',
  'https://a.com/(x)', 'see https://a.com.', '(www.a.com)', 'https://en.wiki.org/Foo_(bar)).', 'https://a.co/?c=*1*',
  'xhttps://a.com', 'two https://a.com and www.b.org/x, done', 'https://.', 'https://a', 'HTTPS://LOCALHOST',
];

/** React elements as plain data. */
const STYLES = [
  ['strong', theme.text.bold, 'Bold'], ['em', theme.text.italic, 'Italic'], ['span', theme.text.strikethrough, 'Strike'],
  ['span', theme.text.highlight, 'Highlight'], ['span', theme.text.underline, 'Underline'],
];
const piece = (node) => {
  if (typeof node === 'string') return node;
  const { type, props } = node;
  if (type === 'br') return { br: true };
  if (type === 'code') return { code: props.children };
  if (type === 'span' && props.className === theme.link) {
    return typeof props.children === 'string' ? { web: props.children } : { link: props.children.map(piece) };
  }
  const [, , style] = STYLES.find(([tag, name]) => tag === type && name === props.className);
  return { style, children: props.children.map(piece) };
};

const LINES = [
  '', 'a', '- a', '* a', '+ a', '1. a', '12. a', '# a', '###### a', '####### a', '> a', '>a', '\\# a', '\\- a', '\\1. a',
  '1\\. a', '\\> a', '  - a', '  12\\. a', '\\\\- a', '#', '- ', '-- a', '+', 'text - a', '  # a', '\\[ ] a', '\\\\\\+ a',
];
const isOther = (l) => /^\s*(#{1,6}\s|>\s|[-*+]\s|\d+\.\s|\[[ xX]?\]\s)/.test(l);
const WORDS = [
  '', 'a', 'a==b', 'i++', '====', '+++', '=a=', '+a+', '=', '+', 'a\\=', '=\\=', '&#65;', '&#1234567;', '&# 1;', 'C++11 and C++14',
  '*a*', '`a`', 'नमस्ते==', '++a++',
];

// ── What the extension stores ───────────────────────────────────────────────

const note = (id, text, updatedAt) => ({ id, text, updatedAt });

/** ops: [verb, now, widget, id, text]. */
const stored = (ops) => {
  const widgetSettings = {};
  const gone = {};
  for (const [verb, at, widget, id, text] of ops) {
    const notes = widgetSettings[widget]?.notes ?? [];
    const index = notes.findIndex((n) => n.id === id);
    let after = notes;
    if (verb === 'save') {
      if (index < 0) after = [...notes, note(id, text, at)];
      else if (notes[index].text !== text) after = notes.map((n) => (n.id === id ? note(id, text, at) : n));
    } else if (verb === 'remove') {
      gone[id] = { note: notes[index], index };
      after = notes.filter((n) => n.id !== id);
    } else if (verb === 'restore') after = notes.toSpliced(gone[id].index, 0, gone[id].note);
    widgetSettings[widget] = { notes: after };
  }
  const state = { instances: [], widgetSettings };
  const { values, lists } = readLocal({ ls: { widget_instances: JSON.stringify({ state }) }, cl: {}, profile: null });
  return {
    values: Object.fromEntries(Object.entries(values).filter(([k]) => k.startsWith('n/'))),
    ids: Object.fromEntries(lists.filter((l) => l.at.startsWith('n/')).map((l) => [l.at, l.ids])),
  };
};

const save = (i, id, text, widget = 'notes') => ['save', T + i * 1000, widget, id, text];
const three = [save(0, 'a', 'one'), save(1, 'b', 'two'), save(2, 'c', 'three')];
const HISTORIES = [
  [],
  [save(0, 'a', 'one')],
  [save(0, 'a', 'Title\n\n- [ ] body  ')],
  [save(0, 'a', '')],
  [save(0, 'a', '  \n ')],
  [save(0, 'a', ''), save(1, 'a', 'now written')],
  [save(0, 'a', 'one'), save(1, 'a', '')],
  [save(0, 'a', 'one'), save(1, 'a', 'one')],
  three,
  [...three, save(5, 'a', 'ONE')],
  [...three, save(5, 'b', 'TWO'), save(6, 'a', 'ONE')],
  [...three, ['remove', T + 5000, 'notes', 'a']],
  [...three, ['remove', T + 5000, 'notes', 'b']],
  [...three, ['remove', T + 5000, 'notes', 'c']],
  [...three, ['remove', T + 5000, 'notes', 'a'], ['restore', T + 6000, 'notes', 'a']],
  [...three, ['remove', T + 5000, 'notes', 'b'], ['restore', T + 6000, 'notes', 'b']],
  [...three, ['remove', T + 5000, 'notes', 'b'], save(5.5, 'd', 'four'), ['restore', T + 6000, 'notes', 'b']],
  [...three, ['remove', T + 5000, 'notes', 'b'], save(5.5, 'a', 'ONE'), ['restore', T + 6000, 'notes', 'b']],
  [save(0, 'note_ab/c 1', 'odd id', 'notes_1798800000000_ab12')],
  [save(0, 'a', 'here'), save(1, 'a', 'there', 'notes_1798800000000_ab12')],
  [save(0, '0f8a-uuid', 'नमस्ते ✓\n**x**', 'my notes')],
  range(12).map((i) => save(i, `n${i}`, `note ${i}`)),
  [...range(5).map((i) => save(i, `n${i}`, `note ${i}`)), ['remove', T + 9000, 'notes', 'n2'], save(10, 'n0', 'first')],
  [save(0, 'a', 'x'.repeat(2000))],
  [save(0, 'a', 'line\r\nline')],
  [...three, ['remove', T + 5000, 'notes', 'a'], ['remove', T + 5100, 'notes', 'b'], ['remove', T + 5200, 'notes', 'c']],
];

const RAW_NOTES = [
  null, 'text', [], [''], ['a', 'b'], [{ text: 'no id' }], [{ id: 'x', text: 'y' }], [{ id: 'x', text: 'y', updatedAt: 5 }],
  [{ id: '', text: 'y', updatedAt: '5' }], [{ id: 'x' }], [{ id: 'x', text: 5 }], [null], [5], [['a']], [true, 'a'],
  ...range(12).map((i) => [`s${i}`, { id: `i${i}`, text: `t${i}`, updatedAt: T + i }]),
];

export default {
  splitNote: { fn: splitNote, cases: TEXTS.slice(0, 200).map((t) => ({ args: [t] })) },
  mergeNote: {
    fn: mergeNote,
    cases: TEXTS.slice(0, 100).map((t, i) => ({ args: [ONE_LINE[i], i % 4 ? t : ''] })),
  },
  countWords: { fn: countWords, cases: TEXTS.map((t) => ({ args: [t] })) },
  noteLabel: {
    fn: noteLabel,
    cases: [...TEXTS.slice(0, 200), `\n${'word  \n'.repeat(40)}`, `\n\n${'x'.repeat(200)}`].map((t) => ({ args: [t] })),
  },
  migrateNotes: {
    fn: (notes) => {
      let n = 0;
      crypto.randomUUID = () => `uuid-${n++}`;
      return migrateNotes(notes);
    },
    cases: RAW_NOTES.map((notes) => ({ args: [notes] })),
  },
  cleanAddress: { fn: cleanAddress, cases: ADDRESSES.map((a) => ({ args: [a] })) },
  isAddress: { fn: isAddress, cases: ADDRESSES.filter((a) => a !== null).map((a) => ({ args: [a] })) },
  addressesIn: { fn: addressesIn, cases: [...ADDRESSES.filter(Boolean), ...TEXTS].map((a) => ({ args: [a] })) },
  readable: { fn: readable, cases: TEXTS.map((t) => ({ args: [t] })) },
  plainText: { fn: plainText, cases: ONE_LINE.map((t) => ({ args: [readable(t)] })) },
  tidy: {
    fn: tidy,
    cases: [...TEXTS, ...TEXTS.map(readable), `a${HOLD}b`, `1${HOLD}. x`].map((t) => ({ args: [t] })),
  },
  escapeWords: {
    fn: (text, highlight, underline) => escapeWords(text, { highlight, underline }),
    cases: WORDS.flatMap((w, i) => [{ args: [w, i % 2 === 0, i % 3 === 0] }, { args: [w, i % 2 === 1, true] }]),
  },
  asText: { fn: (l) => asText(l, isOther), cases: LINES.map((l) => ({ args: [l] })) },
  renderInline: {
    fn: (t) => renderInline(t).map(piece),
    cases: [...STORED, ...ODD, ...ONE_LINE].flatMap((t) => [{ args: [t] }, { args: [readable(t)] }]),
  },
  parseBlocks: { fn: parseBlocks, cases: TEXTS.map((t) => ({ args: [t] })) },
  records: { fn: stored, cases: HISTORIES.map((ops) => ({ args: [ops] })) },
};
