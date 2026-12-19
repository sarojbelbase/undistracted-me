/**
 * NotePreview: a read-only render of a note's markdown that paints on the
 * first frame, before the Lexical editor (about 370 kB) has loaded. NoteEditor
 * swaps it for the real editor on the first click, key press or focus, or once
 * the browser is idle (perf audit F10).
 *
 * It mirrors the markup Lexical produces with the notes theme (lex-* classes)
 * so the swap does not move the text. It is a preview, not a renderer of
 * record: anything it does not understand shows as a plain paragraph.
 * Links render as text (no href), so nothing here can navigate.
 */
import { memo, useEffect } from "react";
import { loadSourceSerif } from "../../utilities/loadSourceSerif";
// The lex-* rules the preview shares with the editor.
import "../../styles/_lexical.scss";

const INLINE = /(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;

/** Inline markdown (bold, italic, strike, code, links) to elements. */
export function renderInline(text, keyPrefix = "i") {
  const out = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyPrefix}${n++}`;
    if (tok.startsWith("**")) {
      out.push(<strong key={key} className="lex-bold">{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith("~~")) {
      out.push(<span key={key} className="lex-strike">{tok.slice(2, -2)}</span>);
    } else if (tok.startsWith("`")) {
      out.push(<code key={key} className="lex-inline-code">{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith("[")) {
      const label = tok.slice(1, tok.indexOf("]("));
      out.push(<span key={key} className="lex-link">{label}</span>);
    } else {
      out.push(<em key={key} className="lex-italic">{tok.slice(1, -1)}</em>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const LIST_ITEM = /^\s*(?:([-*+])|(\d+)[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;

/** Group markdown lines into block descriptors. Exported for tests. */
export function parseBlocks(md = "") {
  const lines = (md ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("```")) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      blocks.push({ type: "code", text: code.join("\n") });
      continue;
    }
    if (!line.trim()) continue;
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push({ type: `h${h[1].length}`, text: h[2] });
      continue;
    }
    if (line.startsWith(">")) {
      blocks.push({ type: "quote", text: line.replace(/^>\s?/, "") });
      continue;
    }
    const li = LIST_ITEM.exec(line);
    if (li) {
      const kind = li[3] !== undefined ? "check" : li[2] ? "ol" : "ul";
      const item = { text: li[4], checked: li[3] ? li[3].toLowerCase() === "x" : undefined };
      const prev = blocks.at(-1);
      if (prev?.type === kind) prev.items.push(item);
      else blocks.push({ type: kind, items: [item] });
      continue;
    }
    blocks.push({ type: "p", text: line });
  }
  return blocks;
}

function Block({ block, idx }) {
  const k = `b${idx}`;
  switch (block.type) {
    case "h1":
    case "h2":
    case "h3": {
      const Tag = block.type;
      return <Tag className={`lex-${block.type}`}>{renderInline(block.text, k)}</Tag>;
    }
    case "quote":
      return <blockquote className="lex-blockquote">{renderInline(block.text, k)}</blockquote>;
    case "code":
      return <code className="lex-code-block" style={{ display: "block", whiteSpace: "pre-wrap" }}>{block.text}</code>;
    case "ul":
    case "ol":
    case "check": {
      const Tag = block.type === "ol" ? "ol" : "ul";
      return (
        <Tag className={block.type === "ol" ? "lex-ol" : "lex-ul"}>
          {block.items.map((item, j) => {
            let cls = "lex-li";
            if (block.type === "check") cls += item.checked ? " lex-li-checked" : " lex-li-unchecked";
            return (
              <li
                key={`${k}-${j}`}
                className={cls}
                {...(block.type === "check" ? { role: "checkbox", "aria-checked": item.checked } : {})}
              >
                {renderInline(item.text, `${k}-${j}-`)}
              </li>
            );
          })}
        </Tag>
      );
    }
    default:
      return <p className="lex-p">{renderInline(block.text, k)}</p>;
  }
}

export const NotePreview = memo(function NotePreview({ value, placeholder, className, style, onActivate }) {
  // Same serif face as the editor, so the swap keeps the text in place.
  useEffect(() => { loadSourceSerif(); }, []);
  const blocks = parseBlocks(value);
  const modeClass = className?.split(" ").find((c) => c.startsWith("lex-content--")) ?? "";
  const { padding, paddingTop, paddingRight, paddingBottom, paddingLeft } = style ?? {};
  const placeholderPadding = Object.fromEntries(
    Object.entries({ padding, paddingTop, paddingRight, paddingBottom, paddingLeft }).filter(([, v]) => v !== undefined),
  );
  return (
    <div className="notes-lexical-shell">
      <div
        className={className}
        style={style}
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
        {blocks.map((b, i) => (
          <Block key={i} block={b} idx={i} />
        ))}
      </div>
      {blocks.length === 0 && (
        <div className={`lex-placeholder${modeClass ? ` ${modeClass}` : ""}`} aria-hidden style={placeholderPadding}>
          {placeholder ?? "Write something\u2026"}
        </div>
      )}
    </div>
  );
});
