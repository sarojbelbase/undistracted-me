/**
 * Tidies the HTML another app puts on the clipboard, so what Lexical reads is what
 * the person saw: no "Copy code" buttons in code, Word's lists as lists, table rows
 * as lines and empty lines kept. DOM only, no Lexical.
 */
import { isAddress } from './address';

const NOT_TEXT = 'button, script, style, svg, noscript, template, input:not([type=checkbox]), br.Apple-interchange-newline';
const WORD_ITEM = 'p[style*="mso-list:"], p[class*="MsoListParagraph"]';

const make = (doc, tag, children = []) => {
  const el = doc.createElement(tag);
  el.append(...children);
  return el;
};

/** Only the code itself: some sites put a bar with the language around it. */
function cleanCode(pre) {
  const text = (pre.querySelector('code') ?? pre).textContent.replace(/\n+$/, '');
  pre.replaceChildren(text);
}

const BLOCK = /^(p|div|ul|ol|li|dl|dt|dd|h[1-6]|blockquote|pre|section|article|figure|figcaption)$/;
const isBlock = (node) => BLOCK.test(node.localName);
const isList = (node) => /^(ul|ol)$/.test(node.localName);
const hasBlock = (el) => [...el.querySelectorAll('*')].some(isBlock);

/** Code is a block of its own, so the list stops for it and goes on under it. */
function codeOutOfLists(doc) {
  for (const pre of doc.querySelectorAll('li pre')) {
    for (let item = pre.closest('li'); isList(item?.parentElement ?? item ?? pre); item = pre.closest('li')) {
      const list = item.parentElement;
      const after = doc.createRange();
      after.setStartAfter(pre);
      after.setEndAfter(list.lastChild);
      // What stood behind the code in this item, then the items after it.
      const [rest, ...items] = after.extractContents().children;
      list.after(pre);
      const next = [];
      if (rest?.textContent.trim()) next.push(...(hasBlock(rest) ? rest.childNodes : [make(doc, 'p', [...rest.childNodes])]));
      if (items.length) {
        const more = list.cloneNode(false);
        if (list.localName === 'ol') more.setAttribute('start', list.start + list.children.length);
        more.append(...items);
        next.push(more);
      }
      pre.after(...next);
    }
  }
}

/** Tasks and other items in one list are two lists in a note. */
function splitAtTasks(doc, list) {
  const items = [...list.children];
  const isTask = (item) => item.hasAttribute('aria-checked');
  if (items[0] && !isTask(items[0])) list.classList.remove('contains-task-list');
  const other = items.findIndex((item) => item.localName === 'li' && isTask(item) !== isTask(items[0]));
  if (other < 1) return;
  const rest = make(doc, 'ul', items.slice(other));
  list.after(rest);
  splitAtTasks(doc, rest);
}

/** A box to tick makes a task of its item, wherever it stands before the words: in a label, before a <p>. */
function boxesToTasks(doc) {
  for (const box of doc.querySelectorAll('li input')) {
    const item = box.closest('li');
    if (!item.hasAttribute('aria-checked')) item.setAttribute('aria-checked', String(box.hasAttribute('checked')));
    box.remove();
  }
  doc.querySelectorAll('ul').forEach((list) => splitAtTasks(doc, list));
}

/** The lines of an item or a quote, each as a list of nodes. */
function linesOf(el) {
  const lines = [[]];
  const walk = (parent) => [...parent.childNodes].forEach((node) => {
    if (node.localName === 'br') lines.push([]);
    else if (isBlock(node)) {
      if (lines.at(-1).length) lines.push([]);
      if (node.localName === 'pre') node.textContent.split('\n').forEach((line) => lines.push([line]));
      else walk(node);
      lines.push([]);
    } else if (node.nodeType === 1 && hasBlock(node)) walk(node);
    else if (node.textContent.trim() || lines.at(-1).length) lines.at(-1).push(node);
  });
  walk(el);
  return lines.filter((line) => line.length);
}

/** An item or a quote holds lines, not paragraphs. A list in an item stays a list. */
function blocksToLines(el) {
  const lists = el.localName === 'li' ? [...el.children].filter(isList) : [];
  lists.forEach((list) => list.remove());
  if (hasBlock(el)) {
    const lines = linesOf(el);
    el.replaceChildren(...lines.flatMap((line, i) => (i ? [make(el.ownerDocument, 'br'), ...line] : line)));
  }
  el.append(...lists);
}

/** Word writes a list as paragraphs with a typed dot. The level stands in the style. */
function cleanWordLists(doc) {
  let open = []; // the lists from the outside in
  let last = null;
  for (const line of doc.querySelectorAll(WORD_ITEM)) {
    const mark = line.querySelector('[style*="mso-list:Ignore" i]');
    if (!mark) continue;
    if (last !== line.previousElementSibling) open = [];
    const depth = Math.min(Number(/level(\d)/.exec(line.getAttribute('style'))?.[1] ?? 1), open.length + 1);
    const tag = /^\s*\(?[\p{L}\d]{1,4}[.)]/u.test(mark.textContent) ? 'ol' : 'ul';
    mark.remove();
    const item = make(doc, 'li', [...line.childNodes]);
    open.length = Math.min(open.length, depth);
    if (open.length < depth || open.at(-1).localName !== tag) {
      open.length = depth - 1;
      const list = make(doc, tag);
      const parent = open.at(-1);
      if (parent) (parent.lastElementChild ?? parent).append(list);
      else line.before(list);
      open.push(list);
    }
    open.at(-1).append(item);
    line.remove();
    last = open[0];
  }
}

/** A row is a line and a cell ends with a tab, like in plain text from a sheet. */
function cleanTable(table) {
  const doc = table.ownerDocument;
  table.replaceWith(...[...table.rows].map((row) => {
    const line = make(doc, 'p');
    [...row.cells].forEach((cell, i) => {
      if (i) {
        const tab = make(doc, 'span', ['\t']);
        tab.style.whiteSpace = 'pre';
        line.append(tab);
      }
      line.append(...make(doc, 'span', [cell.textContent.trim().replace(/\s+/g, ' ')]).childNodes);
    });
    return line;
  }));
}

export function tidyPasted(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll(NOT_TEXT).forEach((el) => el.remove());
  doc.querySelectorAll('pre').forEach(cleanCode);
  cleanWordLists(doc);
  codeOutOfLists(doc);
  boxesToTasks(doc);
  doc.querySelectorAll('blockquote, li').forEach((el) => { if (el.isConnected) blocksToLines(el); });
  doc.querySelectorAll('table').forEach((table) => { if (table.isConnected) cleanTable(table); });
  // A link is underlined by itself, and one to a page on that site leads nowhere here.
  doc.querySelectorAll('a[href]').forEach((link) => {
    link.querySelectorAll('u').forEach((u) => u.replaceWith(...u.childNodes));
    link.querySelectorAll('[style*="underline"]').forEach((el) => { el.style.textDecoration = ''; });
    if (!isAddress(link.getAttribute('href')) && !/^tel:/i.test(link.getAttribute('href'))) link.replaceWith(...link.childNodes);
  });
  doc.querySelectorAll('div, p').forEach((line) => {
    if (line.textContent.trim() || line.querySelector('hr, input')) return;
    // A break or a hard space holds the line open. Without one it has no height.
    if (line.querySelector('br') || line.textContent.includes('\u00a0')) line.replaceWith(make(doc, 'p', [make(doc, 'br')]));
    else line.remove();
  });
  return doc.body.innerHTML;
}
