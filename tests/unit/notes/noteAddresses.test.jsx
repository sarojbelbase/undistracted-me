/**
 * Web addresses that somebody typed: the editor links them by itself, the note keeps
 * them as text, and the preview shows the same links.
 */
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { $isAutoLinkNode } from "@lexical/link";
import { $createParagraphNode, $createTextNode, $getRoot, $selectAll, createEditor } from "lexical";
import { NotePreview } from "../../../app/components/notes/NotePreview";
import { addressesIn } from "../../../app/widgets/notes/editor/address";
import { registerAutoLinks } from "../../../app/widgets/notes/editor/autoLinks";
import { $readNote, $writeNote, $writeSelection, NODES } from "../../../app/widgets/notes/editor/markdown";
import { isSignInAddress } from "../../../app/widgets/notes/editor/ShortcutsPlugin";

const FORMATS = { bold: "b", italic: "i", underline: "u", strikethrough: "s", highlight: "h", code: "c" };

function makeEditor() {
  const editor = createEditor({ nodes: NODES, onError: (error) => { throw error; } });
  registerAutoLinks(editor);
  return editor;
}
function load(text) {
  const editor = makeEditor();
  editor.update(() => $readNote(text), { discrete: true });
  return editor;
}
const save = (editor) => editor.read(() => $writeNote());
const links = (editor) => editor.read(() => $getRoot().getAllTextNodes().map((n) => n.getParent())
  .filter((n, i, all) => $isAutoLinkNode(n) && all.findIndex((x) => x.is(n)) === i).map((n) => n.getTextContent()));

/** Each letter with its formats and if it is in a link. */
const looks = (editor) => editor.read(() => $getRoot().getAllTextNodes().map((node) => {
  const marks = Object.keys(FORMATS).filter((f) => node.hasFormat(f)).map((f) => FORMATS[f]).join("") + ($isAutoLinkNode(node.getParent()) ? "@" : "");
  return [...node.getTextContent()].map((ch) => (/\s/.test(ch) ? ch : ch + marks)).join("");
}).join(""));

function line(...parts) {
  const editor = makeEditor();
  editor.update(() => {
    const p = $createParagraphNode();
    for (const [text, ...formats] of parts) {
      const node = $createTextNode(text);
      formats.forEach((f) => node.toggleFormat(f));
      p.append(node);
    }
    $getRoot().append(p);
  }, { discrete: true });
  return editor;
}

describe("a typed address in a note", () => {
  it.each([
    ["see https://a.example/abc. ok", ["https://a.example/abc"]],
    ["(https://a.example/abc) x", ["https://a.example/abc"]],
    ["is it https://a.example/x? yes", ["https://a.example/x"]],
    ['"https://a.example/abc"', ["https://a.example/abc"]],
    ["link:https://a.example/", ["https://a.example/"]],
    ["https://a.example/x?a==b&c=*1*", ["https://a.example/x?a==b&c=*1*"]],
    ["www.a.example and https://b.example/_c_, both", ["www.a.example", "https://b.example/_c_"]],
    ["run `curl https://a.example/x -o f` now", []],
    ["https://a.example/`b`/c", ["https://a.example/"]],
    ["[words](https://a.example/x) y", []],
    ["**see https://a.example/abc. ok**", ["https://a.example/abc"]],
    ["- [ ] *see https://a.example/abc, ok*", ["https://a.example/abc"]],
    ["> ~~https://a.example/abc!~~ ok", ["https://a.example/abc"]],
    ["# ==https://a.example== x", ["https://a.example"]],
    ["++see https://a.example/x++ and **https://b.example/_y_**", ["https://a.example/x", "https://b.example/_y_"]],
    ["```\nhttps://a.example\n```", []],
  ])("%s", (note, found) => {
    const editor = load(note);
    expect(links(editor)).toEqual(found);
    expect(save(editor)).toBe(note);
    const { container } = render(<NotePreview value={note} />);
    expect([...container.querySelectorAll(".lex-link")].map((el) => el.textContent).filter((text) => text !== "words")).toEqual(found);
  });

  it("is bold, or not, as a whole", () => {
    const editor = line(["see ", "bold"], ["https://a.example/", "bold"], ["abc"], [". ok", "bold"]);
    expect(links(editor)).toEqual(["https://a.example/abc"]);
    expect(save(editor)).toBe("**see https://a.example/abc. ok**");
  });

  it("follows every change of the text", () => {
    let seed = 9;
    const next = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const pick = (list) => list[Math.floor(next() * list.length)];
    const PIECES = ["https://a.example/b", "www.b.example", "/c", ".", " ", " ", "x", "*", "(", ")", "?q=1", "https://", "a.co"];
    for (let n = 0; n < 150; n++) {
      const editor = line(["https://a.example/b and www.b.example."]);
      for (let step = 0; step < 12; step++) {
        editor.update(() => {
          const text = pick($getRoot().getAllTextNodes());
          if (!text) { $getRoot().selectEnd().insertText(pick(PIECES)); return; }
          const at = Math.floor(next() * (text.getTextContentSize() + 1));
          const to = Math.min(text.getTextContentSize(), at + Math.floor(next() * 6));
          const selection = text.select(at, next() < 0.5 ? to : at);
          if (selection.isCollapsed()) selection.insertText(pick(PIECES));
          else if (next() < 0.5) selection.removeText();
          else selection.formatText(pick(["bold", "italic", "code"]));
        }, { discrete: true });
        // Code cuts the text into parts, each with its own addresses.
        const wanted = editor.read(() => $getRoot().getAllTextNodes()
          .map((node) => (node.hasFormat("code") ? "\n" : node.getTextContent())).join("").split("\n")
          .flatMap((part) => addressesIn(part).map((a) => a.text)));
        expect(links(editor)).toEqual(wanted);
      }
    }
  }, 20_000);

  it("copies as it is written", () => {
    const editor = load("**see https://a.example/abc. ok**\n- *https://b.example/x!*");
    let copied;
    editor.update(() => { copied = $writeSelection($selectAll()); }, { discrete: true });
    expect(copied).toBe("**see https://a.example/abc. ok**\n- *https://b.example/x!*");
  });

  it("comes back the same whatever stands around it", () => {
    let seed = 5;
    const next = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const pick = (list) => list[Math.floor(next() * list.length)];
    const WORDS = ["https://a.example/abc", "www.b.example/x_y_z", "https://c.example/?q=*1*", "word", "say:", "(so)", "one two", "yes!"];
    const GAPS = [" ", " ", " ", ". ", ", ", "? ", " (", ") "];
    for (let n = 0; n < 1000; n++) {
      const parts = Array.from({ length: 1 + Math.floor(next() * 3) }, () => {
        const text = Array.from({ length: 1 + Math.floor(next() * 3) }, () => pick(WORDS) + pick(GAPS)).join("");
        return next() < 0.5 ? [text] : [text, pick(Object.keys(FORMATS))];
      });
      const editor = line(...parts);
      const stored = save(editor);
      // Only a * may need its backslash, to stay apart from the signs around it.
      expect(stored).not.toMatch(/\\(?!\*)/);
      expect(stored.match(/https:\/\/|www\./g)).toEqual(parts.map(([text]) => text).join("").match(/https:\/\/|www\./g));
      expect(looks(load(stored)), stored).toBe(looks(editor));
      expect(save(load(stored))).toBe(stored);
    }
  }, 20_000);
});

describe("a sign typed in or after an address", () => {
  it.each([
    ["https://a.example/_b_", true],
    ["https://a.example/**b**", true],
    ["https://a.example/**b*", true],
    ["**https://a.example/b**", false],
    ["**Docs: https://a.example/guide**", false],
    ["*https://a.example/x_y*", false],
    ["==see https://a.example/x==", false],
    ["https://a.example **b**", false],
    ["**b**", false],
  ])("%s", (before, inside) => expect(isSignInAddress(before)).toBe(inside));
});
