/**
 * Typed web addresses are links by themselves, and the note keeps them as plain text.
 *
 * Lexical has a plugin for this, but it links by other rules than the preview: not in
 * brackets, not before a question mark, and inside code. Here both use `addressesIn`.
 */
import { $createAutoLinkNode, $isAutoLinkNode, $isLinkNode, AutoLinkNode } from '@lexical/link';
import { $isCodeNode } from '@lexical/code';
import { $getSelection, $isRangeSelection, $isTextNode, mergeRegister, RootNode, TextNode } from 'lexical';
import { addressesIn } from './address';

const isWords = (node) => $isTextNode(node) && node.isSimpleText() && !node.hasFormat('code');
const isPart = (node) => isWords(node) || $isAutoLinkNode(node);

function $unwrap(link) {
  for (const child of link.getChildren()) link.insertBefore(child);
  link.remove();
}

/** Every text from `first` on, in and out of links, with its place in the whole. */
function $textsFrom(first) {
  const texts = [];
  let end = 0;
  for (let part = first; isPart(part); part = part.getNextSibling()) {
    for (const node of $isAutoLinkNode(part) ? part.getChildren() : [part]) {
      texts.push({ node, from: end, to: end += node.getTextContentSize(), link: $isAutoLinkNode(part) ? part : null });
    }
  }
  return texts;
}

function $wrap(texts, { from, to, url }) {
  const link = $createAutoLinkNode(url);
  for (const text of texts) {
    if (text.to <= from || text.from >= to) continue;
    const cuts = [from - text.from, to - text.from].filter((at) => at > 0 && at < text.to - text.from);
    const pieces = cuts.length ? text.node.splitText(...cuts) : [text.node];
    const piece = pieces[from > text.from ? 1 : 0];
    if (!link.isAttached()) piece.insertBefore(link);
    link.append(piece);
  }
  // An address is one word, so it is bold as a whole or not at all: https://a.com/**b** opens nothing.
  const children = link.getChildren();
  const format = children.reduce((all, text) => all | text.getFormat(), 0);
  for (const text of children) if (text.getFormat() !== format) text.setFormat(format);
}

/** Make the links around this text match its addresses. */
function $linkAddresses(node) {
  const parent = node.getParent();
  if (!parent || $isCodeNode(parent)) return;
  if ($isAutoLinkNode(parent)) {
    // Code is shown to the letter, so an address in there is no link.
    if (!parent.getChildren().every(isWords)) {
      $unwrap(parent);
      return;
    }
  } else if ($isLinkNode(parent) || !isWords(node)) return;
  let first = $isAutoLinkNode(parent) ? parent : node;
  while (isPart(first.getPreviousSibling())) first = first.getPreviousSibling();

  let texts = $textsFrom(first);
  const wanted = addressesIn(texts.map((text) => text.node.getTextContent()).join(''));
  const links = new Map();
  for (const { link, from, to } of texts) if (link) links.set(link, { from: links.get(link)?.from ?? from, to });
  const missing = new Set(wanted);
  let loose = false;
  for (const [link, { from, to }] of links) {
    const address = wanted.find((a) => a.from === from && a.to === to);
    const formats = new Set(link.getChildren().map((text) => text.getFormat()));
    if (address && formats.size === 1) {
      missing.delete(address);
      if (link.getURL() !== address.url) link.setURL(address.url);
      continue;
    }
    if (link.is(first)) first = link.getFirstChild();
    $unwrap(link);
    loose = true;
  }
  if (loose) texts = $textsFrom(first);
  // From the end, so the places of the ones before stay right.
  for (const address of [...missing].reverse()) $wrap(texts, address);
}

/**
 * After `**https://a.com**` the caret stands in the link, no longer bold. Lexical keeps
 * that only at the end of a text, so the next word would be bold again.
 */
function $caretInText() {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed() || selection.anchor.type !== 'element') return;
  const link = selection.anchor.getNode();
  if (!$isAutoLinkNode(link) || !selection.anchor.offset) return;
  const last = link.getLastDescendant();
  for (const point of [selection.anchor, selection.focus]) point.set(last.getKey(), last.getTextContentSize(), 'text');
}

export const registerAutoLinks = (editor) => mergeRegister(
  editor.registerNodeTransform(TextNode, $linkAddresses),
  // The text beside it changed, or a part of it went.
  editor.registerNodeTransform(AutoLinkNode, (link) => { if (!link.isEmpty()) $linkAddresses(link.getFirstChild()); }),
  editor.registerNodeTransform(RootNode, $caretInText),
);
