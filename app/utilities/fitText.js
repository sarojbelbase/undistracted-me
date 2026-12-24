/**
 * fitText: decides how large a text is drawn in a box and where its lines
 * break, so it is never cut off and never ends in an ellipsis.
 *
 *   1. Every word is measured once, at one reference size. Widths scale with
 *      the font size, so trying a size is arithmetic: no layout, no DOM.
 *   2. A binary search finds the largest size whose lines fit the box.
 *   3. The chosen lines are measured once more at their real size, because
 *      hinted small type can run wider than its large size predicts.
 *
 * With one `lineHeight` the text takes the height it needs. With a range,
 * [tightest, loosest], it fills the box: step 2 runs for every number of lines
 * and picks the one that leaves the least room, the lines open up to take the
 * rest, and their ends are evened out so no word is left alone on the last one.
 * A text that reaches `max` keeps the fewest lines it does so with.
 *
 * When not even `min` holds the whole text, it ends early at the best place
 * near the end of the box: a sentence, a clause, a phrase or a whole word.
 *
 * Paint `text` with `white-space: pre` and the lines on screen are exactly the
 * lines measured here. Components use this through `hooks/useFitText.js`; the
 * font comes in as `measure` and `ink`, so everything below is pure.
 *
 * @param {string} text
 * @param {object} box
 * @param {number} box.width
 * @param {number} box.height         Infinity when only the width is limited
 * @param {(text: string, size: number) => number} box.measure  width in px
 * @param {(text: string, size: number) => { up: number, down: number }} [box.ink]
 *                                    px the letters reach above and below the middle
 *                                    of their line; needed for a range of line heights
 * @param {number} box.min            smallest readable size in px
 * @param {number | ((box: { width: number, height: number }) => number)} [box.max]
 *                                    design size, or how large the text may grow. By
 *                                    default 40% of the width and 60% of the height. With
 *                                    a range 70% and 46%: then two lines fill the box
 * @param {number | [number, number]} [box.lineHeight]
 * @param {number} [box.maxLines]
 * @returns {{ text: string, fontSize: number, lineHeight: number, lines: number,
 *   width: number, shortened: boolean, split: boolean, overhang?: number,
 *   above?: number, below?: number, height?: number } | null}
 *   width: px of the widest line.
 *   shortened: words were left out. split: a word had to be broken.
 *   overhang (one line height): px kept free for letters that hang out of their
 *   line. As padding above and below the text it stays within the box and looks
 *   centred.
 *   above, below, height (a range): as margins, `above` and `below` trim the text
 *   to its letters, which makes it exactly `height` px tall.
 *   null when there is no room for one line.
 */
export function fitText(text, { width, height, measure, ink, min, max, lineHeight = 1.2, maxLines = Infinity }) {
  if (!(width > 0 && height > 0)) return null;

  const widths = new Map();
  const em = (part) => {
    if (!widths.has(part)) widths.set(part, measure(part, REFERENCE) / REFERENCE);
    return widths.get(part);
  };
  const fills = Array.isArray(lineHeight);
  const leading = (fills ? fillingLines : equalLines)(text, { height, lineHeight, ink });
  const rowsAt = (size) => Math.min(maxLines, leading.rowsAt(size));

  const ceiling = typeof max === 'function' ? max({ width, height }) : max ?? leading.ceiling(width);
  const step = leading.step ?? (ceiling > 24 ? 1 : 0.5);
  const top = Math.max(min, fills ? Math.floor(ceiling / step) * step : ceiling);
  const steps = Math.ceil((top - min) / step);
  const sizeAt = (i) => Math.max(min, top - i * step);

  let space;
  let slack = 1; // how much wider the real type runs than predicted

  const layOut = (units, size, maySplit) => {
    const limit = width / size / slack;
    if (!maySplit && units.some((unit) => unit.width > limit)) return null;
    const flow = maySplit ? units.flatMap((unit) => splitUnit(unit, limit, em)) : units;
    return { size, limit, flow, rows: wrap(flow, limit, space) };
  };

  /** The largest size that fits the box, or that fits it in `count` lines. */
  const largest = (units, maySplit, count) => {
    let found = null;
    let lo = 0;
    let hi = steps;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const set = layOut(units, sizeAt(mid), maySplit);
      const room = set && rowsAt(set.size);
      if (set && set.rows.length <= (count ?? room) && (count ?? 0) <= room) {
        found = set;
        hi = mid - 1;
      } else lo = mid + 1;
    }
    return found;
  };

  /**
   * The best of every number of lines: large type, but a tenth of the height
   * left empty weighs as much as type a quarter smaller, and lines that stop
   * short of the right edge count a little too.
   */
  const fullest = (units, maySplit) => {
    const smallest = layOut(units, min, maySplit);
    if (!smallest) return null;
    const most = Math.min(rowsAt(min), smallest.flow.length);
    let best = null;
    for (let count = smallest.rows.length; count <= most; count++) {
      // At the size a design allows, more lines would only make them short.
      if (best && (best.score >= leading.sizeFor(count) || (max !== undefined && best.size >= top))) break;
      const set = largest(units, maySplit, count);
      if (!set || set.flow.length < count) continue;
      set.rows = wrapEvenly(set.flow, count, set.limit, space);
      const down = height < Infinity ? leading.place(linesOf(set), set.size).height / height : 1;
      const across = Math.min(1, widthOf(set.flow, space) / (count * set.limit));
      const score = set.size * down ** 3 * across ** 0.3;
      if (!best || score > best.score) best = { ...set, score };
    }
    return best;
  };

  const search = fills ? fullest : largest;
  const solve = (units) => {
    for (let round = 0; ; round++) {
      // A long word stays whole if any size allows it, and is split if none does.
      const unsplit = search(units, false);
      const set = unsplit ?? search(units, true);
      if (!set) return null;
      const lines = linesOf(set);
      const real = lines.map((line) => measure(line, set.size));
      const widest = Math.max(...real);
      if (round === 3 || widest <= width + 0.5) {
        return {
          text: lines.join('\n'), fontSize: set.size, lines: lines.length, width: widest,
          split: !unsplit, ...leading.place(lines, set.size),
        };
      }
      slack = Math.max(slack, ...real.map((w, i) => w / (set.rows[i].width * set.size)));
    }
  };

  const shorten = (units) => {
    const rows = rowsAt(min);
    if (rows < 1) return [];
    const set = layOut(units, min, true);
    const room = set.rows[rows]?.from ?? set.flow.length - 1;
    return trimTail(set.flow.slice(0, naturalEnd(set.flow, room)), em);
  };

  let units = toUnits(text, em);
  if (!units.length) return null;
  space = em(' ');
  for (let shortened = false; units.length; shortened = true) {
    const result = solve(units);
    if (result) return { ...result, shortened };
    units = shorten(units);
  }
  return null;
}

const REFERENCE = 100;

// ─── How lines share the height ──────────────────────────────────────────────

// Anything but Latin, Greek and Cyrillic (Devanagari above all) carries marks
// above and below its letters, so its lines need more air.
const TALL_SCRIPT = /[^\p{sc=Latin}\p{sc=Greek}\p{sc=Cyrillic}\p{sc=Common}\p{sc=Inherited}]/u;

/** Every line as high as asked. */
const equalLines = (text, { height, lineHeight }) => {
  const leading = TALL_SCRIPT.test(text) ? Math.max(lineHeight, 1.3) : lineHeight;
  // Room under the last line for g, j, p, q and y: the tighter the leading,
  // the further they hang out of their line.
  const tail = leading >= 1.25 ? 0.08 : leading > 1 ? 0.12 : 0.28; // NOSONAR
  return {
    ceiling: (width) => Math.ceil(Math.min(height * 0.6, width * 0.4)) - 1,
    rowsAt: (size) => Math.floor((height - Math.ceil(size * tail)) / (size * leading) + 1e-6),
    place: (lines, size) => {
      const tall = lines.length * size * leading;
      const taken = Math.min(Math.ceil(tall - 1e-6) + Math.ceil(size * tail), height);
      // Half of what is left, in the 1/64 px that browsers lay out in.
      return { lineHeight: leading, overhang: Math.ceil((taken - tall) * 32) / 64 };
    },
  };
};

/**
 * Lines from the top of the letters in the first to their bottom in the last.
 * They start as close as asked, or as the marks of the script allow, and open up
 * by the share the range gives them. All values in em.
 */
const fillingLines = (text, { height, lineHeight: [tightest, loosest], ink }) => {
  const reach = (part) => {
    const { up, down } = ink(part, REFERENCE);
    return { up: up / REFERENCE, down: down / REFERENCE };
  };
  const { up, down } = reach(text);
  const ends = up + down;
  const close = Math.max(tightest, ends + 0.04);
  const open = close * (loosest / tightest);
  return {
    step: 0.25,
    ceiling: (width) => Math.min(height * 0.46, width * 0.7),
    rowsAt: (size) => Math.floor((height / size - ends) / close + 1 + 1e-6),
    sizeFor: (count) => height / (ends + (count - 1) * close),
    place: (lines, size) => {
      const first = reach(lines[0]).up;
      const last = reach(lines.at(-1)).down;
      const gaps = lines.length - 1;
      const even = (height / size - first - last) / gaps;
      const leading = gaps && height < Infinity ? Math.min(open, Math.max(close, even)) : close;
      return {
        lineHeight: leading,
        above: (first - leading / 2) * size,
        below: (last - leading / 2) * size,
        height: (first + last + gaps * leading) * size,
      };
    },
  };
};

// ─── Where a line may break ──────────────────────────────────────────────────

// White space, without the no-break spaces.
const SPACES = /[\t\n\v\f\r \u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]+/;
const AFTER_HYPHEN = /(?<=[\p{L}\p{N}]{2}[-\u2010\u2013\u2014])(?=\p{L})/u;
const AFTER_SEPARATOR = /(?<=[^\p{L}\p{N}\p{M}\s'\u2019])(?=[\p{L}\p{N}])/u;
const ADDRESS = /:\/\/|\/[^/]+\//;
const IN_ADDRESS = /(?<=[-/_?&=#])(?=[\p{L}\p{N}])/u;
const UNSPACED = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/u;
const OPENING = /[\p{Ps}\p{Pi}]$/u;
const CLOSING = /^[\p{Pe}\p{Pf}\p{Po}\p{Lm}\p{M}]/u;
const HYPHENATED = /^[\p{sc=Latin}\p{sc=Greek}\p{sc=Cyrillic}'\u2019]+$/u;

const segmenters = {};
const segment = (text, granularity) => {
  segmenters[granularity] ??= new Intl.Segmenter(undefined, { granularity });
  return Array.from(segmenters[granularity].segment(text), (s) => s.segment);
};

/** Words of a script written without spaces, punctuation kept on its word. */
const unspacedWords = (text) => {
  const words = [];
  for (const part of segment(text, 'word')) {
    if (words.length && (CLOSING.test(part) || OPENING.test(words.at(-1)))) words[words.length - 1] += part;
    else words.push(part);
  }
  return words;
};

/**
 * The pieces a line is built from. `gap`: a space comes before it.
 * `word`: a whole word starts here, so a shortened text may end before it.
 */
const toUnits = (text, em) => text.split(SPACES).filter(Boolean).flatMap((word) => {
  const units = [];
  for (const part of word.split(ADDRESS.test(word) ? IN_ADDRESS : AFTER_HYPHEN)) {
    const unspaced = UNSPACED.test(part);
    for (const piece of unspaced ? unspacedWords(part) : [part]) {
      units.push({ text: piece, width: em(piece), gap: !units.length, word: unspaced || !units.length });
    }
  }
  return units;
});

/** A piece wider than a line: an address breaks at its separators, a word at any letter. */
const splitUnit = (unit, limit, em) => {
  if (unit.width <= limit) return unit;
  const parts = unit.text.split(AFTER_SEPARATOR).flatMap((part) => {
    const partWidth = em(part);
    if (partWidth <= limit) return part;
    const letters = segment(part, 'grapheme');
    const hyphen = HYPHENATED.test(part) ? '-' : '';
    const cut = (count) => {
      const chunks = [];
      for (let i = 0; i < letters.length; i += count) {
        chunks.push(letters.slice(i, i + count).join('') + (i + count < letters.length ? hyphen : ''));
      }
      return chunks;
    };
    let count = Math.max(1, Math.floor((limit * letters.length) / partWidth) - hyphen.length);
    // Leave at least three letters on the last line.
    while (hyphen && count > 3 && letters.length % count > 0 && letters.length % count < 3) count -= 1;
    // Wide letters may come together.
    while (count > 1 && cut(count).some((chunk) => em(chunk) > limit)) count -= 1;
    return cut(count);
  });
  return parts.map((part, i) => ({ text: part, width: em(part), gap: !i && unit.gap, word: !i && unit.word }));
};

/** Greedy line breaking, as browsers do it. Widths in em. */
const wrap = (units, limit, space) => {
  const rows = [];
  let row = null;
  units.forEach((unit, from) => {
    const next = row ? row.width + (unit.gap ? space : 0) + unit.width : Infinity;
    if (next <= limit) row.width = next;
    else rows.push(row = { from, width: unit.width });
  });
  return rows;
};

/**
 * Exactly `count` lines with ends as even as they get. The last may stop short,
 * less so if it is a single word.
 */
const wrapEvenly = (units, count, limit, space) => {
  let next = []; // next[i]: the best way to set the units from i on in the lines so far
  next[units.length] = { cost: 0 };
  for (let line = 1; line <= count; line++) {
    const rows = [];
    for (let from = units.length - line; from >= 0; from--) {
      const weight = line > 1 ? 1 : from < units.length - 1 ? 0.35 : 0.6; // NOSONAR
      let width = units[from].width;
      for (let to = from + 1; ; to++) {
        if (next[to]) {
          const cost = next[to].cost + weight * (1 - width / limit) ** 2;
          if (!rows[from] || cost < rows[from].cost) rows[from] = { from, width, cost, next: next[to] };
        }
        if (to === units.length) break;
        width += (units[to].gap ? space : 0) + units[to].width;
        if (width > limit + 1e-9) break;
      }
    }
    next = rows;
  }
  const rows = [];
  for (let row = next[0]; row.next; row = row.next) rows.push(row);
  return rows;
};

const widthOf = (units, space) => units.reduce((sum, unit, i) => sum + unit.width + (i && unit.gap ? space : 0), 0);

const linesOf = ({ flow, rows }) => rows.map(({ from }, i) => flow
  .slice(from, rows[i + 1]?.from)
  .reduce((line, unit) => line + (line && unit.gap ? ' ' : '') + unit.text, ''));

// ─── Where a text may end early ──────────────────────────────────────────────

const SENTENCE_END = /[.!?\u0964\u0965\u3002\uff01\uff1f]["'\u201d\u2019)\]]*$/u;
const ABBREVIATION = /^["'\u201c\u2018(]*(?:(?:\p{L}\.)+|\p{L}{1,3}\.)$/u;
const CLAUSE_END = /(?:[,;:)\]\u060c\u3001\uff0c\uff1b\uff1a]["'\u201d\u2019]*|[\u2013\u2014])$/u;
const CLAUSE_START = /^[-|([\u2013\u2014\u00b7\u2022]/u;
const TAIL = /[-,;:|([{\u060c\u3001\uff0c\uff1b\uff1a\u2013\u2014\u00b7\u2022]+$/u;
const wordSet = (words) => new Set(words.split(' '));
const PHRASE_START = wordSet('about after against although amid and as at because before between but by despite for from if in into on or over since so than that though to under until when where which while who whose with within without');
const UNFINISHED = wordSet('a an are be been can could had has have her his is its may might must no not of our should the their this was were will would your');

const bare = (word) => word.toLowerCase();
const endsSentence = (last) => SENTENCE_END.test(last) && !ABBREVIATION.test(last);
const endsClause = (last, next) => CLAUSE_END.test(last) || CLAUSE_START.test(next);
const endsPhrase = (last, next) => PHRASE_START.has(bare(next)) && isFinished(last);
const isFinished = (last) => !PHRASE_START.has(bare(last)) && !UNFINISHED.has(bare(last));

/**
 * How many of the first `room` units to keep. A better ending may leave some
 * room empty: a whole sentence up to two thirds of it, a clause 45%, a phrase 35%.
 */
const naturalEnd = (units, room) => {
  const filled = [0]; // by the first n units, in em
  for (let i = 0; i < room; i++) filled.push(filled[i] + units[i].width);
  const lastWhere = (test, share) => {
    for (let i = room; filled[i] > filled[room] * share; i--) {
      if (units[i].word && test(units[i - 1].text, units[i].text)) return i;
    }
    return 0;
  };
  return lastWhere(endsSentence, 1 / 3) || lastWhere(endsClause, 0.55) || lastWhere(endsPhrase, 0.65)
    || lastWhere(isFinished, 0.5) || lastWhere(() => true, 0.5) || room;
};

/** Drop the comma, dash or bracket a shortened text would otherwise end on. */
const trimTail = (units, em) => {
  const kept = [...units];
  while (kept.length) {
    const last = kept.pop();
    const text = last.text.replace(TAIL, '');
    if (text) {
      kept.push(text === last.text ? last : { ...last, text, width: em(text) });
      break;
    }
  }
  return kept;
};
