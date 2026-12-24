/**
 * Settings search: the index and the matcher.
 *
 * Loaded on demand, when the search field is first hovered, focused or typed in
 * (SettingsSearch.jsx), so it adds nothing to opening Settings. Plain word
 * matching over about 90 entries: no fuzzy library, no index to keep in memory
 * beyond the words themselves.
 *
 * There is nothing to add here for a new setting. Every row in the copy files
 * (copy/index.js) becomes an entry, under the id of its `data-setting` anchor,
 * and a tab with search words of its own gets one too.
 *
 * tests/unit/settings/searchIndex.test.jsx renders every tab and fails when a
 * row on screen and its entry drift apart, in either direction.
 */
import { COPY } from './copy';
import { hintOf } from './copy/read';
import { SETTINGS_TABS } from './settingsTabs';

/** @returns {string[]} the lowercase words of `text`. */
const words = (text) => (text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

const optionWords = (row) => (row.options ?? []).map((o) => o.label).join(', ');

/**
 * Second line of a result: the row's own hint, else its options, else the tab. A
 * whole tab that needs the extension says that first (`elsewhere` has a title there).
 */
const secondLine = (row, tab) => {
  const line = hintOf(row);
  return line?.title ?? (line || optionWords(row) || tab.label);
};

const entry = (tab, id, row) => {
  const line = secondLine(row, tab);
  return {
    key: `${tab.id}:${id ?? ''}`,
    id,
    tab: tab.id,
    tabLabel: tab.label,
    label: row.label,
    description: line,
    fallback: row.needs ?? null,
    // Strongest field first; the number is what a word found there is worth. A
    // tab's own entry counts like a tab name, so it stays behind the setting
    // that was meant ("focus mode background") unless the tab is all you typed.
    fields: [
      [id ? 8 : 3, words(row.label)],
      [5, words(row.keywords)],
      [3, words(tab.label)],
      [1, words(`${line} ${optionWords(row)}`)],
    ],
  };
};

/** One entry per row, after one for the tab when it has search words. */
export const buildIndex = (copy = COPY, tabs = SETTINGS_TABS) =>
  tabs.flatMap((tab) => {
    const { tab: own, rows = {} } = copy[tab.id];
    return [
      ...(own.keywords ? [entry(tab, null, own)] : []),
      ...Object.entries(rows).map(([id, row]) => entry(tab, id, row)),
    ];
  });

export const SETTINGS_INDEX = buildIndex();

// Words that say "I want to change something" and nothing about what. Dropped
// only when the full query finds nothing, so "turn off notifications" works and
// a setting that really is called "Set up" still matches first.
const NOISE = new Set([
  'a', 'the', 'my', 'to', 'how', 'do', 'i', 'can', 'is', 'where', 'turn', 'on', 'off',
  'change', 'set', 'setting', 'settings', 'enable', 'disable', 'show', 'hide', 'stop', 'make', 'use',
]);

/** A typed word matches the start of a word, or its singular ("photos"). */
const hits = (word, token) =>
  word.startsWith(token) || (token.length > 3 && token.endsWith('s') && word === token.slice(0, -1));

const scoreToken = (fields, token) => {
  for (const [weight, list] of fields) {
    if (list.includes(token)) return weight + 1;
    if (list.some((word) => hits(word, token))) return weight;
  }
  return 0;
};

const rank = (index, tokens) => {
  const phrase = tokens.join(' ');
  const found = [];
  for (const entry of index) {
    let score = 0;
    for (const token of tokens) {
      const points = scoreToken(entry.fields, token);
      if (points === 0) { score = 0; break; }
      score += points;
    }
    if (score === 0) continue;
    const name = entry.fields[0][1].join(' ');
    if (name.startsWith(phrase)) {
      score += name === phrase ? 40 : 20;
      // The start of a tab's name means the tab, not a row that shares the word
      // (AI access has a "Profiles" group too).
      if (!entry.id) score += 10;
    }
    found.push({ entry, score });
  }
  // Array sort is stable: equal scores keep the order of the tabs and rows.
  return found.sort((a, b) => b.score - a.score).map((f) => f.entry);
};

/**
 * Every setting that matches all the words of `query`, best first.
 *
 * @param {string} query
 * @param {ReturnType<typeof buildIndex>} [index]
 */
export function searchSettings(query, index = SETTINGS_INDEX) {
  const tokens = words(query);
  if (tokens.length === 0) return [];
  const found = rank(index, tokens);
  if (found.length > 0) return found;
  const meaningful = tokens.filter((t) => !NOISE.has(t));
  if (meaningful.length === 0 || meaningful.length === tokens.length) return [];
  return rank(index, meaningful);
}
