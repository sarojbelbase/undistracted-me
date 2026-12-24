/**
 * The kinds of line a note can have, and how to turn one into another. The Format
 * menu and the bar on selected text both use this list.
 */
import { $createCodeNode, $isCodeNode } from '@lexical/code';
import {
  $isListItemNode, $isListNode,
  INSERT_CHECK_LIST_COMMAND, INSERT_ORDERED_LIST_COMMAND, INSERT_UNORDERED_LIST_COMMAND,
} from '@lexical/list';
import { $createHorizontalRuleNode, $isHorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { $createHeadingNode, $createQuoteNode, $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import { $setBlocksType } from '@lexical/selection';
import { $createParagraphNode, $getRoot, $getSelection, $isParagraphNode, $isRangeSelection } from 'lexical';

const LISTS = {
  bullet: INSERT_UNORDERED_LIST_COMMAND,
  number: INSERT_ORDERED_LIST_COMMAND,
  check: INSERT_CHECK_LIST_COMMAND,
};

const MAKE = {
  text: () => $createParagraphNode(),
  h1: () => $createHeadingNode('h1'),
  h2: () => $createHeadingNode('h2'),
  h3: () => $createHeadingNode('h3'),
  quote: () => $createQuoteNode(),
};

/** The nearest parent, or the node itself, that `test` says yes to. */
export function $closest(node, test) {
  for (let at = node; at; at = at.getParent()) if (test(at)) return at;
  return null;
}

/** Which kind of line the selection starts in: an id of NOTES_COPY.format.blocks, or null. */
export function $blockOf(selection = $getSelection()) {
  if (!$isRangeSelection(selection)) return null;
  const node = selection.anchor.getNode();
  const item = $closest(node, $isListItemNode);
  if (item) return $closest(item, $isListNode)?.getListType() ?? null;
  const block = $closest(node, (n) => $isHeadingNode(n) || $isQuoteNode(n) || $isCodeNode(n) || $isParagraphNode(n));
  if (!block) return null;
  if ($isHeadingNode(block)) return block.getTag();
  if ($isQuoteNode(block)) return 'quote';
  return $isCodeNode(block) ? 'code' : 'text';
}

/** The text of the selected lines as one block of code. */
function $makeCode(selection) {
  const lines = selection.isCollapsed()
    ? [selection.anchor.getNode().getTopLevelElement()]
    : [...new Set(selection.getNodes().map((n) => n.getTopLevelElement()))];
  const blocks = lines.filter((n) => n && !$isHorizontalRuleNode(n));
  if (!blocks.length) return;
  const code = $createCodeNode();
  const text = blocks.map((b) => (
    // A list has blank lines between its items as text; code has not.
    $isListNode(b) ? b.getTextContent().replace(/\n{2,}/g, '\n') : b.getTextContent()
  )).join('\n');
  blocks[0].insertBefore(code);
  for (const block of blocks) block.remove();
  const at = code.selectStart();
  at.insertRawText(text);
}

/** A line under the text, with the caret on a new line below it. */
function $insertRule(selection) {
  const block = selection.anchor.getNode().getTopLevelElement() ?? $getRoot().getLastChild();
  const rule = $createHorizontalRuleNode();
  if ($isParagraphNode(block) && block.isEmpty()) {
    block.insertBefore(rule);
    block.selectStart();
    return;
  }
  const next = $createParagraphNode();
  if (block) block.insertAfter(rule);
  else $getRoot().append(rule);
  rule.insertAfter(next);
  next.selectStart();
}

/** Turn the selected lines into `kind`. The same kind again turns them back into text. */
export function setBlock(editor, kind) {
  let list = null;
  editor.update(() => {
    if (!$isRangeSelection($getSelection())) $getRoot().selectEnd();
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return;
    if (kind === 'rule') {
      $insertRule(selection);
      return;
    }
    const now = $blockOf(selection);
    const next = now === kind ? 'text' : kind;
    if (next === 'code') $makeCode(selection);
    else if (LISTS[next]) {
      // Code keeps its line breaks when it becomes text first.
      if (now === 'code') $setBlocksType(selection, MAKE.text);
      list = LISTS[next];
    } else $setBlocksType(selection, MAKE[next]);
  }, { discrete: true });
  if (list) editor.dispatchCommand(list, undefined);
}
