/**
 * Keys that work on whole lines of a code block. Lexical has them too, but only for
 * code with colors: without, it throws as soon as something is selected.
 */
import { $isCodeNode } from '@lexical/code';
import {
  $createLineBreakNode, $createTabNode, $createTextNode, $getSelection, $isElementNode, $isRangeSelection,
} from 'lexical';
import { $closest } from './blocks';

const INDENT = '\t';
const OUTDENT = /^(\t| {1,4})/;

/** How many characters of the block stand before a point of the selection. */
function $offsetOf(code, point) {
  const node = point.getNode();
  const inside = $isElementNode(node) ? node.getChildren().slice(0, point.offset) : node.getPreviousSiblings();
  const before = inside.reduce((size, n) => size + n.getTextContentSize(), 0);
  return $isElementNode(node) ? before : before + point.offset;
}

function $place(code, point, offset) {
  let left = offset;
  for (const node of code.getChildren()) {
    const size = node.getTextContentSize();
    if (left <= size && node.getType() !== 'linebreak') {
      point.set(node.getKey(), left, 'text');
      return;
    }
    if (left < size) break;
    left -= size;
  }
  // On an empty line, between two breaks.
  let index = 0;
  let at = 0;
  for (const node of code.getChildren()) {
    if (at === offset) break;
    at += node.getTextContentSize();
    index++;
  }
  point.set(code.getKey(), index, 'element');
}

/**
 * `change(lines, first, last)` gives back the new lines and how far they moved, or
 * null. The same lines stay selected. False when the selection is not in one block.
 */
function $changeLines(change) {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const code = $closest(selection.anchor.getNode(), $isCodeNode);
  if (!code || !code.is($closest(selection.focus.getNode(), $isCodeNode))) return false;

  const lines = code.getTextContent().split('\n');
  const starts = lines.reduce((all, line) => [...all, all.at(-1) + line.length + 1], [0]);
  const lineAt = (offset) => starts.findLastIndex((start, n) => n < lines.length && start <= offset);
  const spots = [selection.anchor, selection.focus].map((point) => {
    const offset = $offsetOf(code, point);
    const line = lineAt(offset);
    return { line, column: offset - starts[line] };
  });
  const first = Math.min(spots[0].line, spots[1].line);
  let last = Math.max(spots[0].line, spots[1].line);
  // A selection that ends before the first letter of a line does not hold that line.
  if (last > first && spots.find((s) => s.line === last).column === 0) last -= 1;

  const done = change(lines, first, last);
  if (!done) return true;
  code.clear();
  code.append(...done.lines.join('\n').split(/(\n|\t)/).filter(Boolean).map((part) => {
    if (part === '\n') return $createLineBreakNode();
    return part === '\t' ? $createTabNode() : $createTextNode(part);
  }));
  const from = done.lines.reduce((all, line) => [...all, all.at(-1) + line.length + 1], [0]);
  [selection.anchor, selection.focus].forEach((point, n) => {
    const { line, column } = spots[n];
    const now = line + (done.moved ?? 0);
    const grown = line >= first && line <= last ? done.lines[now].length - lines[line].length : 0;
    $place(code, point, from[now] + (column === 0 ? 0 : Math.max(0, column + grown)));
  });
  return true;
}

export const $indentCode = () => $changeLines((lines, first, last) => ({
  lines: lines.map((line, n) => (n >= first && n <= last && (line || first === last) ? INDENT + line : line)),
}));

export const $outdentCode = () => $changeLines((lines, first, last) => ({
  lines: lines.map((line, n) => (n >= first && n <= last ? line.replace(OUTDENT, '') : line)),
}));

export const $moveCode = (by) => $changeLines((lines, first, last) => {
  if (first + by < 0 || last + by >= lines.length) return null;
  const rest = lines.toSpliced(first, last - first + 1);
  return { lines: rest.toSpliced(first + by, 0, ...lines.slice(first, last + 1)), moved: by };
});
