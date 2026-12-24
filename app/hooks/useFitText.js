import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fitText } from '../utilities/fitText.js';

/**
 * Text that scales to its box and is never cut off or ellipsized.
 *
 *   const QUIP = { family: UI_FACE, weight: 600, lineHeight: 1.3, min: 10, max: 14 };
 *
 *   const [ref, fit] = useFitText(text, QUIP);
 *   <div ref={ref} className="box">{fit && <p style={fit.style}>{fit.text}</p>}</div>
 *
 * The box must get its size from the layout, never from the text in it
 * (`flex: 1 1 0` with `min-height: 0`, a fixed height, `absolute inset-0`).
 * When its height does follow the text, pass `height: Infinity` and `maxLines`.
 *
 * The type object describes the font as it is painted (`fit.style` carries it
 * to the element). Keep it outside the component: a new object is a new fit.
 *   family, weight, letterSpacing (em), uppercase
 *   tabular                             digits of one width, for a ticking value
 *   lineHeight, min, max, maxLines      see utilities/fitText.js
 *   width, height                       override the measured box
 *
 * A range of line heights, `lineHeight: [1.15, 1.45]`, makes the text fill the
 * box from edge to edge. The element is then exactly as tall as its letters
 * (`fit.height`), so gaps around it are the gaps you see. Make the box a flex
 * column that centers, for the few words that cannot fill it.
 *
 * `fit` is null until the text can be painted right: once the box has a size
 * and, for at most 150 ms after mount, while the text's own web font loads. So
 * there is no wrong size to correct on screen. `fit.shortened` tells that words
 * were left out: offer the full text in a title. With a single line height,
 * `fit.overhang` is the room for letters that hang out of their line: as
 * `paddingBlock` it evens out the space above and below the text.
 */
export const useFitText = (text, type) => useFitLayout((fit) => fit(text, type), [text, type]);

/**
 * The same for a face that arranges several texts in one box, for example to
 * drop the least important one first. `layout(fit, { width, height })` runs
 * during render and must be pure. `fit(text, type)` returns a fit or null;
 * `fit.whole(text, type)` returns null as well when words had to be left out,
 * so choices read in order: `fit.whole(a, big) ?? fit.whole(a, small) ?? fit(a, small)`.
 */
export function useFitLayout(layout, deps) {
  const [box, setBox] = useState(null);
  const [ref] = useState(() => boxRef(setBox));
  const [late, setLate] = useState(false);
  const shown = useRef(false);

  const { view, faces } = useMemo(() => {
    if (!box) return NO_VIEW;
    const families = [];
    const fit = (text, type) => {
      if (!text) return null;
      families.push(type.family);
      const result = fitText(text, { ...box, ...type, ...rulerFor(type) });
      return result && { ...result, style: styleOf(type, result) };
    };
    fit.whole = (text, type) => {
      const result = fit(text, type);
      return result?.shortened ? null : result;
    };
    const laidOut = layout(fit, box);
    return { view: laidOut, faces: loadingFaces(families) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, ...deps]);

  const ready = box !== null && (shown.current || late || !faces.length);

  // Before paint, so a font that lands within a frame costs no extra one.
  useLayoutEffect(() => { faces.forEach(refitWhenLoaded); }, [faces]);
  useEffect(() => {
    if (ready) {
      shown.current = true;
      return undefined;
    }
    const timer = setTimeout(() => setLate(true), FONT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [ready]);

  return [ref, ready ? view : null];
}

/**
 * The same layout with `x` and `y` px kept free on its sides. Text that touches
 * its borders is hard to read, so this comes first. What a long text cannot say
 * in there (`whole` of the view is false) it says in the whole box.
 */
export const withAir = ({ x, y }, layout) => (fit, box) => {
  const inner = { width: box.width - 2 * x, height: box.height - 2 * y };
  if (inner.width <= 0 || inner.height <= 0) return layout(fit, box);
  const inside = (text, type) => fit(text, { ...inner, ...type });
  inside.whole = (text, type) => fit.whole(text, { ...inner, ...type });
  const calm = layout(inside, inner);
  return calm?.whole ? calm : layout(fit, box);
};

/** The body face (styles/_reset.scss). */
export const UI_FACE = '"Google Sans", sans-serif';
/** Condensed, for large headlines and for long text in small tiles. Hind has the Devanagari. */
export const HEADLINE_FACE = '"League Gothic", "Hind", sans-serif';

const CONDENSED = { family: HEADLINE_FACE, weight: 400, letterSpacing: 0.005, lineHeight: [1, 1.25], min: 11.5 };
const LATIN = /^[\p{sc=Latin}\p{sc=Common}\p{sc=Inherited}]*$/u;

/**
 * The type for a text that the normal one cannot hold. Condensed Latin takes
 * little more than half the width, so it may be a bit larger. Devanagari has no
 * condensed face here and only gets smaller.
 */
export const condense = (type, text) => (LATIN.test(text)
  ? { ...type, ...CONDENSED, max: type.max * 1.3 }
  : { ...type, min: 10 });

/** For a text that is in the page before its fit is known: laid out, not painted. */
export const UNFITTED = Object.freeze({ visibility: 'hidden' });

const FONT_WAIT_MS = 150;
const NO_FACES = Object.freeze([]);
const NO_VIEW = Object.freeze({ view: null, faces: NO_FACES });

// ─── Type ────────────────────────────────────────────────────────────────────

let context;
let contextFont;

/** Canvas measures without touching layout, and starts loading the faces it needs. */
const rulerFor = ({ family, weight = 400, letterSpacing = 0, uppercase, tabular }) => {
  const metrics = (text, size) => {
    context ??= document.createElement('canvas').getContext('2d');
    const font = `${weight} ${size}px ${family}`;
    if (font !== contextFont) {
      context.font = font;
      contextFont = font;
    }
    context.letterSpacing = `${letterSpacing * size}px`;
    const painted = uppercase ? text.toUpperCase() : text;
    // Canvas cannot ask for tabular figures. The 8 of Google Sans is as wide as one.
    return context.measureText(tabular ? painted.replace(/\d/g, '8') : painted);
  };
  return {
    measure: (text, size) => metrics(text, size).width,
    ink: (text, size) => {
      const m = metrics(text, size);
      // CSS centers the ascent and descent of the font in the line.
      const middle = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      return { up: m.actualBoundingBoxAscent - middle, down: m.actualBoundingBoxDescent + middle };
    },
  };
};

const px = (value) => `${Math.round(value * 64) / 64}px`;

const styleOf = ({ family, weight = 400, letterSpacing = 0, uppercase, tabular }, { fontSize, lineHeight, above, below }) => ({
  fontFamily: family,
  fontWeight: weight,
  fontSize,
  lineHeight,
  letterSpacing: `${letterSpacing}em`,
  textTransform: uppercase ? 'uppercase' : 'none',
  whiteSpace: 'pre',
  ...(tabular && { fontVariantNumeric: 'tabular-nums' }),
  ...(above !== undefined && { marginBlock: `${px(above)} ${px(below)}` }),
});

// ─── Boxes: one observer and one font listener for every fitted text ─────────

const watched = new Map(); // element → { box, setBox } of the component that owns it
let observer;

const update = (entry, box) => {
  entry.box = box;
  entry.setBox(box);
};

const onResize = (entries) => {
  for (const { target, contentRect: { width, height } } of entries) {
    const entry = watched.get(target);
    // The first report repeats what `watch` just read.
    if (!entry || (Math.abs(entry.box.width - width) < 0.5 && Math.abs(entry.box.height - height) < 0.5)) continue;
    update(entry, { width, height });
  }
};

/** Same boxes, other glyph widths: a new object makes every fit run again. */
const refitAll = () => watched.forEach((entry) => update(entry, { ...entry.box }));

const watch = (element, setBox) => {
  if (!observer && typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(onResize);
    // Faces from a stylesheet that arrives later (Google Sans) end up here.
    document.fonts?.addEventListener?.('loadingdone', refitAll);
  }
  const entry = { setBox };
  watched.set(element, entry);
  observer?.observe(element);
  // Read once now, before the first paint. The observer only reports changes.
  update(entry, contentSize(element));
};

const unwatch = (element) => {
  watched.delete(element);
  observer?.unobserve(element);
};

const boxRef = (setBox) => {
  let current = null;
  return (element) => {
    if (current) unwatch(current);
    current = element;
    if (element) watch(element, setBox);
  };
};

/** Content box in fractional px, unaffected by transforms (grid moves, drags). */
const contentSize = (element) => {
  const css = getComputedStyle(element);
  const px = (...names) => names.reduce((sum, name) => sum + (Number.parseFloat(css[name]) || 0), 0);
  const inset = css.boxSizing === 'border-box';
  return {
    width: px('width') - (inset ? px('paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth') : 0),
    height: px('height') - (inset ? px('paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth') : 0),
  };
};

// ─── Fonts ───────────────────────────────────────────────────────────────────

/** Faces of these families that are on their way. Measuring has requested them. */
const loadingFaces = (families) => {
  const faces = [];
  for (const face of document.fonts ?? []) {
    if (face.status !== 'loading') continue;
    const name = face.family.replace(/["']/g, '');
    if (families.some((family) => family.includes(name))) faces.push(face);
  }
  return faces.length ? faces : NO_FACES;
};

const awaited = new WeakSet();
const refitWhenLoaded = (face) => {
  if (awaited.has(face)) return;
  awaited.add(face);
  face.loaded.then(refitAll, refitAll);
};
