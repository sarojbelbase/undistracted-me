/**
 * NotePreview: a note as it looks in the editor, on the first frame, before the
 * Lexical editor (about 370 kB) has loaded. NoteEditor swaps it for the real one on
 * the first click, key press or focus, or once the browser is idle (perf audit F10).
 *
 * It has the elements and classes of the editor (widgets/notes/editor/theme.js), line
 * by line, so the swap does not move the text. Links have no address here, so nothing
 * can navigate.
 */
import { memo, useEffect } from "react";
import { loadSourceSerif } from "../../utilities/loadSourceSerif";
import { addressesIn } from "../../widgets/notes/editor/address";
import { BREAK, plainText, readable } from "../../widgets/notes/editor/signs";
import { theme } from "../../widgets/notes/editor/theme";
// The lex-* rules the preview shares with the editor.
import "../../styles/_lexical.scss";

// Code, a link, then ** == ++ ~~ __ and last * and _. A backslash before a sign makes
// it a letter. No sign opens between a letter and a bracket or closes between a
// bracket and a letter.
const L = "[\\p{L}\\p{M}\\p{N}]";
const opens = (sign) => `(?=\\S)(?:(?=${L})|(?<!${L}${sign}))`;
const closes = (sign) => `(?<!\\\\)${sign}(?:(?<=${L}${sign})|(?!${L}))`;
const INLINE = new RegExp([
  /(?<!\\)(`+)(?!`)(?<code>.*?[^`])\1(?!`)/.source,
  String.raw`(?<!\\)\[(?<label>(?:\\.|[^\]\\])+)\]\((?:\\.|[^\s)\\])+\)`,
  String.raw`(?<!\\)(?<two>(?<c>[*_~=+])\k<c>)(?<!\k<c>{3})(?!\k<c>*(?:\s|$))${opens("\\k<two>")}(?<strong>\k<c>.*?\k<c>|.*?\S)${closes("\\k<two>")}`,
  String.raw`(?<!\\)(?<one>(?<!\*)\*(?!\*)|(?<![\p{L}\p{N}_])_(?!_))${opens("\\k<one>")}(?<soft>.*?\S)(?<!\k<one>)${closes("\\k<one>")}(?!\k<one>)`,
].join("|"), "us");

const WORDS = {
  "**": ["strong", theme.text.bold],
  "__": ["strong", theme.text.bold],
  "*": ["em", theme.text.italic],
  "_": ["em", theme.text.italic],
  "~~": ["span", theme.text.strikethrough],
  "==": ["span", theme.text.highlight],
  "++": ["span", theme.text.underline],
};

function plain(text, key, out) {
  // A line break inside a list item.
  if (text.includes(BREAK)) {
    text.split(BREAK).forEach((line, i) => {
      if (i) out.push(<br key={`${key}b${out.length}`} />);
      if (line) plain(line, key, out);
    });
    return;
  }
  const words = plainText(text);
  let end = 0;
  for (const address of addressesIn(words)) {
    if (address.from > end) out.push(words.slice(end, address.from));
    out.push(<span key={`${key}a${out.length}`} className={theme.link}>{address.text}</span>);
    end = address.to;
  }
  if (end < words.length) out.push(words.slice(end));
}

/** One line of markdown as elements. */
export function renderInline(text, key = "i") {
  const out = [];
  let rest = text;
  for (let m = INLINE.exec(rest); m; m = INLINE.exec(rest)) {
    if (m.index) plain(rest.slice(0, m.index), key, out);
    const { code, label, two, strong, one, soft } = m.groups;
    const k = `${key}-${out.length}`;
    if (code !== undefined) out.push(<code key={k} className={theme.text.code}>{code}</code>);
    else if (label !== undefined) out.push(<span key={k} className={theme.link}>{renderInline(label, k)}</span>);
    else {
      const [Tag, className] = WORDS[two ?? one];
      out.push(<Tag key={k} className={className}>{renderInline(strong ?? soft, k)}</Tag>);
    }
    rest = rest.slice(m.index + m[0].length);
  }
  if (rest) plain(rest, key, out);
  return out;
}

const LIST_ITEM = /^(\s*)(?:([-*+])|(\d{1,9})\.)\s+(?:\[([ xX])\]\s+)?(.*)$/s;
const CHECK_ITEM = /^(\s*)\[([ xX])?\]\s+(.*)$/s;
const RULE = /^(-{3,}|\*{3,}|_{3,})\s*$/;

/**
 * `columns` is where the words of each open level start: an item that starts there or
 * further right is one level in. It changes with each item.
 */
function listItem(line, columns) {
  const li = LIST_ITEM.exec(line);
  const box = li ? null : CHECK_ITEM.exec(line);
  if (!li && !box) return null;
  const space = (li ?? box)[1].replace(/\t/g, "    ").length;
  const depth = columns.length ? columns.findLastIndex((column) => space >= column) + 1 : Math.floor(space / 4);
  for (let i = columns.length; i < depth; i++) columns.push((i + 1) * 4);
  columns.length = depth;
  columns.push(space + Math.min(4, li?.[3] ? li[3].length + 2 : 2));
  const tick = li ? li[4] : box[2] ?? " ";
  const kind = tick !== undefined ? "check" : li[3] ? "ol" : "ul";
  return { kind, depth, start: Number(li?.[3] ?? 1), checked: tick?.toLowerCase() === "x", text: li ? li[5] : box[3] };
}

/** One line is one block. Only code, lists and quotes take several. Exported for tests. */
export function parseBlocks(md = "") {
  if (!md) return [];
  const lines = readable(md).split("\n");
  const blocks = [];
  let columns = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^\s*(`{3,})/.exec(line)?.[1];
    if (fence) {
      const close = lines.findIndex((l, n) => n > i && l.trim() === fence);
      const end = close < 0 ? lines.length : close;
      blocks.push({ type: "code", text: lines.slice(i + 1, end).join("\n").replaceAll(BREAK, "\n") });
      i = end;
      continue;
    }
    if (RULE.test(line)) {
      blocks.push({ type: "rule" });
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push({ type: `h${h[1].length}`, text: h[2] });
      continue;
    }
    if (/^>\s/.test(line)) {
      const text = line.replace(/^>\s/, "");
      if (blocks.at(-1)?.type === "quote") blocks.at(-1).lines.push(text);
      else blocks.push({ type: "quote", lines: [text] });
      continue;
    }
    const prev = blocks.at(-1);
    if (prev?.type !== "list") columns = [];
    const item = listItem(line, columns);
    if (item) {
      if (prev?.type === "list" && (item.depth > 0 || prev.kind === item.kind)) prev.items.push(item);
      else blocks.push({ type: "list", kind: item.kind, items: [item] });
      continue;
    }
    blocks.push({ type: "p", text: line });
  }
  return blocks;
}

/** A list, with every step further in as a list in an item of its own, as the editor has it. */
function List({ items, depth = 0, id }) {
  const { kind, start } = items.find((item) => item.depth === depth) ?? items[0];
  const Tag = kind === "ol" ? "ol" : "ul";
  const rows = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const key = `${id}-${i}`;
    if (item.depth > depth) {
      let end = i;
      while (items[end + 1]?.depth > depth) end++;
      rows.push(
        <li key={key} className={`${theme.list.listitem} ${theme.list.nested.listitem}`}>
          <List items={items.slice(i, end + 1)} depth={depth + 1} id={key} />
        </li>,
      );
      i = end;
      continue;
    }
    const check = kind === "check" ? theme.list[item.checked ? "listitemChecked" : "listitemUnchecked"] : "";
    rows.push(
      <li
        key={key}
        className={`${theme.list.listitem} ${check}`.trim()}
        {...(kind === "check" ? { role: "checkbox", "aria-checked": item.checked } : {})}
      >
        {item.text ? renderInline(item.text, key) : <br />}
      </li>,
    );
  }
  const className = kind === "check" ? `${theme.list.ul} ${theme.list.checklist}` : theme.list[Tag];
  return <Tag className={className} start={kind === "ol" && start !== 1 ? start : undefined}>{rows}</Tag>;
}

function Block({ block, id }) {
  const words = block.text ? () => renderInline(block.text, id) : () => <br />;
  switch (block.type) {
    case "list":
      return <List items={block.items} id={id} />;
    case "quote":
      return (
        <blockquote className={theme.quote}>
          {block.lines.flatMap((line, i) => [...(i ? [<br key={i} />] : []), ...renderInline(line, `${id}-${i}`)])}
        </blockquote>
      );
    case "code":
      return <code className={theme.code}>{block.text}</code>;
    case "rule":
      return <hr className={theme.hr} />;
    case "p":
      return <p className={theme.paragraph}>{words()}</p>;
    default: {
      const Tag = block.type;
      return <Tag className={theme.heading[Tag]}>{words()}</Tag>;
    }
  }
}

export const NotePreview = memo(function NotePreview({ value, placeholder, className, onActivate }) {
  // Same serif face as the editor, so the swap keeps the text in place.
  useEffect(() => { loadSourceSerif(); }, []);
  const blocks = parseBlocks(value);
  return (
    <div className="notes-lexical-shell">
      <div
        className={className}
        dir="ltr"
        tabIndex={0}
        role="textbox"
        aria-multiline="true"
        aria-readonly="true"
        data-note-preview=""
        onPointerDown={onActivate}
        onKeyDown={onActivate}
        onFocus={onActivate}
      >
        {blocks.map((block, i) => (
          <Block key={i} block={block} id={`b${i}`} />
        ))}
      </div>
      {blocks.length === 0 && (
        <div className={`lex-placeholder ${className ?? ""}`} aria-hidden="true">{placeholder}</div>
      )}
    </div>
  );
});
