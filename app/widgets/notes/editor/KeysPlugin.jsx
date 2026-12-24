/**
 * What the keyboard and a click do beyond plain typing: Tab in lists and code, the
 * way to the title and out of the last block, and the shortcuts Lexical has none for.
 */
import { useEffect } from 'react';
import { registerCodeIndentation } from '@lexical/code-core';
import { $isCodeNode } from '@lexical/code';
import { $createListNode, $isListItemNode, $isListNode } from '@lexical/list';
import { $isLinkNode } from '@lexical/link';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createQuoteNode, $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import {
  $copyNode,
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isDecoratorNode,
  $isNodeSelection,
  $isParagraphNode,
  $isRangeSelection,
  COMMAND_PRIORITY_HIGH,
  COMMAND_PRIORITY_NORMAL,
  FORMAT_TEXT_COMMAND,
  INDENT_CONTENT_COMMAND,
  INSERT_LINE_BREAK_COMMAND,
  INSERT_PARAGRAPH_COMMAND,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_DOWN_COMMAND,
  KEY_ENTER_COMMAND,
  KEY_TAB_COMMAND,
  LineBreakNode,
  mergeRegister,
  OUTDENT_CONTENT_COMMAND,
  TextNode,
} from 'lexical';
import { $closest } from './blocks';
import { $indentCode, $moveCode, $outdentCode } from './code';
import { isMod } from './keys';

const DEEPEST = 6; // how far a list can go in
const TAB_SPACES = 4;

const depthOf = (item) => {
  let depth = -1;
  for (let at = item; at; at = at.getParent()) if ($isListNode(at)) depth++;
  return depth;
};

/** Is the caret on the first line on screen? Asks the browser: a long line wraps. */
function onFirstLine(editor) {
  const first = editor.getRootElement()?.firstElementChild;
  const selection = globalThis.getSelection();
  if (!first || !selection?.rangeCount || !first.contains(selection.focusNode)) return false;
  const range = selection.getRangeAt(0);
  const caret = range.getClientRects()[0]
    ?? (selection.focusNode.nodeType === 1 ? selection.focusNode : selection.focusNode.parentElement).getBoundingClientRect();
  return caret.top - first.getBoundingClientRect().top < parseFloat(getComputedStyle(first).lineHeight) * 0.8;
}

function $onTab(event, editor) {
  const selection = $getSelection();
  if ($isRangeSelection(selection) && (event.shiftKey || !selection.isCollapsed())
    && (event.shiftKey ? $outdentCode() : $indentCode())) {
    event.preventDefault();
    return true;
  }
  const item = $isRangeSelection(selection) && $closest(selection.anchor.getNode(), $isListItemNode);
  if (!item) return false;
  const depth = depthOf(item);
  // At the left edge Shift+Tab leaves the note, so the keyboard is never stuck here.
  if (event.shiftKey && depth === 0) return false;
  event.preventDefault();
  if (event.shiftKey) editor.dispatchCommand(OUTDENT_CONTENT_COMMAND, undefined);
  else if (depth < DEEPEST) editor.dispatchCommand(INDENT_CONTENT_COMMAND, undefined);
  return true;
}

/** Alt and an arrow move the lines of code the selection is in. */
function $onAltArrow(event) {
  if (!event.altKey || event.shiftKey || !$moveCode(event.key === 'ArrowUp' ? -1 : 1)) return false;
  event.preventDefault();
  return true;
}

/** One line of a note is one paragraph, so Shift+Enter is a new one. Items, quotes and code can hold a break. */
function $onLineBreak(editor) {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  if (!$closest(selection.anchor.getNode(), (n) => $isParagraphNode(n) || $isHeadingNode(n))) return false;
  return editor.dispatchCommand(INSERT_PARAGRAPH_COMMAND, undefined);
}

/** Enter in the middle of a quote makes two lines of a quote. At its end it leaves it. */
function $splitQuote(event) {
  const selection = $getSelection();
  if (!event || hasModifier(event) || !$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const { anchor } = selection;
  const quote = $closest(anchor.getNode(), $isQuoteNode);
  if (!quote || quote.isEmpty()) return false;
  const last = quote.getLastDescendant();
  if (anchor.getNode().is(last) && anchor.offset === last.getTextContentSize()) return false;
  event.preventDefault();
  const rest = selection.insertParagraph();
  if ($isParagraphNode(rest)) rest.replace($createQuoteNode(), true);
  return true;
}

const hasModifier = (e) => e.shiftKey || e.altKey || e.ctrlKey || e.metaKey;

function $onUp(event, editor, onLeaveTop) {
  const selection = $getSelection();
  if (hasModifier(event) || !$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const first = $getRoot().getFirstChild();
  // Above code the first press makes a line to write on (registerCodeIndentation).
  if (!first || $isCodeNode(first) || !first.is(selection.anchor.getNode().getTopLevelElement())) return false;
  if (!onFirstLine(editor)) return false;
  event.preventDefault();
  onLeaveTop();
  return true;
}

function $onBackspace(event, onLeaveTop) {
  const selection = $getSelection();
  if (hasModifier(event) || !$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const first = $getRoot().getFirstChild();
  const { anchor } = selection;
  const node = anchor.getNode();
  if (anchor.offset !== 0 || !$isParagraphNode(first) || !(node.is(first) || node.is(first.getFirstDescendant()))) return false;
  event.preventDefault();
  onLeaveTop();
  return true;
}

/** Enter or arrow down on a selected line (`---`): write under it. */
function $belowRule(event) {
  const selection = $getSelection();
  if (!$isNodeSelection(selection)) return false;
  const rule = selection.getNodes().at(-1);
  if (!$isDecoratorNode(rule)) return false;
  const next = rule.getNextSibling();
  if (next && event?.key !== 'Enter') return false;
  event?.preventDefault();
  const line = $createParagraphNode();
  rule.insertAfter(line);
  line.selectStart();
  return true;
}

/** Ctrl+Enter ticks the line the caret is on. */
function $tick(event) {
  const selection = $getSelection();
  if (!event || !isMod(event) || !$isRangeSelection(selection)) return false;
  const item = $closest(selection.anchor.getNode(), $isListItemNode);
  if (!item || item.getParent()?.getListType() !== 'check') return false;
  event.preventDefault();
  item.toggleChecked();
  return true;
}

const BOX = /^\[([ xX])?\]\s/;
const isNested = (item) => $isListNode(item?.getFirstChild());

/** `- [ ] ` typed by hand is a list first and a checklist two signs later. */
function $boxInList(node) {
  const item = node.getParent();
  if (!$isListItemNode(item) || node.getPreviousSibling()) return;
  const list = item.getParent();
  const typed = BOX.exec(node.getTextContent());
  if (!typed || list?.getListType() !== 'bullet') return;

  const selection = $getSelection();
  const caret = $isRangeSelection(selection) && selection.anchor.key === node.getKey() ? selection.anchor.offset : null;
  node.setTextContent(node.getTextContent().slice(typed[0].length));
  if (caret !== null) {
    const at = Math.max(0, caret - typed[0].length);
    if (node.getTextContent()) node.select(at, at);
    else item.selectStart();
  }

  if ($isListItemNode(list.getParent()) || list.getChildrenSize() === 1) list.setListType('check');
  else {
    // Only this line, with what is under it.
    const after = item.getNextSiblings();
    const checks = $createListNode('check');
    list.insertAfter(checks);
    checks.append(item);
    while (isNested(after[0])) checks.append(after.shift());
    if (after.length) {
      const rest = $createListNode('bullet');
      checks.insertAfter(rest);
      rest.append(...after);
    }
    if (list.isEmpty()) list.remove();
  }
  item.setChecked(/x/i.test(typed[1] ?? ''));
}

/**
 * One line of a note is one paragraph or one heading, so a line break in there makes
 * two. It comes from a list item that became text and from other apps. A link over two
 * lines is two links.
 */
function $splitAtBreak(lineBreak) {
  const line = lineBreak.getParent();
  if (!$isParagraphNode(line) && !$isHeadingNode(line) && !$isLinkNode(line)) return;
  const at = lineBreak.getIndexWithinParent();
  const rest = $copyNode(line);
  const selection = $getSelection();
  const points = $isRangeSelection(selection) ? [selection.anchor, selection.focus] : [];
  const below = points.filter((point) => point.key === line.getKey() && point.offset > at)
    .map((point) => [point, point.offset - at - 1]);
  line.insertAfter(rest);
  rest.append(...lineBreak.getNextSiblings());
  if ($isLinkNode(line)) line.insertAfter(lineBreak);
  else lineBreak.remove();
  for (const [point, offset] of below) point.set(rest.getKey(), offset, 'element');
}

function onShortcut(event, editor) {
  if (!isMod(event)) return false;
  const key = event.key.toLowerCase();
  const format = (event.shiftKey ? { x: 'strikethrough', h: 'highlight' } : { e: 'code' })[key];
  if (!format) return false;
  event.preventDefault();
  editor.dispatchCommand(FORMAT_TEXT_COMMAND, format);
  return true;
}

/** The box of a task stands on its first line. Lexical would tick it from beside any other line too. */
function besideLaterLine(event) {
  const task = event.target;
  if (!task.matches?.('.lex-li-checked, .lex-li-unchecked')) return;
  const line = parseFloat(getComputedStyle(task).lineHeight);
  if (event.clientY > task.getBoundingClientRect().top + line) event.stopPropagation();
}

export function KeysPlugin({ onLeaveTop }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => mergeRegister(
    registerCodeIndentation(editor, TAB_SPACES, true),
    editor.registerNodeTransform(TextNode, $boxInList),
    editor.registerNodeTransform(LineBreakNode, $splitAtBreak),
    editor.registerCommand(KEY_TAB_COMMAND, (e) => $onTab(e, editor), COMMAND_PRIORITY_NORMAL),
    editor.registerCommand(KEY_ARROW_UP_COMMAND, (e) => $onAltArrow(e) || $onUp(e, editor, onLeaveTop), COMMAND_PRIORITY_HIGH),
    editor.registerCommand(KEY_BACKSPACE_COMMAND, (e) => $onBackspace(e, onLeaveTop), COMMAND_PRIORITY_HIGH),
    editor.registerCommand(KEY_ARROW_DOWN_COMMAND, (e) => $onAltArrow(e) || $belowRule(e), COMMAND_PRIORITY_HIGH),
    editor.registerCommand(KEY_ENTER_COMMAND, (e) => $tick(e) || $belowRule(e) || $splitQuote(e), COMMAND_PRIORITY_HIGH),
    editor.registerCommand(INSERT_LINE_BREAK_COMMAND, () => $onLineBreak(editor), COMMAND_PRIORITY_NORMAL),
    editor.registerCommand(KEY_DOWN_COMMAND, (e) => onShortcut(e, editor), COMMAND_PRIORITY_NORMAL),
  ), [editor, onLeaveTop]);

  // A click under the last block is a click on an empty line there.
  useEffect(() => {
    const onClick = (e) => {
      const root = e.currentTarget;
      if (e.target !== root || e.clientY <= (root.lastElementChild?.getBoundingClientRect().bottom ?? 0)) return;
      editor.update(() => {
        const last = $getRoot().getLastChild();
        if ($isParagraphNode(last)) {
          last.selectEnd();
          return;
        }
        const line = $createParagraphNode();
        $getRoot().append(line);
        line.selectStart();
      });
    };
    return editor.registerRootListener((root, before) => {
      before?.removeEventListener('click', onClick);
      root?.addEventListener('click', onClick);
      for (const type of ['click', 'pointerup']) {
        before?.removeEventListener(type, besideLaterLine, true);
        root?.addEventListener(type, besideLaterLine, true);
      }
    });
  }, [editor]);

  return null;
}
