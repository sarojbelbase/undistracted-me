import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { NotePreview, parseBlocks } from "../../../app/components/notes/NotePreview";

describe("parseBlocks", () => {
  it("reads headings, lists, checklists, quotes, code and paragraphs", () => {
    const md = [
      "# Title",
      "Some **bold** text",
      "- one",
      "- two",
      "1. first",
      "- [ ] open",
      "- [x] done",
      "> quoted",
      "```js",
      "const a = 1;",
      "```",
    ].join("\n");
    const blocks = parseBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual(["h1", "p", "ul", "ol", "check", "quote", "code"]);
    expect(blocks[2].items).toHaveLength(2);
    expect(blocks[4].items.map((i) => i.checked)).toEqual([false, true]);
    expect(blocks[6].text).toBe("const a = 1;");
  });

  it("returns no blocks for an empty note", () => {
    expect(parseBlocks("")).toEqual([]);
    expect(parseBlocks(undefined)).toEqual([]);
  });
});

describe("NotePreview", () => {
  it("renders the note with the editor's classes and no live links", () => {
    const { container } = render(
      <NotePreview value={"## Plan\nSee [docs](https://example.com) and `code`"} className="lex-content lex-content--page" />,
    );
    expect(container.querySelector("h2.lex-h2").textContent).toBe("Plan");
    expect(container.querySelector(".lex-link").textContent).toBe("docs");
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("code.lex-inline-code").textContent).toBe("code");
  });

  it("shows the placeholder when the note is empty", () => {
    const { getByText } = render(<NotePreview value="" placeholder="Start typing…" className="lex-content lex-content--page" />);
    expect(getByText("Start typing…")).toBeTruthy();
  });

  it("asks for the editor on the first pointer press", () => {
    const onActivate = vi.fn();
    const { container } = render(<NotePreview value="hello" className="lex-content" onActivate={onActivate} />);
    fireEvent.pointerDown(container.querySelector("[data-note-preview]"));
    expect(onActivate).toHaveBeenCalled();
  });
});
