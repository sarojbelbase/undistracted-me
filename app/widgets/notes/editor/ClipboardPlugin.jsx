/**
 * Paste and copy.
 *
 * Paste: markdown becomes what it stands for, code stays as it is and text from
 * another app keeps its lines. Real formatting (a web page, a document) is read by
 * Lexical. Copy: several lines leave as the note's own text, one line under
 * another, instead of with an empty line between each two.
 */
import { useEffect } from 'react';
import {
  $getClipboardDataFromSelection,
  $insertGeneratedNodes,
  setLexicalClipboardDataTransfer,
} from '@lexical/clipboard';
import { $isCodeNode } from '@lexical/code';
import { $isListNode } from '@lexical/list';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_NORMAL,
  COPY_COMMAND,
  CUT_COMMAND,
  mergeRegister,
  PASTE_COMMAND,
} from 'lexical';
import { isAddress } from './address';
import { $closest } from './blocks';
import { $nodesOf, $writeSelection, isMarkdown } from './markdown';

const FORMATTED = /<(h[1-6]|ul|ol|blockquote|strong|b|em|i|u|s|del|mark|code|a|hr)[\s/>]/i;
const lines = (text) => text.replace(/\r\n?/g, '\n').split('\n');

function $pasteLines(text) {
  lines(text).forEach((line, i) => {
    if (i) $getSelection().insertParagraph();
    if (line) $getSelection().insertText(line);
  });
}

function $onPaste(event, editor) {
  const data = event?.clipboardData;
  const selection = $getSelection();
  if (!data || !$isRangeSelection(selection)) return false;
  const text = data.getData('text/plain');
  if (!text) return false;

  if ($closest(selection.anchor.getNode(), $isCodeNode)) {
    event.preventDefault();
    selection.insertRawText(lines(text).join('\n'));
    return true;
  }
  if (data.types.includes('application/x-lexical-editor')) return false;
  // An address on selected text makes that text a link: LinkPlugin does it.
  if (!selection.isCollapsed() && isAddress(text)) return false;
  const html = data.getData('text/html');
  const isTable = /<table[\s>]/i.test(html) && !/<(h[1-6]|ul|ol|p)[\s>]/i.test(html);
  if (html && FORMATTED.test(html) && !isTable) return false;

  event.preventDefault();
  if (isMarkdown(text)) $insertGeneratedNodes(editor, $nodesOf(lines(text).join('\n').replace(/\n+$/, '')), selection);
  else $pasteLines(text);
  return true;
}

function $onCopy(event, cut) {
  const selection = $getSelection();
  if (!event?.clipboardData || !$isRangeSelection(selection) || selection.isCollapsed()) return false;
  const [first, last] = [selection.anchor, selection.focus].map((p) => p.getNode().getTopLevelElement());
  const inOneLine = first?.is(last)
    && !($isListNode(first) && !selection.anchor.getNode().is(selection.focus.getNode()));
  if (inOneLine) return false;
  event.preventDefault();
  setLexicalClipboardDataTransfer(event.clipboardData, {
    ...$getClipboardDataFromSelection(selection),
    'text/plain': $writeSelection(selection),
  });
  if (cut) selection.removeText();
  return true;
}

export function ClipboardPlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => mergeRegister(
    editor.registerCommand(PASTE_COMMAND, (event) => $onPaste(event, editor), COMMAND_PRIORITY_NORMAL),
    editor.registerCommand(COPY_COMMAND, (event) => $onCopy(event, false), COMMAND_PRIORITY_NORMAL),
    editor.registerCommand(CUT_COMMAND, (event) => $onCopy(event, true), COMMAND_PRIORITY_NORMAL),
  ), [editor]);
  return null;
}
