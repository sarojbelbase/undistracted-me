/**
 * The signs inside a line of a note: which ** == ++ mark words and which are text.
 *
 * Lexical reads and writes strict markdown. A note is what somebody typed: a==b,
 * C:\-x, my_file, **Time:**5pm. `readable` prepares a stored note for Lexical and
 * `tidy` takes out what Lexical added, so the note keeps the text people see on the
 * card.
 *
 * Strings only: the preview uses this file and has to stay free of Lexical.
 */
import { addressesIn } from './address';

const LETTER = /[\p{L}\p{M}\p{N}]/u;
const isSpace = (ch) => ch === undefined || /\s/.test(ch);
const isLetter = (ch) => ch !== undefined && LETTER.test(ch);
const isPunct = (ch) => !isSpace(ch) && !isLetter(ch);
const SIGNS = '*_~`=+';

// A code span and the address of a link are kept as they are: a backslash in
// there is part of what was typed.
const KEPT = '\0';
const CODE_SPAN = /(`+)(?!`)[^\n]*?[^`]\1(?!`)/y;
const ADDRESS = /\]\((?:\\.|[^\\)])*\)/y;

/** A web address typed in the text: https://a.com/x?a==b&c=*1* has no signs in it. */
function addressAt(line, i) {
  if (!/^(https?:|www\.)/i.test(line.slice(i, i + 6)) || isLetter(line[i - 1])) return null;
  const sign = /(\*{1,3}|_{1,2}|~~|==|\+\+)$/.exec(line.slice(0, i))?.[0];
  const ends = ['](', sign].map((end) => (end ? line.indexOf(end, i) : -1)).filter((at) => at > 0);
  const rest = line.slice(i, Math.min(line.length, ...ends));
  const [found] = addressesIn(rest);
  if (found?.from !== 0) return null;
  const address = found.text.replace(/(\\?[=+*_~]|\\)+$/, '');
  // A sign at the end is part of the address if the address has its pair: x=*1*.
  const last = /^(\\?[*_~=+])+/.exec(rest.slice(address.length))?.[0] ?? '';
  const plain = (text) => text.replaceAll('\\', '');
  return last && plain(address).includes(plain(last)) ? address + last : address;
}

function keptAt(line, i) {
  const shape = (line[i] === '`' && CODE_SPAN) || (line[i] === ']' && ADDRESS) || null;
  if (!shape) return null;
  shape.lastIndex = i;
  return shape.exec(line)?.[0] ?? null;
}

/** A backslash before = or + only counts next to another one: \+ alone is what somebody typed. */
const isSign = (line, i) => SIGNS.includes(line[i])
  && (!'=+'.includes(line[i]) || line[i + 1] === line[i] || line.slice(i + 1, i + 3) === `\\${line[i]}`
    || line[i - 2] === line[i]);

/**
 * One line as characters. `soft` ones had a backslash before them, `bound` ones are
 * backslashes typed right before a sign.
 */
function charsOf(line) {
  const chars = [];
  for (let i = 0; i < line.length; i++) {
    const kept = keptAt(line, i);
    if (kept) {
      chars.push({ ch: KEPT, raw: kept });
      i += kept.length - 1;
      continue;
    }
    const address = addressAt(line, i);
    if (address) {
      chars.push({ ch: KEPT, raw: address, address });
      i += address.length - 1;
      continue;
    }
    if (line[i] !== '\\') {
      chars.push({ ch: line[i], raw: line[i] });
      continue;
    }
    let end = i;
    while (line[end] === '\\') end++;
    const signNext = line[end] !== undefined && isSign(line, end);
    const count = end - i;
    if (signNext) {
      if (count > 1) chars.push({ ch: '\\', raw: line.slice(i, end - (count % 2)), bound: true });
      if (count % 2) {
        chars.push({ ch: line[end], raw: `\\${line[end]}`, soft: true });
        end++;
      }
    } else chars.push({ ch: '\\', raw: line.slice(i, end), typed: true });
    i = end - 1;
  }
  return chars;
}

/** Runs of the same sign, with what each could do. A backslash is ignored if `all`. */
function runsOf(chars, all) {
  const runs = [];
  const sign = (i, ch) => chars[i]?.ch === ch && (all || !chars[i].soft);
  for (let i = 0; i < chars.length; i++) {
    const { ch } = chars[i];
    if (!SIGNS.includes(ch) || !sign(i, ch)) continue;
    let end = i;
    while (sign(end + 1, ch)) end++;
    const before = chars[i - 1]?.ch;
    const after = chars[end + 1]?.ch;
    const alone = '~=+'.includes(ch) && end === i;
    runs.push({
      ch,
      from: i,
      to: end,
      inWord: isLetter(before) && isLetter(after),
      opens: ch !== '`' && !alone && !isSpace(after) && !(ch === '_' && isLetter(before)),
      closes: ch !== '`' && !alone && !isSpace(before) && !(ch === '_' && isLetter(after)),
    });
    i = end;
  }
  return runs;
}

/**
 * == and ++ stand in ordinary text too: a==b && c==d, C++11 and C++14. Between two
 * words they only mark a part of one word: re==write==n. Returns the runs that mark
 * something and the ones that would, but are text.
 */
function wordMarks(chars, runs) {
  const marks = new Set();
  const text = new Set();
  for (const ch of '=+') {
    const open = [];
    for (const run of runs) {
      if (run.ch !== ch) continue;
      const last = open.at(-1);
      if (last && run.closes) {
        const between = chars.slice(last.to + 1, run.from);
        if (!(last.inWord && run.inWord && between.some((c) => isSpace(c.ch)))) {
          marks.add(last).add(run);
          open.pop();
          continue;
        }
        text.add(open.pop());
      }
      if (run.opens) open.push(run);
    }
  }
  return { marks, text };
}

// ── Several lines in one item ───────────────────────────────────────────────

/**
 * Stands for a line break inside a list item while the item is one line. A space, so
 * signs beside it are read as at the end of a line. Lexical takes only real spaces for
 * one (Zs), and nobody types this one: it is from the Ogham script.
 */
export const BREAK = '\u1680';
/** Between a number and its dot, so Lexical leaves them alone. */
export const HOLD = '\u0001';
const ITEM = /^( *)(?:[-*+] |\d{1,9}\. )/;

const columnOf = (line) => ITEM.exec(line)?.[0].length ?? 0;

/** Tells for one line after another if it belongs to a block of code: 'open', 'in', 'close' or ''. */
function codeLines() {
  let fence = 0;
  return (line) => {
    const ticks = /^\s*(`{3,})/.exec(line)?.[1].length;
    if (fence) {
      if (!(ticks >= fence) || line.trim() !== '`'.repeat(ticks)) return 'in';
      fence = 0;
      return 'close';
    }
    if (ticks) fence = ticks;
    return ticks ? 'open' : '';
  };
}

/** Lexical drops empty lines at the end of a block of code. As breaks on the line before they stay. */
function holdCodeEnds(text) {
  if (!/^\n+\s*`{3}/m.test(text)) return text;
  const isCode = codeLines();
  const out = [];
  let start = 0;
  for (const line of text.split('\n')) {
    const part = isCode(line);
    if (part === 'open') start = out.length;
    if (part === 'close') {
      while (out.at(-1) === '' && out.length - 1 > start + 1) {
        out.pop();
        out[out.length - 1] += BREAK;
      }
    }
    out.push(line);
  }
  return out.join('\n');
}

/** Under an item a sign would start an item or code of its own, so it has a backslash there: `\- b`. */
const signUnder = (text) => text.replace(/^(\s*)(?=\\*(?:[-*+] |`{3}))|^(\s*\d{1,9})(?=\\*\. )/, '$&\\');
const plainUnder = (text) => text.replace(/^(\s*)\\(?=\\*(?:[-*+] |`{3}))|^(\s*\d{1,9})\\(?=\\*\. )/, '$1$2');

/** A line that starts where the words of the item above it start belongs to that item. */
function joinItems(text) {
  if (!/^ {2,}/m.test(text)) return text;
  const out = [];
  const isCode = codeLines();
  let column = 0;
  for (const line of text.split('\n')) {
    const code = isCode(line);
    if (column && !code && !ITEM.test(line) && line.startsWith(' '.repeat(column))) {
      out[out.length - 1] += BREAK + plainUnder(line.slice(column));
      continue;
    }
    column = code ? 0 : columnOf(line);
    out.push(line);
  }
  return out.join('\n');
}

function splitItems(text) {
  const isCode = codeLines();
  let column = 0;
  return text.split('\n').map((line) => {
    const code = isCode(line);
    // A line of text that is so far in would slip into the item above it. A hard space holds it back.
    const slips = !code && column && !ITEM.test(line) && line.startsWith(' '.repeat(column));
    column = code ? 0 : columnOf(line);
    if (slips) return `\u00a0${line.slice(1)}`;
    return line.split(BREAK).map((part, i) => (i ? ' '.repeat(column) + signUnder(part) : part)).join('\n');
  }).join('\n');
}

// ── Reading ─────────────────────────────────────────────────────────────────

/** `\# x` and `1\. x`: text that would be a heading or a list. One backslash is for that, more were typed. */
const TEXT_START = /^(?:(\\+)(?=#{1,6}\s|>\s|-{3,}\s*$)|\s*(\\+)(?=[-+]\s|\[[ xX]?\]\s)|\s*\d{1,9}(\\+)(?=\.\s))/;

const reference = (ch) => `&#${ch.codePointAt(0)};`;
/** A character as a number. Of an address only the first letter: &#119;ww.a.com. */
const asNumber = (c) => (c.address ? reference(c.raw[0]) + c.raw.slice(1) : reference(c.ch));
const REFERENCE = /&#\d{1,7};/;

/**
 * **Time:**5pm. Markdown does not close a sign between punctuation and a letter, but
 * people type it and the bar makes it. Written as a number the letter counts as
 * punctuation, and Lexical turns it back into the letter.
 */
function closeAtLetters(chars) {
  const groups = [];
  for (let i = 0; i < chars.length; i++) {
    const at = i;
    while (chars[i] && !chars[i].soft && '*=+~'.includes(chars[i].ch)) i++;
    if (i === at) continue;
    const text = chars.slice(at, i).map((c) => c.ch).join('');
    const signs = text.match(/\*{1,3}|==|\+\+|~~/g) ?? [];
    if (signs.join('') !== text) continue;
    const before = chars[at - 1]?.address?.at(-1) ?? chars[at - 1]?.ch;
    const after = chars[i]?.address?.[0] ?? chars[i]?.ch;
    groups.push({
      from: at,
      to: i - 1,
      text,
      mirror: signs.toReversed().join(''),
      opens: !isSpace(after) && (!isPunct(after) || !isLetter(before)),
      closes: !isSpace(before) && (!isPunct(before) || !isLetter(after)),
      // Not for * and ++: 2*(3)*4 and i++;j++ are text.
      opensLate: isLetter(before) && isPunct(after) && signs.every((s) => s !== '*' && s !== '++'),
      closesEarly: isPunct(before) && isLetter(after),
    });
  }
  groups.forEach((close, n) => {
    if (!close.closes && !close.closesEarly) return;
    const open = groups.slice(0, n).findLast((g) => !g.used && g.text === close.mirror && (g.opens || g.opensLate));
    if (!open) return;
    const late = !open.opens;
    if (late && chars.slice(open.to + 1, close.from).some((c) => isSpace(c.ch))) return;
    if (late) chars[open.from - 1].raw = reference(chars[open.from - 1].ch);
    if (!close.closes) chars[close.to + 1].raw = asNumber(chars[close.to + 1]);
    open.used = true;
    close.used = true;
  });
}

const nextToSign = (line, from, to) => /[*=+~`_]/.test(line[from - 1] ?? '') || /[*=+~`_]/.test(line[to] ?? '');
/** &#65; in a note is those five letters, unless it was written for a sign beside it. */
const eachReference = (line, change) => line.replace(/(?:\\?&#\d{1,7};)+/g, (found, at) => (
  nextToSign(line, at, at + found.length) ? found : found.replace(/\\?&#\d+;/g, change)));

function readableLine(source) {
  if (!/[\\*=+~]|&#|https?:|www\./i.test(source)) return source;
  const start = TEXT_START.exec(source);
  if (start) return start[0] + (start[1] ?? start[2] ?? start[3]).slice(1) + readableLine(source.slice(start[0].length));
  const line = eachReference(source, (found) => (found[0] === '\\' ? found : `\\${found}`));
  const chars = charsOf(line);
  const isLabel = line.includes('](');
  chars.forEach((c, i) => {
    if (c.address) c.raw = c.address.replace(/\\?([*_~=+`])/g, '\\$1');
    if (!c.typed) return;
    const rest = chars.slice(i + 1, i + 12).map((x) => x.raw).join('');
    const ours = c.raw === '\\' && ((isLabel && /^[[\]]/.test(rest)) || (rest[0] === '&' && REFERENCE.exec(rest)?.index === 0));
    if (!ours) c.raw += c.raw;
  });
  for (const run of wordMarks(chars, runsOf(chars)).text) {
    for (const c of chars.slice(run.from, run.to + 1)) {
      c.raw = `\\${c.ch}`;
      c.soft = true;
    }
  }
  closeAtLetters(chars);
  return chars.map((c) => c.raw).join('');
}

/** Every line that is not in a code block. */
function eachLine(markdown, change) {
  const isCode = codeLines();
  return markdown.split('\n').map((line) => (isCode(line) ? line : change(line))).join('\n');
}

/** A stored note the way Lexical has to get it. */
export const readable = (note) => eachLine(joinItems(holdCodeEnds(note.replace(/\r\n?/g, '\n'))), readableLine);

/** What `readable` put in, taken out again. For the preview, on a piece without signs. */
export const plainText = (text) => text.replace(
  /\\([!-/:-@[-`{-~])|&#(\d{1,7});/g,
  (_found, sign, code) => sign ?? String.fromCodePoint(Number(code)),
);

// ── Writing ─────────────────────────────────────────────────────────────────

/** Text of one node, with a backslash before what would read as a sign. Lexical adds its own for * _ ` ~. */
export function escapeWords(text, { highlight = false, underline = false } = {}) {
  const each = (run) => run.replace(/./g, '\\$&');
  let safe = text.replace(/={2,}|\+{2,}/g, each).replace(/&#(?=\d{1,7};)/g, '\\&#');
  if (highlight) safe = safe.replace(/^=|(?<!\\)=$/g, each);
  if (underline) safe = safe.replace(/^\+|(?<!\\)\+$/g, each);
  return safe;
}

function withoutBackslashes(line) {
  const chars = charsOf(line);
  for (const c of chars) if (c.address) c.raw = c.address.replace(/\\([*_~=+`])/g, '$1');
  if (!chars.some((c) => c.soft) || chars.some((c) => c.bound)) return chars.map((c) => c.raw).join('');
  const text = chars.map((c) => c.ch).join('');
  // Without the backslash this line would become a rule or a code block.
  if (/^\s*(\*{3,}|_{3,})\s*$/.test(text) || /^\s*`{3}/.test(text)) return line;
  const runs = runsOf(chars, true);
  const { marks } = wordMarks(chars, runs);
  const softMark = new Set([...marks].filter((r) => chars.slice(r.from, r.to + 1).some((c) => c.soft)).map((r) => r.ch));
  runs.forEach((run, n) => {
    const same = (other) => other.ch === run.ch;
    const pairs = '=+'.includes(run.ch)
      ? softMark.has(run.ch)
      : (run.opens && runs.some((r, m) => m > n && same(r) && r.closes))
        || (run.closes && runs.some((r, m) => m < n && same(r) && r.opens));
    // Backticks pair up with any other backtick, so only a single one is safe.
    const nearCode = run.ch === '`' && line.split('`').length > run.to - run.from + 2;
    const startsAList = run.ch === '*' && isSpace(chars[run.to + 1]?.ch) && text.slice(0, run.from).trim() === '';
    const all = chars.slice(run.from, run.to + 1);
    if (pairs || nearCode || startsAList || all.some((c) => !c.soft)) return;
    for (const c of all) c.raw = c.ch;
  });
  return chars.map((c) => c.raw).join('');
}

/** Lexical breaks up an address beside a sign (https&#58;//). `readable` knows an address, so it can stay whole. */
const wholeAddresses = (line) => line
  .replace(/&#(104|72|119|87);(?=ttps?(?::|&#58;)\/\/|ww(?:\.|&#46;))/gi, (_found, code) => String.fromCharCode(Number(code)))
  .replace(/(https?)&#58;(?=\/\/)/gi, '$1:')
  .replace(/(www)&#46;/gi, '$1.');

/** Text that would read as another kind of line (`isOther`), with the backslash that stops it. */
export const asText = (line, isOther) => {
  const [start, number] = /^\s*(\d{1,9})?/.exec(line);
  const rest = line.slice(start.length);
  const sign = rest.replace(number ? /^\\+(?=\.)/ : /^\\+(?=[#>+[-])/, '');
  return isOther(start + sign) ? `${start}\\${rest}` : line;
};

/** The numbers Lexical wrote for letters beside a sign, as letters where they are read the same. */
function withoutReferences(line) {
  if (!REFERENCE.test(line)) return line;
  const clean = line.replace(/(?<!\\)&#(\d{1,7});/g, (_found, code) => String.fromCodePoint(Number(code)));
  const chars = charsOf(clean);
  closeAtLetters(chars);
  return chars.map((c) => c.raw).join('') === line ? clean : line;
}

/** So does a backslash or a space at the end of a line, where strict markdown reads a line break. */
const plainEnds = (line) => line.replace(/(?<!\\)&#(92|32);(?=\u1680|$)/g, (_found, code) => String.fromCharCode(Number(code)));

/** A mark from inside one word to inside another would read as two comparisons. The letter before it as a number tells them apart. Text still has its backslashes here. */
function markAcrossWords(line) {
  if (!/==|\+\+/.test(line)) return line;
  const chars = charsOf(line);
  const { text } = wordMarks(chars, runsOf(chars));
  for (const run of text) chars[run.from - 1].raw = reference(chars[run.from - 1].ch);
  return chars.map((c) => c.raw).join('');
}

/**
 * A note the way it is stored: Lexical puts a backslash before every * _ ` ~ in the
 * text, needed or not, and the card would show them. Only those that keep two signs
 * from pairing up stay.
 */
export function tidy(markdown) {
  return splitItems(eachLine(markdown.replaceAll(HOLD, ''), (line) => eachReference(
    withoutReferences(withoutBackslashes(markAcrossWords(wholeAddresses(plainEnds(line))))),
    (found) => found.replace(/^\\/, ''),
  )));
}
