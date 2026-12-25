import { condense, UI_FACE, UNFITTED, useFitLayout, withAir } from '../../hooks/useFitText';

/**
 * GlanceTile: the shared 1x1 face (and 2x1 strip with `row`) for a widget.
 * One headline value, a short label and an optional last line. With `onClick`
 * the whole tile is a button (usually "open the full view").
 *
 * All text is fitted to the tile (hooks/useFitText): nothing is cut off and
 * nothing ends in an ellipsis. The words go first, since a title that somebody
 * typed may need several lines, and the value takes the room they leave. Together
 * they fill the tile up to a thin rim, which only a long title may use as well.
 *
 * Props:
 *   value     - headline: a number or a time, always on one line
 *   phrase    - value is words, not a number: it may wrap
 *   label     - what the value counts ("tasks", "days")
 *   sub       - optional last line, as long as it needs to be
 *   icon      - optional icon with a `size`, above the text or before it in a strip
 *   row       - horizontal layout for strips
 *   tone      - 'accent' tints the value, 'muted' greys it out
 *   subColor  - color of the last line
 *   onClick   - () => void; renders a button
 *   onPreload - () => void; on hover and focus, to load what the click opens
 *   ariaLabel - accessible name of the button, or of the whole tile as one image
 */

// ─── Type ────────────────────────────────────────────────────────────────────

const NUMBER = { family: UI_FACE, weight: 800, letterSpacing: -0.02, tabular: true, lineHeight: [1, 1], min: 7, maxLines: 1 };
const PHRASE = { family: UI_FACE, weight: 800, letterSpacing: -0.01, lineHeight: [1.08, 1.2], min: 12 };
const WORDS = { family: UI_FACE, lineHeight: [1.2, 1.35] };

const GAP = 8; // px between the value and the words of a tile
const COLUMN_GAP = 16; // the same in a strip
const TILE_AIR = { x: 1, y: 3 }; // px on top of the padding of .um-glance
const STRIP_AIR = { x: 3, y: 3 };
const LINE_GAP = 6; // between the label and the last line
const NO_LIMIT = Object.freeze({});

// ─── Layout ──────────────────────────────────────────────────────────────────

const clamp = (low, value, high) => Math.min(high, Math.max(low, value));

const isWhole = (set) => Boolean(set) && !set.shortened && !set.split;

/** A few lines of the largest type if they hold the text. A longer one fills the box. */
const setText = (fit, text, type) => {
  const good = { ...type, min: type.max * 0.9, lineHeight: [type.lineHeight[0], type.lineHeight[0]] };
  for (let maxLines = 1; maxLines <= Math.min(3, type.maxLines ?? 3); maxLines++) {
    const set = fit(text, { ...good, maxLines });
    if (isWhole(set)) return set;
  }
  return fit(text, type);
};

const setValue = (fit, value, type) => {
  const set = fit(value, type);
  return type.tabular || isWhole(set) ? set : fit(value, condense(type, value));
};

/** The label, and in the height that is left the last line, which is never larger. */
const setWords = (fit, { label, sub }, { width, height, size, min = 10, lines = NO_LIMIT, long = false }) => {
  const set = (text, type, isLast) => {
    const own = { ...WORDS, width, min, ...type };
    return text ? setText(fit, text, long && isLast ? condense(own, text) : own) : null;
  };
  const first = set(label, { weight: 600, height, max: sub ? size : size * 1.25, maxLines: lines.label }, !sub);
  const used = first ? first.height + LINE_GAP : 0;
  const max = first ? Math.min(size, first.fontSize) : size * 1.25;
  const last = set(sub, { weight: 500, height: height - used, max, maxLines: lines.sub }, true);
  return {
    label: first,
    sub: last,
    width: Math.max(first?.width ?? 0, last?.width ?? 0),
    height: last ? used + last.height : first?.height ?? 0,
    whole: (!label || isWhole(first)) && (!sub || isWhole(last)),
    long,
  };
};

/**
 * The words in the first step that keeps every one of them. A step is the size
 * of the value next to them and how they may be set: `long` lets them change
 * their face. When no step holds them all, the last one, with the most room.
 */
const makeRoom = (steps, layOut) => {
  let longest;
  for (const [size, how] of steps) {
    const words = layOut(size, how);
    if (words.whole) return words;
    if (how?.long) longest = words;
  }
  return longest;
};
/** How much of the last line is on the tile. */
const shownOf = (words) => words.sub?.text.length ?? 0;
const LONG = { long: true };
const NUMBER_STEPS = [[26], [22], [26, LONG], [22, LONG], [18], [18, LONG]];
const PHRASE_STEPS = [[15], [12], [15, LONG], [12, LONG]];
const ONE_LINE_LABEL = Object.freeze({ label: 1 });

/** Short words grow into the room that the value cannot use, on as many lines. */
const growWords = (fit, texts, words, value, { size, ...box }) => {
  const lines = { label: words.label?.lines, sub: words.sub?.lines };
  const largest = (value?.fontSize ?? 0) * (words.label && words.sub ? 0.8 : 0.64);
  for (const share of [1.5, 1.35, 1.2, 1.1]) {
    const larger = Math.min(size * share, largest);
    if (larger <= size) break;
    const grown = setWords(fit, texts, { ...box, size: larger, min: larger * 0.9, lines });
    if (grown.whole) return grown;
  }
  return words;
};

/** Every word is there, in its own face: a tile that may keep its rim free. */
const settled = (words, value) => words.whole && !words.long && (!value || isWhole(value));

const layOutTile = ({ value, phrase, icon, ...texts }) => (fit, box) => {
  const { width } = box;
  const height = box.height - (icon && icon + GAP);
  const size = clamp(11.5, width * 0.135, 16);
  if (!value) {
    const words = setWords(fit, texts, { width, height, size });
    return { ...words, whole: settled(words) };
  }
  const type = phrase ? { ...PHRASE, width } : { ...NUMBER, width: width * 0.92 };
  // The value first at its smallest: what the words do not need, it gets back.
  const words = makeRoom(phrase ? PHRASE_STEPS : NUMBER_STEPS, (max, how) => {
    const least = phrase ? setText(fit, value, { ...type, height, max }) : fit(value, { ...type, height, max });
    const room = height - Math.min(least?.height ?? 0, height * 0.45) - GAP;
    return setWords(fit, texts, { width, height: room, size, ...how });
  });
  if (!words.whole && !phrase && texts.label && texts.sub) {
    // A title too long for that gets the height of the number, which joins its label.
    const label = `${value} ${texts.label}`;
    const joined = setWords(fit, { ...texts, label }, { width, height, size, lines: ONE_LINE_LABEL, ...LONG });
    if (joined.whole || shownOf(joined) > shownOf(words)) return { ...joined, joined: true, whole: false };
  }
  const max = phrase ? clamp(15, width * 0.3, 30) : Math.min(54, height * 0.62);
  const lead = setValue(fit, value, { ...type, height: height - words.height - GAP, max });
  const room = { width, height: height - (lead?.height ?? 0) - GAP, size };
  return { ...growWords(fit, texts, words, lead, room), value: lead, whole: settled(words, lead) };
};

/**
 * How the words of a strip may break, best first: lines of the label, lines of the
 * last line, what that is worth and whether a long text may change its face.
 */
const TWO_TEXTS = [[1, 1, 1], [2, 1, 0.9], [1, 2, 0.9], [1, 3, 0.8], [9, 9, 0.6], [9, 9, 0.5, true]];
const ONE_TEXT = [[2, 2, 1], [3, 3, 0.9], [4, 4, 0.8], [9, 9, 0.6], [9, 9, 0.5, true]];
const BESIDE_PHRASE = [[3, 3, 1], ...ONE_TEXT.slice(2)];

const layOutStrip = ({ value, phrase, icon, ...texts }) => (fit, box) => {
  const width = box.width - (icon && icon + COLUMN_GAP);
  const { height } = box;
  const size = clamp(13, box.height * 0.2, 20);
  const type = { ...(phrase ? PHRASE : NUMBER), height: box.height };
  const sizes = phrase ? [28, 23, 19, 16] : [0.72, 0.6, 0.5, 0.42, 0.34, 0.27].map((share) => box.height * share);
  const leads = value ? sizes.map((max) => fit(value, { ...type, width: width * 0.66, max })).filter(Boolean) : [];
  if (!leads.length) {
    const words = setWords(fit, texts, { width, height, size });
    return { ...words, whole: settled(words) };
  }

  // Few lines, a large value and words of a good size: the best mix of the three.
  const goodSize = phrase ? 28 : box.height * 0.5;
  const breaks = texts.label && texts.sub ? TWO_TEXTS : phrase ? BESIDE_PHRASE : ONE_TEXT; // NOSONAR
  let best = null;
  let longest = null;
  for (const [label, sub, worth, long] of breaks) {
    if (best && best.score >= worth) break;
    for (const { width: taken, fontSize } of leads) {
      const words = setWords(fit, texts, { width: width - taken - COLUMN_GAP, height, size, min: 12.5, lines: { label, sub }, long });
      if (long) longest ??= words;
      const smallest = (words.sub ?? words.label)?.fontSize ?? 0;
      const score = words.whole && worth * Math.min(1, fontSize / goodSize) * Math.sqrt(Math.min(1, smallest / 15));
      if (score > (best?.score ?? 0)) best = { words, score };
    }
  }
  const words = best?.words ?? longest;
  const lead = setValue(fit, value, { ...type, width: width - words.width - COLUMN_GAP, max: sizes[0] });
  const room = { width: width - (lead?.width ?? 0) - COLUMN_GAP, height, size };
  return { ...growWords(fit, texts, words, lead, room), value: lead, whole: settled(words, lead) };
};

// ─── View ────────────────────────────────────────────────────────────────────

const TONES = { accent: 'var(--w-accent)', muted: 'var(--w-ink-5)' };

const stopDrag = (e) => e.stopPropagation();

/** One text of the tile, not painted until its size is known. */
const Text = ({ part, set, color, children }) => (
  <span className={`um-glance__${part}`} title={set?.shortened ? children : undefined} style={{ ...(set?.style ?? UNFITTED), color }}>
    {set?.text ?? children}
  </span>
);

export const GlanceTile = ({ value, label, sub, icon, row = false, onClick, onPreload, ariaLabel, tone, subColor, phrase = false }) => {
  const headline = String(value ?? '');
  // Every digit takes the same room, so a value that ticks is laid out once.
  const shape = phrase ? headline : headline.replace(/\d/g, '0');
  const iconSize = icon ? icon.props?.size ?? 24 : 0;
  const [ref, face] = useFitLayout(
    withAir(row ? STRIP_AIR : TILE_AIR, (row ? layOutStrip : layOutTile)({ value: shape, phrase, icon: iconSize, label, sub })),
    [shape, phrase, iconSize, label, sub, row],
  );
  const joined = Boolean(face?.joined);
  const Tag = onClick ? 'button' : 'div';
  const role = onClick
    ? { type: 'button', 'aria-label': ariaLabel, onClick, onPointerEnter: onPreload, onFocus: onPreload, onMouseDown: stopDrag }
    : ariaLabel && { role: 'img', 'aria-label': ariaLabel };
  return (
    <Tag ref={ref} {...role} className={`um-glance${row ? ' um-glance--row' : ''}`} style={{ gap: row ? COLUMN_GAP : GAP }}>
      {icon && <span className="um-glance__icon" aria-hidden="true">{icon}</span>}
      {headline && !joined && (
        <Text part="value" set={face?.value && (phrase ? face.value : { ...face.value, text: headline })} color={TONES[tone]}>
          {headline}
        </Text>
      )}
      <span className="um-glance__text" style={{ gap: LINE_GAP }}>
        {label && !joined && <Text part="label" set={face?.label}>{label}</Text>}
        {joined && <Text part="label" set={{ ...face.label, text: `${headline} ${label}` }} />}
        {sub && <Text part="sub" set={face?.sub} color={subColor}>{sub}</Text>}
      </span>
    </Tag>
  );
};
