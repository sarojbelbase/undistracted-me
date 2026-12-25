/**
 * A date written in the name of something ("Call Maya Fri 7pm"): the words are
 * marked in the field, the date fields fill from them and they leave the name when
 * it is saved. Clicking them, Backspace right after them or "Keep as text" turns
 * them back into words. Settings > General switches it off.
 *
 *   const read = useTitleDate(title, { want: 'datetime', initial });
 *   <TitleInput value={title} onChange={setTitle} read={read} />
 *   <KeepAsText read={read} />
 *
 * `read.found` is what utilities/typedDate.js says, or null; `read.of(text)` reads
 * another text the same way, for a state updater.
 */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TYPED_DATE } from '../../constants/copy';
import { useSettingsStore } from '../../store';
import { readTitle } from '../../utilities/typedDate';
import { Button } from './Button';
import { Input } from './Input';

export function useTitleDate(title, { want, initial = '' } = {}) {
  const on = useSettingsStore((s) => s.titleDates);
  const clock24 = (useSettingsStore((s) => s.clockFormat) || '24h') === '24h';
  const [kept, setKept] = useState([]);

  // The words that were read, each piece on its own.
  const piecesOf = (text, { spans }) => spans.map(([from, to]) => text.slice(from, to).trim().toLowerCase());

  // A saved name was left that way on purpose: none of its words are read again.
  const own = useMemo(() => {
    const said = [];
    for (let i = 0; initial && i < 5; i += 1) {
      const found = readTitle(initial, { want, clock24, skip: said });
      if (!found) break;
      said.push(...piecesOf(initial, found));
    }
    return said;
  }, [initial, want, clock24]);

  const of = (text) => (on ? readTitle(text, { want, clock24, skip: [...own, ...kept] }) : null);
  const found = of(title);
  return { found, of, keep: () => found && setKept((list) => [...list, ...piecesOf(title, found)]) };
}

/** "Fri, Dec 26, 19:00", where no date field shows what was read. */
const spoken = ({ date, time }) => {
  const day = new Date(`${date}T00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return time ? `${day}, ${time}` : day;
};

/** `chip` shows the date that was read, for a place with no date field. */
export const KeepAsText = ({ read, chip = false }) => (
  <>
    {read.found ? (
      <Button
        variant="bare"
        className={chip ? 'um-title-read__chip' : 'um-title-read__keep'}
        aria-label={chip ? TYPED_DATE.keep(read.found.words) : undefined}
        title={chip ? TYPED_DATE.keep(read.found.words) : undefined}
        onClick={read.keep}
      >
        {chip ? <>{spoken(read.found)}<span aria-hidden="true">×</span></> : TYPED_DATE.keep(read.found.words)}
      </Button>
    ) : null}
    <span className="sr-only" role="status">{read.found ? TYPED_DATE.read(spoken(read.found)) : ''}</span>
  </>
);

/** The text again behind nothing, with a tint under the words that were read. */
const marked = (text, spans) => {
  const parts = [];
  let at = 0;
  for (const [from, to] of spans) {
    parts.push(text.slice(at, from), <mark key={from}>{text.slice(from, to)}</mark>);
    at = to;
  }
  parts.push(text.slice(at));
  return parts;
};

export const TitleInput = ({ value, onChange, read, onKeyDown, ...rest }) => {
  const wrap = useRef(null);
  const field = useRef(null);
  const marks = useRef(null);
  const spans = read.found?.spans;

  // Lies exactly on the input, letter for letter.
  const place = () => {
    const input = field.current;
    const over = marks.current;
    if (!input || !over) return;
    let left = 0;
    let top = 0;
    for (let el = input; el && el !== wrap.current; el = el.offsetParent) {
      left += el.offsetLeft + (el === input ? 0 : el.clientLeft);
      top += el.offsetTop + (el === input ? 0 : el.clientTop);
    }
    const look = getComputedStyle(input);
    Object.assign(over.style, {
      left: `${left}px`, top: `${top}px`, width: `${input.offsetWidth}px`, height: `${input.offsetHeight}px`,
      lineHeight: `${input.offsetHeight}px`, padding: look.padding, letterSpacing: look.letterSpacing,
      // Part by part: Firefox gives no `font` shorthand back.
      fontFamily: look.fontFamily, fontSize: look.fontSize, fontWeight: look.fontWeight, fontStyle: look.fontStyle,
    });
    over.scrollLeft = input.scrollLeft;
  };
  useLayoutEffect(place);

  const keyDown = (e) => {
    const input = e.currentTarget;
    const end = spans?.at(-1)?.[1];
    // Backspace right after the words takes them back as words, and deletes nothing.
    if (e.key === 'Backspace' && end && input.selectionStart === end && input.selectionEnd === end && !value.slice(end).trim()) {
      e.preventDefault();
      read.keep();
      return;
    }
    onKeyDown?.(e);
  };
  const click = (e) => {
    const { selectionStart: a, selectionEnd: b } = e.currentTarget;
    if (a === b && spans?.some(([from, to]) => a > from && a < to)) read.keep();
  };

  return (
    <div className="um-title-read" ref={wrap}>
      <Input
        {...rest}
        ref={field}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={keyDown}
        onClick={click}
        onScroll={place}
        onSelect={place}
      />
      {spans ? <div className="um-title-read__marks" ref={marks} aria-hidden="true">{marked(value, spans)}</div> : null}
    </div>
  );
};
