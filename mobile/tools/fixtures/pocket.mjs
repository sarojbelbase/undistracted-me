// Pocket: every function of app/widgets/pocket/utils.js on the cases a save, a list, a search
// and an import meet. Items are written out in full, so the output is the same object shape.
import {
  codeLikeness,
  isSingleHttpUrl,
  classifyKind,
  cleanUrl,
  cleanText,
  normalizeText,
  dedupeKey,
  findDuplicate,
  isIpOrLocalHost,
  nextFolderColor,
  groupByPage,
  formatSavedDate,
  middleEllipsis,
  detectLanguage,
  folderNameTaken,
  hostFromUrl,
  hostHueColor,
  searchItems,
  groupBySite,
  timeBucket,
  mergeStates,
  sanitizeImport,
} from '../../../app/widgets/pocket/utils.js';

const T = 1798800000000; // 2027-01-01 in Kathmandu
const DAY = 86400000;
const MIN = 60000;

const item = (id, o = {}) => ({
  id,
  kind: 'sentence',
  text: `text ${id}`,
  title: '',
  host: '',
  sourceUrl: '',
  favicon: '',
  folderIds: [],
  createdAt: T,
  updatedAt: T,
  deletedAt: null,
  ...o,
});

const folder = (id, o = {}) => ({
  id,
  name: `Folder ${id}`,
  color: 'blue',
  order: 0,
  createdAt: T,
  updatedAt: T,
  deletedAt: null,
  ...o,
});

const TEXTS = [
  'Hello there.',
  'https://example.com/a/b',
  'function add(a, b) {\n  return a + b;\n}',
  'const x = 1;',
  'import os\ndef main():\n    pass',
  '<div class="a">hi</div>',
  'One line of plain text that is a sentence.',
  '',
  '   ',
  'a\n\n\n\nb',
  'line one\r\nline two\r\n',
  'x => x * 2',
  '{"a": 1}',
  '#include <stdio.h>\nint main() {}',
  'public class Main {}',
  'a'.repeat(300),
  'word '.repeat(40).trim(),
  'Para one.\n\nPara two with more words in it.',
  'http://a.io',
  'ftp://files.example.com',
  'not a url at all',
  'https://example.com/x y',
  'https://',
  'let y = [1, 2];\nlet z = y.map(v => v * 3);',
  '  padded  ',
  '1. first\n2. second',
  'Just words, no code here.',
  'const a = 1\nconst b = 2\nconst c = 3',
  'class Foo:\n    x = 1',
  '<br/>',
];

const URLS = [
  'https://example.com/',
  'https://example.com/a?utm_source=x&b=2',
  'https://example.com/a?utm_source=x',
  'https://example.com/a?fbclid=abc',
  'https://example.com/a?gclid=1&mc_cid=2&igshid=3',
  'https://example.com/a?b=2&utm_medium=email&c=3',
  'https://example.com/a?q=news',
  'https://example.com/a#frag',
  'https://example.com/a?utm_a=1#top',
  'http://example.com',
  'https://Example.COM/Path',
  'https://example.com:443/x?utm_x=1',
  'https://example.com:8080/x?utm_x=1&y=2',
  'mailto:someone@example.com',
  'not a url',
  '',
  'https://example.com/a?keep=1&keep=2&utm_z=9',
  'https://example.com/?utm_source=a&utm_source=b',
  'https://example.com/search?q=one+two',
  'https://example.com/path/sub/page.html?ref=home',
  'https://example.com/?x=',
  'https://example.com/?=novalue',
  'https://example.com/?fbclid',
  'https://example.com/?a&utm_b',
  'https://example.com?utm_campaign=z',
  'https://sub.example.org/a/b/c?d=e&utm_f=g',
  'http://localhost:3000/?utm_x=1',
  'https://example.com/?id=42&gclid=xyz',
  'https://example.com/?igshid=1',
];

const FOLDER_SETS = [
  [],
  [folder('f1', { color: 'blue' })],
  [folder('f1', { color: 'blue' }), folder('f2', { color: 'mint' })],
  [folder('f1', { color: 'blue', deletedAt: T }), folder('f2', { color: 'mint' })],
  [folder('f1', { color: 'blue' }), folder('f2', { color: 'mint' }), folder('f3', { color: 'amber' }), folder('f4', { color: 'rose' }), folder('f5', { color: 'violet' })],
  [folder('f1', { color: 'slate' })],
  [folder('f1', { color: 'rose' }), folder('f2', { color: 'rose' })],
  [folder('a', { color: 'violet' }), folder('b', { color: 'blue', deletedAt: T - DAY })],
];

const ITEM_SETS = [
  [],
  [item('1')],
  [item('1', { kind: 'link', text: 'https://a.com/x', host: 'a.com', sourceUrl: 'https://a.com/x', title: 'A', updatedAt: T - 2 * DAY })],
  [
    item('1', { kind: 'link', text: 'https://a.com/x', host: 'a.com', sourceUrl: 'https://a.com/x', title: '', updatedAt: T - DAY }),
    item('2', { kind: 'sentence', text: 'Hello', updatedAt: T }),
    item('3', { kind: 'link', text: 'https://a.com/y', host: 'a.com', sourceUrl: 'https://a.com/y', title: 'Why', updatedAt: T - 3 * DAY }),
  ],
  [item('1', { deletedAt: T }), item('2', { text: 'live' })],
  [item('1', { kind: 'code', text: 'let a = 1;' }), item('2', { kind: 'code', text: 'let a = 1;', updatedAt: T + 1 })],
  [item('1', { folderIds: ['f1'] }), item('2', { folderIds: ['f1', 'f2'], host: 'b.org' })],
  [item('1', { text: 'Alpha Beta' }), item('2', { text: 'gamma', title: 'Delta Notes', host: 'x.io' })],
  [item('1', { host: 'a.com' }), item('2', { host: 'b.com', updatedAt: T + DAY }), item('3', { host: 'a.com', updatedAt: T + 2 * DAY })],
  [item('1', { host: 'a.com', deletedAt: T }), item('2', { host: 'a.com' })],
  [item('1', { text: 'Exam day' }), item('2', { text: 'Exam day', kind: 'paragraph' })],
];

const items = (list) => list.map((x) => ({ ...x }));

const fixtures = {};

// --- Kinds and text --------------------------------------------------------

fixtures.codeLikeness = {
  fn: codeLikeness,
  cases: TEXTS.map((t) => ({ args: [t] })).concat([
    { args: ['a;b'] }, { args: ['{}'] }, { args: ['x\n  y'] }, { args: ['x\n\ty'] }, { args: ['x\n y'] },
    { args: ['function f() { return 1; }'] }, { args: ['const x = 1; let y = 2;'] }, { args: ['</p>'] },
    { args: ['class'] }, { args: ['import x'] }, { args: ['a => b'] }, { args: ['def f'] }, { args: ['var'] },
  ]),
};

fixtures.isSingleHttpUrl = {
  fn: isSingleHttpUrl,
  cases: TEXTS.concat(URLS).map((t) => ({ args: [t] })),
};

const CONTEXTS = [{}, { fromLink: true }, { fromPage: true }, { codeContext: true }];
fixtures.classifyKind = {
  fn: classifyKind,
  cases: TEXTS.slice(0, 16).flatMap((t, i) => [{ args: [t, CONTEXTS[i % 4]] }, { args: [t, {}] }]),
};

fixtures.cleanUrl = {
  fn: cleanUrl,
  cases: URLS.map((u) => ({ args: [u] })),
};

fixtures.cleanText = {
  fn: cleanText,
  cases: TEXTS.map((t) => ({ args: [t] })).concat([{ args: ['a'.repeat(20000) + 'b'] }, { args: ['x'.repeat(20000)] }]),
};

fixtures.normalizeText = {
  fn: normalizeText,
  cases: TEXTS.map((t) => ({ args: [t] })),
};

fixtures.dedupeKey = {
  fn: dedupeKey,
  cases: TEXTS.slice(0, 26).map((t, i) => ({ args: [item(String(i), { kind: ['link', 'sentence', 'paragraph', 'code'][i % 4], text: t })] })),
};

fixtures.findDuplicate = {
  fn: findDuplicate,
  cases: ITEM_SETS.flatMap((set) => [
    { args: [items(set), item('n', { text: 'text 1' })] },
    { args: [items(set), item('n', { text: 'Exam day', kind: 'sentence' })] },
  ]).concat([
    { args: [items([item('1', { text: 'dup', deletedAt: T })]), item('n', { text: 'dup' })] },
    { args: [items([item('1', { text: 'dup' }), item('2', { text: 'dup', kind: 'code' })]), item('n', { text: 'dup', kind: 'code' })] },
    { args: [items([item('1', { text: 'dup' })]), item('n', { text: '  dup  ' })] },
  ]),
};

// --- Hosts, colors and names -----------------------------------------------

const HOSTS = [
  '', '   ', 'localhost', '127.0.0.1', '::1', '0.0.0.0', '192.168.1.10', 'example.com', 'a.io',
  '10.0.0.1', '1.2.3', 'localhost.localdomain', ' localhost ', '999.1.1.1', 'www.example.com',
  'sub.example.org', 'LOCALHOST', '8.8.8.8', 'example', '1.1.1.1.1', 'xn--80ak6aa92e.com', '0.0.0',
  'github.com', 'x', '255.255.255.255', 'a.b.c.d',
];
fixtures.isIpOrLocalHost = { fn: isIpOrLocalHost, cases: HOSTS.map((h) => ({ args: [h] })) };

const COLORS = ['slate', 'blue', 'mint', 'amber', 'rose', 'violet'];
const colorRuns = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => ({
  args: [Array.from({ length: n % 7 }, (_, i) => folder(`k${i}`, { color: COLORS[(i * n) % 6], deletedAt: i === n % 3 ? T : null }))],
}));

fixtures.nextFolderColor = {
  fn: nextFolderColor,
  cases: FOLDER_SETS.map((f) => ({ args: [f] })).concat(colorRuns).concat([
    { args: [[folder('a', { color: 'blue' }), folder('b', { color: 'mint' }), folder('c', { color: 'amber' }), folder('d', { color: 'rose' }), folder('e', { color: 'violet' }), folder('f', { color: 'blue' })]] },
    { args: [[folder('a', { color: 'blue' }), folder('b', { color: 'blue', deletedAt: T })]] },
    { args: [[folder('a', { color: 'mint', deletedAt: T })]] },
    { args: [[folder('a', { color: 'blue' }), folder('b', { color: 'mint' }), folder('c', { color: 'amber' }), folder('d', { color: 'rose' }), folder('e', { color: 'violet' })]] },
    { args: [[folder('a', { color: 'blue' }), folder('b', { color: 'mint' }), folder('c', { color: 'amber' }), folder('d', { color: 'rose' }), folder('e', { color: 'violet' }), folder('f', { color: 'blue' }), folder('g', { color: 'mint' })]] },
    { args: [[folder('a', { color: 'mint' }), folder('b', { color: 'amber' })]] },
  ]),
};

fixtures.folderNameTaken = {
  fn: folderNameTaken,
  cases: [
    { args: [FOLDER_SETS[2], 'Folder f1'] },
    { args: [FOLDER_SETS[2], 'folder F1'] },
    { args: [FOLDER_SETS[2], '  FOLDER F2  '] },
    { args: [FOLDER_SETS[2], ''] },
    { args: [FOLDER_SETS[2], '   '] },
    { args: [FOLDER_SETS[2], 'Folder f1', 'f1'] },
    { args: [FOLDER_SETS[2], 'Folder f1', 'f2'] },
    { args: [[], 'anything'] },
    { args: [[folder('a', { name: 'Work', deletedAt: T })], 'work'] },
    { args: [[folder('a', { name: 'Work' })], 'work'] },
    { args: [[folder('a', { name: 'Work' })], 'Working'] },
    { args: [[folder('a', { name: 'Work' })], 'Wor'] },
    { args: [[folder('a', { name: 'Ideas' }), folder('b', { name: 'Books' })], 'books'] },
    { args: [[folder('a', { name: 'Ideas' })], 'Ideas', 'a'] },
    { args: [[folder('a', { name: 'Ideas' }), folder('b', { name: 'ideas' })], 'IDEAS', 'a'] },
    { args: [[folder('a', { name: 'Ideas' })], 'ideas', 'b'] },
    { args: [[folder('a', { name: 'नेपाली' })], 'नेपाली'] },
    { args: [[folder('a', { name: 'नेपाली' })], 'नेपाल'] },
    { args: [[folder('a', { name: 'Home' })], null] },
    { args: [[folder('a', { name: 'Home' })], 'Home', null] },
    { args: [[folder('a', { name: 'Home' })], 'home', undefined] },
    { args: [[folder('a', { name: 'Home' }), folder('b', { name: 'Home', deletedAt: T })], 'home', 'a'] },
    { args: [[folder('a', { name: 'x' })], 'x'] },
    { args: [[folder('a', { name: 'Trip 2027' })], 'trip 2027'] },
    { args: [[folder('a', { name: 'Trip' })], 'Trip 2027'] },
    { args: [[folder('a', { name: 'Reading list' })], 'reading list'] },
  ],
};

const URL_HOSTS = [
  'https://www.Example.com/path', 'example.com/a', 'www.site.org', 'http://localhost:8080/x',
  '', 'https://', 'https://sub.Domain.example.org:443/', 'http://192.168.1.1/', 'https://a.io?x=1',
  'https://www.www.example.com', 'http://example.com#frag', 'example.com', 'WWW.UPPER.COM',
  'https://user@example.com/', 'https://example.com:8443/path?q=1', 'www.', 'https://www.news.ycombinator.com/item?id=1',
  'httpbin.org', 'https://a.b.c.d.e/', 'https://xn--80ak6aa92e.com/', 'github.com/user/repo',
  'https://www.example.co.uk', 'www.example.com:80', 'http://EXAMPLE.org', 'https://1.2.3.4/x', 'https://[::1]:8080/',
];
fixtures.hostFromUrl = { fn: hostFromUrl, cases: URL_HOSTS.map((u) => ({ args: [u] })) };

fixtures.hostHueColor = {
  fn: hostHueColor,
  cases: ['', 'a', 'example.com', 'github.com', 'www.example.com', 'localhost', 'x.io', 'a.b.c', 'wikipedia.org', 'news.ycombinator.com',
    'AAAA', 'zzzzzzzzzzzzzzzzzzzzzz', '1', '12', '123', '1234', 'mail.google.com', 'docs.google.com', 'rust-lang.org', 'npmjs.com',
    'kotlinlang.org', 'developer.android.com', 'undistracted.me', 'nepalsamvat.gov.np', 'b'].map((s) => ({ args: [s] })),
};

// --- Items -----------------------------------------------------------------

fixtures.searchItems = {
  fn: searchItems,
  cases: [
    ...ITEM_SETS.flatMap((set, i) => [
      { args: [items(set), [folder('f1', { name: 'Reading' })], ''] },
      { args: [items(set), [folder('f1', { name: 'Reading' })], 'text'] },
    ]),
    { args: [items(ITEM_SETS[3]), [], 'A.COM'] },
    { args: [items(ITEM_SETS[8]), [], 'a.com'] },
    { args: [items([item('1', { folderIds: ['f1'] }), item('2')]), [folder('f1', { name: 'Reading' })], 'reading'] },
    { args: [items([item('1', { folderIds: ['f1'] })]), [folder('f1', { name: 'Reading', deletedAt: T })], 'reading'] },
    { args: [items([item('1', { text: 'नेपाली शब्द' }), item('2', { text: 'english' })]), [], 'शब्द'] },
    { args: [items([item('1', { title: 'Why Kotlin' })]), [], 'why kotlin'] },
    { args: [items([item('1', { text: 'a b' })]), [], 'a b'] },
    { args: [items([item('1', { text: 'a b' })]), [], 'a  b'] },
    { args: [items([item('1', { text: 'x' })]), [], '   '] },
    { args: [items([item('1', { text: 'x' })]), [], null] },
    { args: [items([item('1', { host: 'github.com' })]), [], 'github'] },
    { args: [items([item('1', { text: 'Plan', folderIds: ['f9'] })]), [folder('f1')], 'folder f1'] },
    { args: [[], [], 'anything'] },
    { args: [items([item('1', { text: 'zz', deletedAt: T })]), [], 'zz'] },
    { args: [items(ITEM_SETS[3]), [], 'text'] },
    { args: [items(ITEM_SETS[3]), [], 'ac'] },
    { args: [items(ITEM_SETS[4]), [folder('f1')], 'let'] },
    { args: [items(ITEM_SETS[6]), [folder('f1')], 'gamma'] },
    { args: [items(ITEM_SETS[6]), [folder('f1')], 'delta notes'] },
    { args: [items(ITEM_SETS[7]), [], 'b.com'] },
    { args: [items(ITEM_SETS[9]), [], 'exam'] },
    { args: [items(ITEM_SETS[5]), [], 'ts'] },
    { args: [items(ITEM_SETS[2]), [], 'https'] },
  ],
};

fixtures.groupByPage = {
  fn: groupByPage,
  cases: ITEM_SETS.map((set) => ({ args: [items(set)] })).concat([
    { args: [items([item('1', { sourceUrl: 'https://a.com/x', title: '' }), item('2', { sourceUrl: 'https://a.com/x', title: 'Later title', updatedAt: T - DAY })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/x', title: 'First', updatedAt: T }), item('2', { sourceUrl: 'https://a.com/x', title: 'Second', updatedAt: T + 5 })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/x', deletedAt: T }), item('2', { sourceUrl: 'https://a.com/x', deletedAt: 0 })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/x', deletedAt: 0 }), item('2', { sourceUrl: 'https://b.com/', deletedAt: 0 })])] },
    { args: [items([item('1', { sourceUrl: 'https://b.com/', updatedAt: T - 9 }), item('2', { sourceUrl: 'https://a.com/', updatedAt: T - 1 }), item('3', { updatedAt: T })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/', updatedAt: 5 }), item('2', { sourceUrl: 'https://b.com/', updatedAt: 9 }), item('3', { sourceUrl: 'https://a.com/', updatedAt: 7 })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/', updatedAt: 5 }), item('2', { sourceUrl: 'https://a.com/', updatedAt: 9 })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/' }), item('2', { sourceUrl: '' })])] },
    { args: [items([item('1', { sourceUrl: '' }), item('2', { sourceUrl: '' })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/', title: 'A' }), item('2', { sourceUrl: 'https://a.com/', title: 'B', updatedAt: T + 1 })])] },
    { args: [items([item('1', { sourceUrl: 'https://c.com/' }), item('2', { sourceUrl: 'https://d.com/' }), item('3', { sourceUrl: 'https://e.com/' })])] },
    { args: [items([item('1', { sourceUrl: 'https://c.com/', updatedAt: 1 }), item('2', { sourceUrl: 'https://d.com/', updatedAt: 1 })])] },
    { args: [[]] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/', updatedAt: 2 }), item('2', { updatedAt: 10 })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/x', updatedAt: 3 })])] },
    { args: [items([item('1', { sourceUrl: 'https://a.com/', deletedAt: T }), item('2', { sourceUrl: 'https://b.com/', updatedAt: 4 })])] },
  ]),
};

fixtures.groupBySite = {
  fn: groupBySite,
  cases: ITEM_SETS.map((set) => ({ args: [items(set)] })).concat([
    { args: [items([item('1', { host: 'a.com', updatedAt: 1 }), item('2', { host: 'b.com', updatedAt: 2 }), item('3', { host: 'a.com', updatedAt: 3 })])] },
    { args: [items([item('1', { host: '', updatedAt: 1 }), item('2', { host: 'a.com', updatedAt: 2 })])] },
    { args: [items([item('1', { host: 'a.com', deletedAt: 1 }), item('2', { host: 'a.com', updatedAt: 2 })])] },
    { args: [items([item('1', { host: 'a.com', deletedAt: 1 })])] },
    { args: [items([item('1', { host: 'x.io', updatedAt: 5 }), item('2', { host: 'y.io', updatedAt: 5 })])] },
    { args: [items([item('1', { host: 'x.io', updatedAt: 5 }), item('2', { host: 'x.io', updatedAt: 7 }), item('3', { host: 'x.io', updatedAt: 6 })])] },
    { args: [items([item('1', { host: 'github.com', updatedAt: 9 }), item('2', { host: 'github.com', updatedAt: 1 })])] },
    { args: [items([item('1', { host: 'k.org', updatedAt: T }), item('2', { host: 'l.org', updatedAt: T - DAY })])] },
    { args: [items([item('1', { host: 'm.org', updatedAt: T }), item('2', { host: 'n.org', updatedAt: T + DAY })])] },
    { args: [items([item('1', { host: 'o.org' }), item('2', { host: 'p.org' }), item('3', { host: 'q.org' }), item('4', { host: 'o.org' })])] },
    { args: [items([item('1', { host: 'ü.com', updatedAt: 2 }), item('2', { host: 'z.com', updatedAt: 1 })])] },
    { args: [items([item('1', { host: 'a.com' })]).concat([item('2', { host: 'a.com', deletedAt: 0 })])] },
    { args: [items([item('1', { host: 'a.com', updatedAt: 0 }), item('2', { host: 'b.com', updatedAt: 0 })])] },
    { args: [items([item('1', { host: 'a.com', updatedAt: 0 }), item('2', { host: 'a.com', updatedAt: 0 })])] },
    { args: [items([item('1', { host: 'b.net', updatedAt: 30 }), item('2', { host: 'a.net', updatedAt: 40 })])] },
    { args: [[]] },
  ]),
};

fixtures.timeBucket = {
  fn: timeBucket,
  cases: [
    { args: [T] }, { args: [T - 1] }, { args: [T - 5 * MIN] }, { args: [T - 12 * 3600000] },
    { args: [T - DAY] }, { args: [T - DAY - 1] }, { args: [T - 2 * DAY] }, { args: [T - 6 * DAY] },
    { args: [T - 7 * DAY] }, { args: [T - 30 * DAY] }, { args: [T + DAY] }, { args: [T + 5 * MIN] },
    { args: [T - 1000 * DAY] },
    { args: [T + 23 * 3600000 + 59 * MIN], zone: 'Asia/Kathmandu' },
    { args: [T + 1], zone: 'Asia/Kathmandu', now: T + 3600000 * 23 },
    { args: [T - 1], zone: 'Asia/Kathmandu', now: T + 2 * 3600000 },
    { args: [T - 3600000 * 20], zone: 'America/New_York', now: T + 3600000 * 2 },
    { args: [T + 3600000 * 12], zone: 'America/New_York', now: T + 3600000 * 30 },
    { args: [T - DAY], zone: 'Pacific/Auckland', now: T + 1000 },
    { args: [0] }, { args: [T], now: 0 },
    { args: [T - 3 * DAY], now: T + 10 * DAY },
    { args: [T - 2 * DAY + 3600000 * 5], zone: 'America/New_York', now: T + 6 * 3600000 },
    { args: [T - 8 * DAY], zone: 'Asia/Kathmandu', now: T + 7 * 3600000 * 24 - 60000 },
    { args: [T - 6 * DAY], zone: 'Europe/London', now: T + 60000 },
  ].map((c) => ({ now: T, zone: 'Asia/Kathmandu', ...c })),
};

fixtures.formatSavedDate = {
  fn: formatSavedDate,
  cases: [
    { args: [T] }, { args: [T + 9 * 60000 + 12 * 60000] }, { args: [T + 3600000 * 3] }, { args: [T - 1] },
    { args: [T + 1] }, { args: [0] }, { args: [T + 30 * DAY] }, { args: [T - 400 * DAY] },
    { args: [T + 23 * 3600000 + 59 * MIN] }, { args: [T + 7 * 3600000 + 5 * MIN] },
    { args: [T], zone: 'America/New_York' }, { args: [T + 12 * 3600000], zone: 'America/New_York' },
    { args: [T], zone: 'Pacific/Auckland' }, { args: [T + 6 * 3600000], zone: 'Pacific/Auckland' },
    { args: [T + 45 * DAY] }, { args: [T + 200 * DAY] }, { args: [T + 200 * DAY + 3600000 * 11] },
    { args: [1782864000000] }, { args: [1767225600000] }, { args: [1767225599000] },
    { args: [1769904000000] }, { args: [1772323200000] }, { args: [1798761599000] },
    { args: [1798761600000] }, { args: [1798788000000], zone: 'Asia/Kathmandu' },
  ],
};

fixtures.middleEllipsis = {
  fn: middleEllipsis,
  cases: [
    { args: ['short'] }, { args: [''] }, { args: ['a'.repeat(40)] }, { args: ['a'.repeat(41)] },
    { args: ['https://example.com/a/very/long/path/that/keeps/going/and/going.html'] },
    { args: ['https://example.com/a/very/long/path/that/keeps/going/and/going.html', 20] },
    { args: ['abcdefghij', 5] }, { args: ['abcdefghij', 2] }, { args: ['abcdefghij', 1] }, { args: ['abcdefghij', 3] },
    { args: ['abcdefghij', 10] }, { args: ['abcdefghijk', 10] }, { args: ['नेपाली शब्दको लामो वाक्य जो धेरै लामो छ'] },
    { args: ['नेपाली शब्दको लामो वाक्य जो धेरै लामो छ', 10] }, { args: [null] }, { args: [null, 5] },
    { args: ['x'.repeat(100), 7] }, { args: ['one two three four five six seven eight nine ten eleven twelve', 30] },
    { args: ['hello', 0] }, { args: ['hello', 4] }, { args: ['hello', 5] }, { args: ['hello', 6] },
    { args: ['www.example.com/some/path', 12] }, { args: ['ab', 40] }, { args: ['abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKL', 41] },
    { args: ['a.b.c.d.e.f.g.h.i.j.k.l.m.n.o.p.q.r.s.t.u.v.w.x.y.z', 9] },
  ],
};

const CODE_SAMPLES = [
  'let a = 1;', 'const x = () => 2;', 'var y = 3', 'function f() {}', '<html><body>x</body></html>', '<?xml version="1.0"?>',
  '{"name": "x", "n": [1, 2]}', '[1, 2, 3]', '#include <vector>\nint main() {}', 'using namespace std;', 'int main() { return 0; }',
  'def run():\n    pass', 'class Dog:\n    pass', 'package com.example;\npublic class A {}', 'public class Main {}',
  'import React from "react";\nexport default App;', 'export const a = 1;', 'hello world in plain english', 'Plain text only.',
  '', 'var', 'just a note with the word function in it', 'Let me think about it.', '{ not json but has braces',
  'SELECT * FROM t;',
];
fixtures.detectLanguage = { fn: detectLanguage, cases: CODE_SAMPLES.map((t) => ({ args: [t] })) };

// --- Merge, import ----------------------------------------------------------

const LOCAL = {
  items: [item('1', { updatedAt: T - DAY, text: 'old' }), item('2', { updatedAt: T, text: 'two' })],
  folders: [folder('f1', { order: 2 }), folder('f2', { order: 1 })],
};
const REMOTE = {
  items: [item('1', { updatedAt: T, text: 'newer' }), item('3', { updatedAt: T - 2 * DAY, text: 'three' })],
  folders: [folder('f1', { order: 2, name: 'Renamed', updatedAt: T + 1 }), folder('f3', { order: 0 })],
};

fixtures.mergeStates = {
  fn: mergeStates,
  cases: [
    { args: [LOCAL, REMOTE] },
    { args: [REMOTE, LOCAL] },
    { args: [LOCAL, null] },
    { args: [null, REMOTE] },
    { args: [null, null] },
    { args: [{ items: [], folders: [] }, { items: [], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T, deletedAt: null })], folders: [] }, { items: [item('1', { updatedAt: T, deletedAt: T })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T, deletedAt: T })], folders: [] }, { items: [item('1', { updatedAt: T, deletedAt: null })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T - 31 * DAY, deletedAt: T - 31 * DAY })], folders: [] }, { items: [], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T - 29 * DAY, deletedAt: T - 29 * DAY })], folders: [] }, { items: [], folders: [] }] },
    { args: [{ items: [], folders: [folder('f1', { deletedAt: T - 40 * DAY, updatedAt: T - 40 * DAY })] }, { items: [], folders: [] }] },
    { args: [{ items: [item('1', { folderIds: ['f1', 'f2'] })], folders: [folder('f1')] }, { items: [], folders: [folder('f2', { deletedAt: T })] }] },
    { args: [{ items: [item('1', { folderIds: ['f1'] })], folders: [folder('f1', { deletedAt: T, updatedAt: T + 5 })] }, { items: [], folders: [] }] },
    { args: [{ items: [item('1', { folderIds: ['f1'] })], folders: [folder('f1')] }, { items: [item('1', { folderIds: ['f1'] })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T, text: 'a' })], folders: [] }, { items: [item('1', { updatedAt: T, text: 'b' })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T, text: 'a' })], folders: [] }, { items: [item('1', { updatedAt: T + 1, text: 'b' })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: 0 })], folders: [] }, { items: [item('1', { updatedAt: 0, deletedAt: 0 })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: 5 }), item('2', { updatedAt: 9 }), item('3', { updatedAt: 7 })], folders: [] }, { items: [], folders: [] }] },
    { args: [{ items: [], folders: [folder('a', { order: 3 }), folder('b', { order: 1 }), folder('c', { order: 2 })] }, { items: [], folders: [] }] },
    { args: [{ items: [], folders: [folder('a', { order: 0 }), folder('b', { order: 0 })] }, { items: [], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T })], folders: [] }, { items: [item('2', { updatedAt: T })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T - 40 * DAY, deletedAt: null })], folders: [] }, { items: [item('1', { updatedAt: T - 40 * DAY, deletedAt: null })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T, deletedAt: T })], folders: [] }, { items: [item('1', { updatedAt: T, deletedAt: T })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: T - 1000 * DAY, deletedAt: null })], folders: [folder('f9', { deletedAt: T - 1000 * DAY, updatedAt: T - 1000 * DAY })] }, { items: [], folders: [] }] },
    { args: [{ items: [item('x', { text: 'ü' }), item('y', { text: 'ñ' })], folders: [] }, { items: [item('x', { updatedAt: T + 1, text: 'x2' })], folders: [] }] },
    { args: [{ items: [item('1', { updatedAt: 50, kindLocked: true })], folders: [] }, { items: [item('1', { updatedAt: 40 })], folders: [] }] },
  ],
};

const RAW_ITEM = {
  id: 'p1', kind: 'link', text: 'https://a.com/x', title: 'A', host: 'a.com', sourceUrl: 'https://a.com/x',
  favicon: 'https://a.com/f.ico', folderIds: ['f1', 7, 'f2'], createdAt: T, updatedAt: T + 5, deletedAt: null,
};
const RAW_FOLDER = { id: 'f1', name: 'Reading', color: 'mint', order: 2, createdAt: T, updatedAt: T, deletedAt: null };

fixtures.sanitizeImport = {
  fn: sanitizeImport,
  cases: [
    { args: [{ schema: 1, items: [RAW_ITEM], folders: [RAW_FOLDER], updatedAt: T }] },
    { args: [null] }, { args: [42] }, { args: ['text'] }, { args: [{}] }, { args: [{ items: 'no', folders: 'no' }] },
    { args: [{ items: [null, 5, 'x', [], { id: 'p2', kind: 'link', text: 'x' }] }] },
    { args: [{ items: [{ ...RAW_ITEM, kind: 'word' }] }] },
    { args: [{ items: [{ ...RAW_ITEM, kind: 'paragraph' }] }] },
    { args: [{ items: [{ ...RAW_ITEM, id: 12 }] }] },
    { args: [{ items: [{ ...RAW_ITEM, text: 42 }] }] },
    { args: [{ items: [{ ...RAW_ITEM, text: 'a'.repeat(20005) }] }] },
    { args: [{ items: [{ ...RAW_ITEM, title: 9, host: null, sourceUrl: undefined, favicon: false }] }] },
    { args: [{ items: [{ ...RAW_ITEM, createdAt: '1798800000000', updatedAt: 'nope' }] }] },
    { args: [{ items: [{ ...RAW_ITEM, createdAt: 0, updatedAt: null }] }] },
    { args: [{ items: [{ ...RAW_ITEM, deletedAt: T }] }] },
    { args: [{ items: [{ ...RAW_ITEM, deletedAt: '1798800000000' }] }] },
    { args: [{ items: [{ ...RAW_ITEM, folderIds: 'f1' }] }] },
    { args: [{ items: [{ ...RAW_ITEM, folderIds: [] }] }] },
    { args: [{ folders: [{ ...RAW_FOLDER, name: 'N'.repeat(30) }] }] },
    { args: [{ folders: [{ ...RAW_FOLDER, color: 9 }] }] },
    { args: [{ folders: [{ ...RAW_FOLDER, order: 'x', createdAt: null }] }] },
    { args: [{ folders: [{ id: 'f2', name: 'Only name' }] }] },
    { args: [{ folders: [{ id: 5, name: 'bad id' }, { id: 'f3' }, null] }] },
    { args: [{ folders: [{ ...RAW_FOLDER, deletedAt: T }] }] },
    { args: [{ items: [RAW_ITEM, { ...RAW_ITEM, id: 'p9', kind: 'code', text: 'let a = 1;' }], folders: [RAW_FOLDER] }] },
    { args: [{ items: [{ ...RAW_ITEM, kind: 'link', text: 'https://a.com/z' }, { ...RAW_ITEM, kind: 'sentence' }] }] },
    { args: [{ items: [{ id: 'p3', kind: 'sentence', text: 'no dates' }] }] },
    { args: [{ items: [{ id: 'p4', kind: 'sentence', text: 'zero', createdAt: '', updatedAt: 0 }] }] },
  ],
};

export default fixtures;
