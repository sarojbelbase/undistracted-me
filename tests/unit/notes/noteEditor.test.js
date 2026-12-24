/** The parts of the note editor that need no page: addresses, words, kinds of line, copying. */
import { describe, expect, it } from "vitest";
import { registerCheckList, registerList } from "@lexical/list";
import { registerRichText } from "@lexical/rich-text";
import { $getRoot, $getSelection, $selectAll, createEditor } from "lexical";
import { countWords } from "../../../app/utilities/noteText";
import { addressesIn, cleanAddress, isAddress } from "../../../app/widgets/notes/editor/address";
import { $blockOf, setBlock } from "../../../app/widgets/notes/editor/blocks";
import { $readNote, $writeNote, $writeSelection, isMarkdown, NODES } from "../../../app/widgets/notes/editor/markdown";

describe("addresses", () => {
  it.each([
    ["example.com", "https://example.com"],
    [" example.com/a b".trim(), null],
    ["http://a.b", "http://a.b"],
    ["localhost:3000/x", "http://localhost:3000/x"],
    ["192.168.1.1", "http://192.168.1.1"],
    ["me@example.com", "mailto:me@example.com"],
    ["नेपाल.भारत/पाना", "https://नेपाल.भारत/पाना"],
    ["javascript:alert(1)", null],
    ["data:text/html,x", null],
    ["https://", null],
    ["hello", null],
    ["", null],
  ])("%s opens %s", (typed, opened) => expect(cleanAddress(typed)).toBe(opened));

  it.each([
    ["see https://a.com/b.", "https://a.com/b"],
    ["(https://a.com/b)", "https://a.com/b"],
    ["https://en.wikipedia.org/wiki/Foo_(bar)", "https://en.wikipedia.org/wiki/Foo_(bar)"],
    ["go to www.a.com, now", "www.a.com"],
    ["**https://a.com**", "https://a.com"],
    ["is it https://a.com/x? yes", "https://a.com/x"],
    ["link:https://a.com/", "https://a.com/"],
    ["http://x, then https://a.com", "https://a.com"],
    ["readme.md and a.b", null],
    ["xhttps://a.com", null],
    ["https://", null],
  ])("in '%s' it is %s", (text, found) => {
    const all = addressesIn(text);
    expect(all.map((a) => a.text)).toEqual(found ? [found] : []);
    expect(all.map((a) => text.slice(a.from, a.to))).toEqual(all.map((a) => a.text));
  });

  it("a pasted address is one word with a scheme or www", () => {
    expect(isAddress("https://a.com/x")).toBe(true);
    expect(isAddress("https://a.com and more")).toBe(false);
    expect(isAddress("a.com")).toBe(false);
  });
});

describe("countWords", () => {
  it.each([
    ["", 0],
    ["one two\nthree", 3],
    ["# Title here", 2],
    ["- [x] done\n- [ ] not yet\n1. a", 4],
    ["```js\nlet a\n```", 2],
    ["---\n***", 0],
    ["the [big map](https://example.com/a-b-c) here", 4],
    ["a == b", 2],
    ["मेरो नोट", 2],
  ])("%j is %i", (text, words) => expect(countWords(text)).toBe(words));
});

function open(text) {
  const editor = createEditor({ nodes: NODES, onError: (e) => { throw e; } });
  registerRichText(editor);
  registerList(editor);
  registerCheckList(editor);
  editor.update(() => { $readNote(text); $selectAll(); }, { discrete: true });
  return editor;
}
const save = (editor) => editor.read(() => $writeNote());

describe("kinds of line", () => {
  const FROM = ["line", "# line", "- line", "1. line", "- [ ] line", "> line", "```\nline\n```"];
  const TO = {
    text: "line", h1: "# line", h2: "## line", h3: "### line", bullet: "- line", number: "1. line",
    check: "- [ ] line", quote: "> line", code: "```\nline\n```",
  };
  for (const from of FROM) {
    it(`${JSON.stringify(from)} into every other`, () => {
      for (const [kind, text] of Object.entries(TO)) {
        const editor = open(from);
        const now = editor.read(() => $blockOf());
        setBlock(editor, kind);
        // The same kind again is plain text.
        expect([kind, save(editor)]).toEqual([kind, now === kind ? "line" : text]);
      }
    });
  }

  it("several lines at once, and code back into lines", () => {
    const editor = open("a\nb\nc");
    setBlock(editor, "check");
    expect(save(editor)).toBe("- [ ] a\n- [ ] b\n- [ ] c");
    setBlock(editor, "code");
    expect(save(editor)).toBe("```\na\nb\nc\n```");
  });

  it("a line goes under the text, with room to write below it", () => {
    const editor = open("a");
    editor.update(() => $getRoot().selectEnd(), { discrete: true });
    setBlock(editor, "rule");
    expect(save(editor)).toBe("a\n---\n");
  });
});

describe("copying", () => {
  it("several lines leave as the note's own text", () => {
    const text = "# a\n- [x] b\n- [ ] ==c==\n\n> d";
    expect(open(text).read(() => $writeSelection($getSelection()))).toBe(text);
  });

  it.each([
    ["# a", true], ["- a", true], ["[ ] a", true], ["a **b**", true], ["[a](b.c)", true], ["```\na", true], ["a\n---\nb", true],
    ["hello", false], ["2 * 3 * 4", false], ["my_file_name", false], ["#tag", false], ["-5 degrees", false], ["a - b", false], ["$5 > $4", false],
  ])("%j is markdown: %s", (text, yes) => expect(isMarkdown(text)).toBe(yes));
});
