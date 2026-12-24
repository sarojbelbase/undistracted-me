/**
 * The words live in the copy files, and they follow the voice rules.
 */
import { describe, expect, it } from 'vitest';

const FILES = import.meta.glob(
  [
    '../../../app/components/settings/copy/*.js',
    '../../../app/constants/copy.js',
    '../../../app/components/settings/routines/copy.js',
    '../../../app/components/settings/flows/copy.js',
    '../../../app/widgets/**/copy.js',
  ],
  { eager: true },
);

/** The screens that show those words. */
const SCREENS = import.meta.glob(
  ['../../../app/components/settings/**/*.jsx', '../../../app/widgets/*/Settings.jsx'],
  { eager: true, query: '?raw', import: 'default' },
);
/** A word typed straight into a prop instead of read from a copy file. */
const WRITTEN = /\b(label|title|description|hint|text|placeholder|aria-label|ariaLabel)=(["'])(?=[^"'\n]*\p{L})[^"'\n]*\2/gu;

// Rules start
/** Words that keep their capital inside a line. Add a new name here. */
const NAMES = [
  'Settings', 'Appearance', 'Retro', 'Solid', 'Gmail',
  'Accounts & data', 'Accounts', 'Undistracted Me', 'Focus Mode', 'Note Mode', 'Look Away', 'Page Watcher',
  'Claude Desktop', 'Google Calendar', 'Google Contacts', 'Google Drive', 'Google Tasks', 'Spotify Premium',
  'Spotify Free', 'Buy Me Momo', 'Google', 'Spotify', 'YouTube', 'SoundCloud', 'DuckDuckGo', 'Claude',
  'Cursor', 'Chrome', 'Firefox', 'GitHub', 'Facebook', 'Reddit', 'X', 'Apple', 'TSLA', 'NEPSE', 'Nepali',
  'Nepal', 'English', 'AD', 'BS', 'AM', 'PM', 'AI', 'MCP', 'OPML', 'Pocket', 'Pomodoro', 'Notch', 'Stocks',
  'More', 'DISABLE', 'Space', 'CSV', 'CSS', '°C', '°F', 'Flows', 'Routines',
];
const NAME = new RegExp(`(?<![\\p{L}\\p{N}])(${NAMES.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
/** A capital that starts no sentence and no quote. */
const STRAY_CAPITAL = /(?<!^|[.?!]\s+|[“"]\s*)(?<![\p{L}\p{N}])\p{Lu}/u;
const BANNED = /\b(canvas|dashboard|modules?|strips?|domains?|urls?|toggles?|enabled?|enables|disabled?|disables|activated?|activates|please|submit|invalid)\b|\be\.g\./i;

/** @returns {string[]} what is wrong with `text`, which sits under `path`. */
function problems(path, text) {
  const [parent, key] = ['', '', ...path].slice(-2);
  const fact = /(fact|warning)$/i.test(key);
  const hint = key === 'hint' || parent === 'hint';
  const label = [key, parent].some((k) => k === 'label' || k === 'title' || k === 'action');
  const note = parent === 'elsewhere'; // a sentence above the page, not a name
  const limit = (fact && 120) || (note && key === 'title' && 48) || (label && 24) || (hint && 60) || 80;
  const oneSentence = !/[.?!]\s/.test(text);
  const noStop = label || key === 'placeholder' || (hint && oneSentence);
  return [
    text.length > limit && `${text.length} characters, ${limit} at most`,
    noStop && /[^.]\.$/.test(text) && 'ends in a full stop',
    text.includes('\u2014') && 'has an em-dash',
    /,\s+(and|or)\b/i.test(text) && 'has a comma before "and" or "or"',
    BANNED.test(text.replaceAll('DISABLE', '')) && `uses "${BANNED.exec(text.replaceAll('DISABLE', ''))[0]}"`,
    STRAY_CAPITAL.test(text.replace(NAME, 'name')) && 'has a capital that is not a name',
  ].filter(Boolean);
}
// Rules end

/** Not words on screen: stored values, anchor ids and search words. */
const SKIP = new Set(['keywords', 'value', 'needs']);

/** `value` also names groups and lines of words, as in `params.value`. */
const skipped = (key, child) =>
  SKIP.has(key) && !(key === 'value' && ['object', 'function'].includes(typeof child));

/** A line that takes a name or a number, tried as one thing and as several. */
const sample = (line) => [line(1, 1, 1), line('it', 2, 2)];

/** Every [path, string] under `node`. */
function* strings(node, path) {
  if (typeof node === 'string') yield [path, node];
  else if (typeof node === 'function') for (const out of sample(node)) yield* strings(out, path);
  else if (node && typeof node === 'object') {
    for (const [key, child] of Object.entries(node)) {
      if (!skipped(key, child)) yield* strings(child, [...path, key]);
    }
  }
}

describe('settings words', () => {
  it('follow the voice rules', () => {
    const wrong = new Set();
    for (const [file, mod] of Object.entries(FILES)) {
      if (file.endsWith('/read.js')) continue; // code, not words
      for (const [name, value] of Object.entries(mod)) {
        if (name === 'COPY') continue; // index.js: every other file again
        for (const [path, text] of strings(value, [name])) {
          for (const problem of problems(path, text)) {
            wrong.add(`${file.replace('../../../', '')} ${path.join('.')}: ${problem}: "${text}"`);
          }
        }
      }
    }
    expect(Object.keys(FILES).length).toBeGreaterThan(10);
    expect([...wrong]).toEqual([]);
  });

  it('are not typed into the screens', () => {
    const typed = Object.entries(SCREENS).flatMap(([file, source]) =>
      [...source.matchAll(WRITTEN)].map((m) => `${file.replace('../../../', '')}: ${m[0]}`),
    );
    expect(Object.keys(SCREENS).length).toBeGreaterThan(30);
    expect(typed).toEqual([]);
  });

  it.each([
    [['rows', 'x', 'label'], 'A name that is far too long', '27 characters, 24 at most'],
    [['rows', 'x', 'label'], 'Done.', 'ends in a full stop'],
    [['rows', 'x', 'hint'], 'One sentence.', 'ends in a full stop'],
    [['rows', 'x', 'hint', 'free'], 'Widgets stay where you drop them and they never move again!', null],
    [['text', 'a'], 'Red, green, and blue', 'has a comma before "and" or "or"'],
    [['text', 'a'], 'Left \u2014 right', 'has an em-dash'],
    [['text', 'a'], 'Enable the widgets', 'uses "Enable"'],
    [['text', 'a'], 'Type DISABLE to stop', null],
    [['text', 'a'], 'Turn on the Dark Theme', 'has a capital that is not a name'],
    [['text', 'a'], 'Look Away is on. Turn on “Run on its own” in Focus Mode', null],
    [['text', 'aFact'], 'A fact about what is stored may run a long way past the eighty characters that any other line gets', null],
  ])('check %j "%s"', (path, text, problem) => {
    expect(problems(path, text)).toEqual(problem ? [problem] : []);
  });
});
