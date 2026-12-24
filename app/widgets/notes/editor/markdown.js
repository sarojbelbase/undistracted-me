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
import {
  $copyNode, $createLineBreakNode, $createParagraphNode, $getRoot, $isElementNode, $isParagraphNode, $isTextNode,
} from 'lexical';
import { asText, BREAK, escapeWords, readable, tidy } from './signs';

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

/** For writing only: text that would read as == or ++ and a bracket in the words of a link. */
const WORDS = {
  type: 'text-match',
  dependencies: [],
  export: (node, _children, exportFormat) => {
    if (!$isTextNode(node) || node.hasFormat('code')) return null;
    const text = node.getTextContent();
    const safe = escapeWords(text, { highlight: node.hasFormat('highlight'), underline: node.hasFormat('underline') });
    return safe === text ? null : exportFormat(node, safe);
  },
};
const LINK_WORDS = {
  ...LINK,
  export: (node, exportChildren, exportFormat) => LINK.export(
    node,
    (parent) => exportChildren(parent).replace(/`+[^`]+`+|\\?[[\]]/g, (part) => (part.length > 1 ? part : `\\${part}`)),
    exportFormat,
  ),
};
/** An item stays one line until `tidy` is done with its signs. */
const itemOnOneLine = (list) => ({
  ...list,
  export: (node, exportChildren, ...rest) => list.export(node, (item) => exportChildren(item).replaceAll('\n', BREAK), ...rest),
});
const LISTS = [CHECK_LIST, UNORDERED_LIST, ORDERED_LIST];
/** Text that starts with a sign: somebody undid the heading or the list it made. */
const STARTS = [HEADING, QUOTE, UNORDERED_LIST, ORDERED_LIST, CHECK_LIST, RULE].map((t) => t.regExp);
const isOtherLine = (line) => STARTS.some((start) => start.test(line));
const TEXT_LINE = {
  type: 'element',
  dependencies: [],
  export: (node, exportChildren) => ($isParagraphNode(node)
    ? exportChildren(node).split('\n').map((line) => asText(line, isOtherLine)).join('\n')
    : null),
};
const WRITERS = [
  TEXT_LINE,
  ...TRANSFORMERS.filter((t) => t !== LINK).map((t) => (LISTS.includes(t) ? itemOnOneLine(t) : t)),
  LINK_WORDS, WORDS,
];

const LINE_BY_LINE = { shouldPreserveNewLines: true, punctuation: 'cjk-friendly' };

function $breakLines(nodes) {
  for (const node of nodes) {
    if (!node.getTextContent().includes(BREAK)) continue;
    node.getTextContent().split(BREAK).forEach((part, i) => {
      if (i) node.insertBefore($createLineBreakNode());
      if (part) node.insertBefore($copyNode(node).setTextContent(part));
    });
    node.remove();
  }
}

/** Fill the editor with a note. */
export function $readNote(text) {
  $convertFromMarkdownString(readable(text ?? ''), TRANSFORMERS, undefined, LINE_BY_LINE);
  const root = $getRoot();
  $breakLines(root.getAllTextNodes());
  if (root.isEmpty()) root.append($createParagraphNode());
}

/** A piece of markdown as nodes, for a paste. */
export function $nodesOf(text) {
  const nodes = $generateNodesFromMarkdownString(readable(text), TRANSFORMERS, LINE_BY_LINE);
  $breakLines(nodes.flatMap((node) => ($isElementNode(node) ? node.getAllTextNodes() : [])));
  return nodes;
}

/** The note as text. */
export function $writeNote() {
  return tidy($convertToMarkdownString(WRITERS, undefined, LINE_BY_LINE));
}

/** The selected part as text, for the clipboard. */
export function $writeSelection(selection) {
  return tidy($convertSelectionToMarkdownString(WRITERS, selection, LINE_BY_LINE));
}

// Signs that say a pasted text was written as markdown. A lone * or _ does not.
const BLOCK_SIGN = /^\s*(#{1,6}\s+\S|>\s?\S|[-*+]\s+\S|\d{1,9}\.\s+\S|\[[ xX]?\]\s+\S|`{3}|(-{3,}|\*{3,}|_{3,})\s*$)/m;
const INLINE_SIGN = /\*\*[^\s*][^\n]*?\*\*|~~[^\s~][^\n]*?~~|==[^\s=][^\n]*?==|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)/;
export const isMarkdown = (text) => BLOCK_SIGN.test(text) || INLINE_SIGN.test(text);
