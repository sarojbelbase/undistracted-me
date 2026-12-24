/** The preview is on screen before the editor. The swap must not move or change anything. */
import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { createEditor } from "lexical";
import { NotePreview, parseBlocks } from "../../../app/components/notes/NotePreview";
import { $readNote, NODES } from "../../../app/widgets/notes/editor/markdown";
import { theme } from "../../../app/widgets/notes/editor/theme";

/** Classes (tags where there are none) and words. Bare wrappers around words say nothing. */
function looks(el) {
  const kids = [...el.childNodes].flatMap((node, i) => {
    if (node.nodeType === 3) return [node.data];
    // The last <br> of a line only keeps the line open.
    if (node.tagName === "BR") return i === el.childNodes.length - 1 ? [] : ["\n"];
    const inside = looks(node);
    if (!node.className && ["SPAN", "MARK", "CODE"].includes(node.tagName)) return inside;
    // An item that only holds a list has no box, whatever its class says.
    const name = node.className.replace("lex-li-unchecked lex-nested-li", "lex-nested-li").trim();
    return [[name || node.tagName, ...inside]];
  });
  return kids.reduce((out, kid) => {
    if (typeof kid === "string" && typeof out.at(-1) === "string") out.push(out.pop() + kid);
    else if (kid !== "") out.push(kid);
    return out;
  }, []);
}

/** Every letter with the styles it has: the preview nests elements where the editor adds classes. */
const STYLES = Object.values(theme.text).flatMap((c) => c.split(" "));
function letters(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out = [];
  while (walk.nextNode()) {
    const on = new Set();
    for (let el = walk.currentNode.parentElement; el && el !== root; el = el.parentElement) {
      STYLES.filter((c) => el.classList.contains(c)).forEach((c) => on.add(c));
    }
    for (const letter of walk.currentNode.data) out.push(/\s/.test(letter) ? letter : `${letter} ${[...on].sort().join(" ")}`);
  }
  return out;
}

function filled(text) {
  const root = document.createElement("div");
  const editor = createEditor({ nodes: NODES, theme, onError: (e) => { throw e; } });
  editor.setRootElement(root);
  editor.update(() => $readNote(text), { discrete: true });
  return root;
}
const preview = (text) => render(<NotePreview value={text} className="lex-content" />)
  .container.querySelector("[data-note-preview]");
const inEditor = (text) => looks(filled(text));
const inPreview = (text) => looks(preview(text));

describe("the preview looks like the editor", () => {
  it.each([
    ["lines and empty lines", "a\n\n\nb"],
    ["headings", "# A\n## B\n### C\n#### D\n###### F"],
    ["a heading without its space", "#tag\n####### seven"],
    ["lists in lists", "- a\n    - b\n        - c\n- d\n    1. e\n    2. f"],
    ["a list that starts at five", "5. a\n6. b"],
    ["a list two spaces in", "- a\n  - b\n    - c\n- d\n1. e\n   - f"],
    ["two lines in one item", "- a\n  two\n    - **b**\n      c\n- [x] d\n  \n  e"],
    ["signs under an item", "- a\n  \\- b\n  1\\. c\n  \\```\nd"],
    ["words under a list", "- a\n    b\nc"],
    ["two kinds of list", "- a\n1. b\n- [ ] c\n- [x] d"],
    ["checklists", "- [ ] a\n- [x] b\n    - [ ] c\n[ ] d"],
    ["quotes", "> a\n> b\n\n>c"],
    ["code", "```js\nlet a = 1;\n\n  b\n```\nafter"],
    ["code nobody closed", "```\na"],
    ["lines", "a\n---\nb\n***\n"],
    ["a line of dashes with words", "--- a"],
    ["empty items", "- \n- a"],
    ["signs that are letters", "2 * 3 * 4, my_file_name, a~b, \\*no\\*, i++, a==b"],
    ["an open bracket", "[a] and (b) and [c]"],
  ])("%s", (_name, text) => {
    expect(inPreview(text)).toEqual(inEditor(text));
  });

  it.each([
    ["bold", "a **b** c", "lex-bold"],
    ["bold with underscores", "a __b__ c", "lex-bold"],
    ["italic", "a *b* c", "lex-italic"],
    ["italic with underscores", "a _b_ c", "lex-italic"],
    ["struck", "a ~~b~~ c", "lex-strike"],
    ["highlighted", "a ==b== c", "lex-highlight"],
    ["underlined", "a ++b++ c", "lex-underline"],
    ["code", "a `b*c*` c", "lex-inline-code"],
    ["a link", "a [b](https://x.y) c", "lex-link"],
  ])("%s words", (_name, text, className) => {
    const preview = inPreview(text);
    expect(JSON.stringify(preview)).toContain(className);
    expect(preview).toEqual(inEditor(text));
  });

  it.each([
    "a==b && c==d and C++11 or C++14",
    "**Time:**5pm, ==(hi)==now",
    "re==write==n and 2*(3)*4",
    "***both*** and **b *i* b** and *i **b** i*",
    "**ab***cd* ==x==++y++",
    "\\.js \\d+\\.\\d+ \\\\server",
    "==== ++++ ** a ** ==",
    "नमस्ते **दुनिया**। ==राम==",
    "\\# no heading",
    "https://a.co/x?a==b&c==d and https://a.co/_y_",
  ])("reads the signs of %s the same way", (text) => {
    expect(letters(preview(text))).toEqual(letters(filled(text)));
  });

  it("shows an address as the link it is going to be", () => {
    const { container } = render(<NotePreview value={"see https://example.com/a_b, ok"} className="lex-content" />);
    expect(container.querySelector(".lex-link").textContent).toBe("https://example.com/a_b");
    expect(container.querySelector("[data-note-preview]").textContent).toBe("see https://example.com/a_b, ok");
  });
});

describe("NotePreview", () => {
  it("has no live links", () => {
    const { container } = render(<NotePreview value={"[docs](https://example.com)"} className="lex-content" />);
    expect(container.querySelector(".lex-link").textContent).toBe("docs");
    expect(container.querySelector("a")).toBeNull();
  });

  it("shows the placeholder when the note is empty", () => {
    expect(parseBlocks("")).toEqual([]);
    expect(parseBlocks(undefined)).toEqual([]);
    const { getByText } = render(<NotePreview value="" placeholder="Start typing…" className="lex-content" />);
    expect(getByText("Start typing…")).toBeTruthy();
  });

  it("asks for the editor on the first pointer press", () => {
    const onActivate = vi.fn();
    const { container } = render(<NotePreview value="hello" className="lex-content" onActivate={onActivate} />);
    fireEvent.pointerDown(container.querySelector("[data-note-preview]"));
    expect(onActivate).toHaveBeenCalled();
  });
});
