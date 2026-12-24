/**
 * Page Watcher: what a page says about a watch, and what changed since last time.
 *
 * Pure: the service worker, an open tab and the "Watch a page" dialog all read a
 * page through here, so what the dialog shows is what the checks compare.
 *
 * Four things can be watched:
 *   price  the price on the page
 *   word   a word or sentence that comes or goes
 *   page   anything new that is written on it
 *   part   one part, picked on the page (a CSS selector)
 */
import {
  applyRegex, cleanTitle, elementText, extractFirstPrice, extractPrice, extractTitle, hashText,
  hostFromUrl, normalizeText, priceDelta, textBlocks, truncate,
} from "./utils";

export const KINDS = Object.freeze(["price", "word", "page", "part"]);

const MAX_VALUE = 200;
/** A longer part is kept whole up to here, to say later which words changed. */
const MAX_TEXT = 4000;
const MAX_HISTORY = 10;
/** New text that goes and comes back within this many checks is rotation, not news. */
const REMEMBER_CHECKS = 3;
const MAX_BLOCKS = 1500;

/** Reading one part of a page needs DOMParser, which Chrome's worker does not have. */
export const needsTab = (watch) => Boolean(watch.selector);

/** What kind a watch is. Older ones do not say; `html` settles those that never ran. */
export function kindOf(watch, html) {
  if (KINDS.includes(watch.kind)) return watch.kind;
  if (watch.selector || watch.regex) return "part";
  if (watch.value) return extractFirstPrice(watch.value) ? "price" : "page";
  return html && extractPrice(html) ? "price" : "page";
}

// ─── Reading ─────────────────────────────────────────────────────────────────

/** A page that asks "are you a human?" says nothing about what is watched. */
const WALL = /captcha|are you (a )?human|not a robot|unusual traffic|access denied|checking your browser|enable javascript and cookies/i;
const isWall = (blocks) => blocks.length < 25 && WALL.test(blocks.join(" "));

export class BlockedError extends Error {
  constructor() {
    super("blocked");
  }
}

/** The words around the match, so a row can show where it was found. */
function around(text, word) {
  const at = text.toLowerCase().indexOf(word.toLowerCase());
  if (text.length <= 120) return text;
  const start = Math.max(0, text.lastIndexOf(" ", Math.max(0, at - 40)));
  return truncate(`${start ? "…" : ""}${text.slice(start).trim()}`, 120);
}

/**
 * @returns {{ kind: string, there: boolean, value: string|null, text: string, blocks: string[], title: string }}
 *   `there` is false when the page does not have it. An empty part counts as not
 *   there. `value` is what a row shows, `text` all of it.
 */
export function readPage(html, watch) {
  const kind = kindOf(watch, html);
  const blocks = textBlocks(html);
  if (isWall(blocks)) throw new BlockedError();
  const title = cleanTitle(extractTitle(html), watch.url);
  const found = (value) => ({ kind, there: Boolean(value), value: value ? truncate(value, MAX_VALUE) : null, text: value ?? "", blocks, title });

  if (kind === "page") return { ...found(null), there: blocks.length > 0 };
  if (kind === "word") {
    const word = normalizeText(watch.word).toLowerCase();
    const line = word && blocks.find((b) => b.toLowerCase().includes(word));
    if (line) return found(around(line, word));
    // A sentence can run over two blocks.
    return found(word && blocks.join(" ").toLowerCase().includes(word) ? watch.word : null);
  }
  const text = watch.selector ? elementText(html, watch.selector) ?? "" : blocks.join(" ");
  if (kind === "price") return found(watch.selector ? extractFirstPrice(text) : extractPrice(html));
  return found(applyRegex(text, watch.regex));
}

// ─── What is new on a whole page ─────────────────────────────────────────────

/** Times, dates, ages and counters: they change all day and say nothing. */
const NOISE = [
  /\b\d{1,2}:\d{2}(:\d{2})?\s*([ap]\.?m\.?)?/gi,
  /\b(just now|today|yesterday|an?\s+(minute|hour|day|week|month|year)\s+ago)\b/gi,
  /\b\d+\s*(s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?|d|days?|w|weeks?|mo|months?|y|years?)\s*(ago|left|read)?\b/gi,
  /\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(,?\s+\d{4})?/gi,
  /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(st|nd|rd|th)?(,?\s+\d{4})?/gi,
  /\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/g,
  /[\d.,]+\s*[km]?\s*(views?|likes?|comments?|shares?|votes?|points?|followers?|visitors?|repl(y|ies)|reads?|people|online|watching|downloads?|stars?|items?|results?)\b/gi,
];

/** A block without its noise, hashed. Null when nothing but noise is in it. */
function keyOf(block) {
  let text = block.toLowerCase();
  for (const pattern of NOISE) text = text.replace(pattern, " ");
  text = text.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if ((text.match(/\p{L}/gu)?.length ?? 0) >= 3) return hashText(text);
  return extractFirstPrice(block) ? hashText(block) : null;
}

/** What is on the page now, next to what was there a few checks ago. */
function compareBlocks(blocks, seen = {}) {
  const now = {};
  const news = [];
  for (const block of blocks.slice(0, MAX_BLOCKS)) {
    const key = keyOf(block);
    if (!key || key in now) continue;
    now[key] = 0;
    if (!(key in seen)) news.push(block);
  }
  for (const [key, missed] of Object.entries(seen)) {
    if (!(key in now) && missed < REMEMBER_CHECKS) now[key] = missed + 1;
  }
  return { news, seen: now };
}

// ─── What changed ────────────────────────────────────────────────────────────

const signatureOf = ({ kind, there, text }) => {
  if (kind === "page") return "page";
  if (kind === "word") return there ? "there" : "gone";
  return hashText(text);
};

/** Only the words that differ, when the texts are too long to read next to each other. */
export function changedWords(from, to) {
  if (from.length <= 80 && to.length <= 80) return { from, to };
  const a = from.split(" ");
  const b = to.split(" ");
  let start = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
  const middle = (words) => words.slice(start, words.length - end).join(" ") || null;
  return { from: middle(a), to: middle(b) };
}

/** One line of the history: { at, type, from, to }. */
function changeBetween(watch, reading, news) {
  const from = watch.value ?? null;
  const to = reading.value;
  if (reading.kind === "page") {
    if (!reading.there) return watch.there === false ? null : { type: "gone", from, to: null };
    if (watch.there === false) return { type: "appeared", from: null, to: news[0] ?? null };
    return news.length ? { type: "new", from: null, to: news[0], more: news.length - 1 } : null;
  }
  const was = watch.there ?? Boolean(from);
  if (was !== reading.there) return { type: reading.there ? "appeared" : "gone", from: reading.there ? null : from, to };
  if (reading.kind === "word" || !reading.there || signatureOf(reading) === watch.signature) return null;
  if (priceDelta(to, from)) return { type: "price", from, to };
  return { type: "text", ...changedWords(watch.text ?? from ?? "", normalizeText(reading.text)) };
}

/**
 * Merge a reading into a watch. Gives the fields to change.
 * The first reading is what later ones are compared with: it reports nothing.
 */
export function applyReading(watch, reading, now) {
  const { news, seen } = reading.kind === "page" ? compareBlocks(reading.blocks, watch.seen) : {};
  const patch = {
    kind: reading.kind,
    there: reading.there,
    value: reading.kind === "page" ? watch.value ?? null : reading.value,
    signature: signatureOf(reading),
    lastCheckedAt: now,
    error: null,
    status: watch.status === "error" ? "idle" : watch.status ?? "idle",
    ...(seen ? { seen } : {}),
    ...(reading.kind === "part" ? { text: reading.text.length > MAX_VALUE ? reading.text.slice(0, MAX_TEXT) : undefined } : {}),
  };
  const named = watch.title && watch.title !== hostFromUrl(watch.url);
  if (!named && reading.title) patch.title = reading.title;

  const first = watch.signature == null || (reading.kind === "page" && !watch.seen);
  if (first) return { ...patch, value: reading.value, prevValue: null, newChange: false, status: "idle" };

  const change = changeBetween(watch, reading, news);
  if (!change) return patch;
  const clip = (text) => (text ? truncate(text, MAX_VALUE) : null);
  const entry = { at: now, ...change, from: clip(change.from), to: clip(change.to) };
  return {
    ...patch,
    value: reading.kind === "page" ? entry.to : reading.value,
    prevValue: entry.from,
    newChange: true,
    status: "changed",
    lastChangedAt: now,
    history: [entry, ...(watch.history ?? [])].slice(0, MAX_HISTORY),
  };
}

/**
 * The first check of a watch from before kinds existed. It was read another way,
 * so its old mark says nothing about the new reading: start over, but keep a real
 * change of its price or its part.
 */
export function adoptOldWatch(watch, reading) {
  if (watch.signature == null || watch.kind) return watch;
  const startOver = { ...watch, signature: null, value: null };
  // A cut-off value was a whole page, or a part that was missing at the time.
  if (reading.kind === "page" || !reading.there || !watch.value || watch.value.endsWith("…")) return startOver;
  if (watch.value === reading.value) return { ...watch, there: true, signature: signatureOf(reading) };
  return reading.kind === "part" || priceDelta(reading.value, watch.value) ? { ...watch, there: true } : startOver;
}
