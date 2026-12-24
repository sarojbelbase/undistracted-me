/** Page Watcher: a watch in words. Pure, the service worker uses it for alerts. */
import { kindOf } from './reading';
import { hostFromUrl, priceDelta } from './utils';
import { WATCHER_COPY } from './copy';

const ROW = WATCHER_COPY.row;

/** "$449.00" → "$449". Cents that say something stay. */
export const tidy = (text) => (text ?? '').replace(/(\d)[.,]00(?!\d)/g, '$1');

/** Words are quoted, or "was No slots" would read as one sentence. */
const was = (text) => (/\p{L}{3}/u.test(text) ? ROW.wasText(text) : ROW.was(text));

/** The last change. Older watches only kept the two values. */
export function lastChange(watch) {
  if (watch.history?.length) return watch.history[0];
  if (!watch.lastChangedAt || !watch.prevValue) return null;
  const type = priceDelta(watch.value, watch.prevValue) ? 'price' : 'text';
  return { at: watch.lastChangedAt, type, from: watch.prevValue, to: watch.value };
}

/**
 * One change in words.
 * @returns {{ now: string, was?: string, delta?: { dir: 'up'|'down', text: string } }}
 */
export function describeChange(change, watch) {
  const isWord = kindOf(watch) === 'word';
  const from = tidy(change.from);
  const to = tidy(change.to);
  switch (change.type) {
    case 'price': {
      const delta = priceDelta(change.to, change.from);
      return { now: to, was: ROW.was(from), delta: delta && { dir: delta.dir, text: ROW[delta.dir === 'down' ? 'less' : 'more'](delta.text) } };
    }
    case 'appeared':
      return { now: isWord ? ROW.wordCame(watch.word) : ROW.appeared(to) };
    case 'gone':
      return isWord ? { now: ROW.wordLeft(watch.word) } : { now: ROW.gone, was: from && was(from) };
    case 'new':
      return { now: ROW.fresh(to), was: change.more ? ROW.others(change.more) : undefined };
    default:
      if (!to) return { now: ROW.removed(from) };
      return { now: to, was: from && was(from) };
  }
}

/** Why the last check did not work. */
export function problemOf(error) {
  const { problem } = WATCHER_COPY;
  const code = Number(/^HTTP (\d+)/.exec(error ?? '')?.[1]);
  if (code === 404 || code === 410) return problem.gone;
  if (code >= 500) return problem.site;
  if (code || error === 'blocked') return problem.closed;
  return problem.reach;
}

/** What it is now, when nothing has changed yet. */
function describeNow(watch) {
  const kind = kindOf(watch);
  if (watch.signature == null) return watch.status === 'error' ? problemOf(watch.error) : ROW.waiting;
  if (kind === 'word') return watch.there ? ROW.wordThere(watch.word) : ROW.wordMissing(watch.word);
  if (kind === 'page') return watch.there === false ? ROW.empty : ROW.quiet;
  return watch.value && watch.value !== 'No match' ? tidy(watch.value) : ROW.missing;
}

/**
 * Everything a row says about a watch.
 * @returns {{ name: string, about: string, now: string, was?: string, delta?: object, isNew: boolean, at: number|null, note?: string }}
 *   `note` replaces the time: "Paused", "Not loading"
 */
export function describeWatch(watch) {
  const change = lastChange(watch);
  const words = change ? describeChange(change, watch) : { now: describeNow(watch) };
  const kind = kindOf(watch);
  const { about } = WATCHER_COPY;
  return {
    ...words,
    name: watch.title || hostFromUrl(watch.url),
    about: kind === 'part' ? watch.part || about.part : kind === 'word' ? about.word(watch.word) : about[kind],
    isNew: Boolean(watch.newChange),
    at: change?.at ?? null,
    note: !watch.enabled ? ROW.paused : watch.status === 'error' && watch.signature != null ? ROW.failing : undefined,
  };
}

/** The line of an alert: "$449, was $499". */
export function changeLine(watch) {
  const change = lastChange(watch);
  if (!change) return '';
  const { now, was } = describeChange(change, watch);
  return was ? `${now}, ${was}` : now;
}

/** Changes nobody has read yet, newest first. */
export const unread = (items) =>
  items.filter((w) => w.newChange).sort((a, b) => (b.lastChangedAt ?? 0) - (a.lastChangedAt ?? 0));
