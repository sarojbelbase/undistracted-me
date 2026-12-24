/**
 * What a note is on disk and what the editor holds, in both directions.
 *
 * A note is plain text with markdown signs. The card shows that text as it is, so
 * the editor has to give back what it was given: one line is one paragraph, an
 * empty line stays an empty line and no sign is added that nobody typed.
 *
 * Pure: no React and no DOM, so the round trip can be tested on its own.
 */
import {
  $convertFromMarkdownString,
  $convertSelectionToMarkdownString,
  $convertToMarkdownString,
  $generateNodesFromMarkdownString,
  BOLD_ITALIC_STAR,
  BOLD_ITALIC_UNDERSCORE,
  BOLD_STAR,
  BOLD_UNDERSCORE,
  CHECK_LIST,
  CODE,
  HEADING,
  HIGHLIGHT as MARKER,
  INLINE_CODE,
  ITALIC_STAR,
  ITALIC_UNDERSCORE,
  LINK,
  ORDERED_LIST,
  QUOTE,
  STRIKETHROUGH,
  UNORDERED_LIST,
} from '@lexical/markdown';
import {
  $createHorizontalRuleNode,
  $isHorizontalRuleNode,
  HorizontalRuleNode,
} from '@lexical/react/LexicalHorizontalRuleNode';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { ListItemNode, ListNode } from '@lexical/list';
import { CodeHighlightNode, CodeNode } from '@lexical/code';
import { AutoLinkNode, LinkNode } from '@lexical/link';
import { $createParagraphNode, $getRoot, $isParagraphNode } from 'lexical';

export const NODES = [
  HeadingNode, QuoteNode, ListNode, ListItemNode, CodeNode, CodeHighlightNode,
  LinkNode, AutoLinkNode, HorizontalRuleNode,
];

/** `---` on a line of its own. The caret goes to the line under it. */
const RULE = {
  type: 'element',
  dependencies: [HorizontalRuleNode],
  regExp: /^(-{3,}|\*{3,}|_{3,})\s*$/,
  triggerOnEnter: true,
  export: (node) => ($isHorizontalRuleNode(node) ? '---' : null),
  replace: (parent, _children, _match, isImport) => {
    const rule = $createHorizontalRuleNode();
    if (isImport) {
      parent.replace(rule);
      return;
    }
    if (!$isParagraphNode(parent)) return false;
    parent.insertBefore(rule);
    parent.selectStart();
  },
};

// Only around whole words, so `a==b` and `i++` stay what they are.
const HIGHLIGHT = { ...MARKER, intraword: false };
const UNDERLINE = { type: 'text-format', format: ['underline'], tag: '++', intraword: false };

/** The order matters: a longer sign comes before the shorter one it starts with. */
export const TRANSFORMERS = [
  CHECK_LIST, HEADING, QUOTE, UNORDERED_LIST, ORDERED_LIST, RULE,
  CODE,
  INLINE_CODE, BOLD_ITALIC_STAR, BOLD_ITALIC_UNDERSCORE, BOLD_STAR, BOLD_UNDERSCORE,
  HIGHLIGHT, UNDERLINE, STRIKETHROUGH, ITALIC_STAR, ITALIC_UNDERSCORE,
  LINK,
];

const LINE_BY_LINE = { shouldPreserveNewLines: true, punctuation: 'cjk-friendly' };

/** Fill the editor with a note. */
export function $readNote(text) {
  $convertFromMarkdownString(text ?? '', TRANSFORMERS, undefined, LINE_BY_LINE);
  const root = $getRoot();
  if (root.isEmpty()) root.append($createParagraphNode());
}

/** A piece of markdown as nodes, for a paste. */
export const $nodesOf = (text) => $generateNodesFromMarkdownString(text, TRANSFORMERS, LINE_BY_LINE);

/** The note as text. */
export function $writeNote() {
  return tidy($convertToMarkdownString(TRANSFORMERS, undefined, LINE_BY_LINE));
}

/** The selected part as text, for the clipboard. */
export function $writeSelection(selection) {
  return tidy($convertSelectionToMarkdownString(TRANSFORMERS, selection, LINE_BY_LINE));
}

// Signs that say a pasted text was written as markdown. A lone * or _ does not.
const BLOCK_SIGN = /^\s*(#{1,6}\s+\S|>\s?\S|[-*+]\s+\S|\d{1,9}\.\s+\S|\[[ xX]?\]\s+\S|`{3}|(-{3,}|\*{3,}|_{3,})\s*$)/m;
const INLINE_SIGN = /\*\*[^\s*][^\n]*?\*\*|~~[^\s~][^\n]*?~~|==[^\s=][^\n]*?==|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/;
export const isMarkdown = (text) => BLOCK_SIGN.test(text) || INLINE_SIGN.test(text);

// ── Backslashes ─────────────────────────────────────────────────────────────
// The exporter puts a backslash before every * _ ` and ~ in the text, needed or
// not, and the card would show them: my\_file, 2 \* 3. Only the ones that keep
// two signs from pairing up are kept.

const LETTER = /[\p{L}\p{M}\p{N}]/u;
const isSpace = (ch) => ch === undefined || /\s/.test(ch);
const isLetter = (ch) => ch !== undefined && LETTER.test(ch);
const SIGNS = '*_~`';

// A code span and the address of a link are kept as they are: a backslash in
// there is part of what was typed.
const KEPT = '\0';
const CODE_SPAN = /(`+)(?!`)[^\n]*?[^`]\1(?!`)/y;
const ADDRESS = /\]\((?:\\.|[^\\)])*\)/y;
function keptAt(line, i) {
  const shape = (line[i] === '`' && CODE_SPAN) || (line[i] === ']' && ADDRESS) || null;
  if (!shape) return null;
  shape.lastIndex = i;
  return shape.exec(line)?.[0] ?? null;
}

/** One line as characters, each knowing if a lone backslash stood before it. Null: leave the line. */
function readLine(line) {
  const chars = [];
  for (let i = 0; i < line.length; i++) {
    const kept = keptAt(line, i);
    if (kept) {
      chars.push({ ch: KEPT, raw: kept, soft: false });
      i += kept.length - 1;
      continue;
    }
    if (line[i] !== '\\') {
      chars.push({ ch: line[i], raw: line[i], soft: false });
      continue;
    }
    let end = i;
    while (line[end] === '\\') end++;
    const next = line[end];
    if (end - i === 1 && next && SIGNS.includes(next)) {
      chars.push({ ch: next, raw: `\\${next}`, soft: true });
      i = end;
    } else {
      // Typed right before a sign: too close to tell the two kinds apart.
      if (next && SIGNS.includes(next)) return null;
      chars.push({ ch: '\\', raw: line.slice(i, end), soft: false });
      i = end - 1;
    }
  }
  return chars;
}

/** Runs of the same sign, with what each could do if it had no backslash. */
function runsOf(chars) {
  const runs = [];
  for (let i = 0; i < chars.length; i++) {
    const { ch } = chars[i];
    if (!SIGNS.includes(ch)) continue;
    let end = i;
    while (chars[end + 1]?.ch === ch) end++;
    const before = chars[i - 1]?.ch;
    const after = chars[end + 1]?.ch;
    const run = { ch, from: i, to: end };
    if (ch === '`' || (ch === '~' && end === i)) {
      run.opens = false;
      run.closes = false;
    } else {
      run.opens = !isSpace(after) && !(ch === '_' && isLetter(before));
      run.closes = !isSpace(before) && !(ch === '_' && isLetter(after));
    }
    runs.push(run);
    i = end;
  }
  return runs;
}

function tidyLine(line) {
  if (!line.includes('\\')) return line;
  const chars = readLine(line);
  if (!chars?.some((c) => c.soft)) return line;
  const runs = runsOf(chars);
  const text = chars.map((c) => c.ch).join('');
  // Without the backslash this line would become a rule or a code block.
  if (/^\s*(\*{3,}|_{3,})\s*$/.test(text) || /^\s*`{3}/.test(text)) return line;
  runs.forEach((run, n) => {
    const same = (other) => other.ch === run.ch;
    const pairs = (run.opens && runs.some((r, m) => m > n && same(r) && r.closes))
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

/** Exported for the tests. */
export function tidy(markdown) {
  if (!markdown.includes('\\')) return markdown;
  let fence = null;
  return markdown.split('\n').map((line) => {
    const ticks = /^\s*(`{3,})/.exec(line)?.[1].length;
    if (fence) {
      if (ticks >= fence && line.trim() === '`'.repeat(ticks)) fence = null;
      return line;
    }
    if (ticks) {
      fence = ticks;
      return line;
    }
    return tidyLine(line);
  }).join('\n');
}
