/**
 * The note text and the editor are the same thing in two forms: whatever the
 * card shows comes back from the full-screen editor unchanged.
 */
import { describe, expect, it } from 'vitest';
import { $createListItemNode, $createListNode } from '@lexical/list';
import { $createQuoteNode } from '@lexical/rich-text';
import { $createLineBreakNode, $createParagraphNode, $createTextNode, $getRoot, createEditor } from 'lexical';
import { $readNote, $writeNote, NODES } from '../../../app/widgets/notes/editor/markdown';

const makeEditor = () => createEditor({ nodes: NODES, onError: (e) => { throw e; } });

function load(text) {
  const editor = makeEditor();
  editor.update(() => $readNote(text), { discrete: true });
  return editor;
}
const save = (editor) => editor.read(() => $writeNote());
const trip = (text) => save(load(text));

/** What is in the editor, without keys or markdown bookkeeping. */
function shape(editor) {
  const read = (node) => (node.getChildren
    ? { type: node.getType(), kids: node.getChildren().map(read) }
    : { type: node.getType(), text: node.getTextContent(), format: node.getFormat?.() ?? 0 });
  return editor.read(() => $getRoot().getChildren().map(read));
}

describe('a note comes back as it was', () => {
  it.each([
    ['one line under another', 'a\nb'],
    ['an empty line', 'a\n\nb'],
    ['several empty lines', 'a\n\n\n\nb\n'],
    ['an empty first line', '\na'],
    ['headings with text right under them', '# T\ntext\n## U\n\ntext\n#### V'],
    ['nested lists', '- a\n- b\n    - c\n        - d\n- e'],
    ['a list that starts at five', '5. a\n6. b'],
    ['a checklist', '- [ ] a\n- [x] b **c** [l](https://x.y)\n    - [ ] n'],
    ['quotes', '> q\n> r\n\n> s'],
    ['code', '```\ncode\n\n    more \\_ *x*\n```\nafter'],
    ['code with a language', '```js\nlet a = `b`;\n```'],
    ['a line', 'a\n---\nb'],
    ['every kind of text', '**b** *i* ***bi*** ~~s~~ `c` ==h== ++u++'],
    ['kinds inside each other', '**bold with *italic* and ~~gone~~** and **==both==**'],
    ['a link', 'See [the site](https://example.com/a_b_c?x=1) now'],
    ['web addresses', 'https://example.com/a_b_c?x=1*2 and www.example.com/_x'],
    ['names with underscores', 'snake_case_name and _x and __init'],
    ['sums', '2 * 3 * 4 and 5 ~ 6'],
    ['a lone star, tilde and backtick', 'five * ten*, about ~5 and 6`'],
    ['paths', 'C:\\path\\to_file\\new'],
    ['html', '<b>hi</b> &amp; &lt; a < b'],
    ['a backslash in code', '`a\\_b\\*` and [x](https://a.b/c\\)d_e_)'],
    ['code words', 'a==b && c==d, i++ and j++ and C++'],
    ['comparing', 'if (a==b && c==d) and C++11 or C++14'],
    ['patterns', '\\.js$ \\d+\\.\\d+ a\\+b \\(x\\) \\[y\\]'],
    ['a shared folder', '\\\\server\\share\\-old'],
    ['a sign between punctuation and a letter', '**Time:**5pm and ==(hi)==now ~~no!~~yes'],
    ['a mark on a part of a word', 're==write==n, un++do++ne and w**(o)**w'],
    ['letter codes', '&#65; &amp;'],
    ['two lines in one item', '- a\n  two\n- b\n    - **c**\n      d\n\n1. e\n   f\n- [ ] g\n  h'],
    ['an item that ends with an empty line', '- a\n  \n  b'],
    ['signs beside the end of a line in an item', '- a\n  **(b)** c\n  ~~"d"~~ e\n- *(f)*\n  ==-g-== h\n  ++[i]++'],
    ['a number in an item', '- 1. x\n- [ ] 2. y\n1. 3. z'],
    ['empty lines at the end of code', '```\n\na\n\n\n```\nb'],
    ['an address in code', 'run `curl https://a.example/x -o f` now\n**see https://a.example/abc. ok**'],
    ['a sign that is text', '\\# x\n1\\. x\n\\- x\n\\> x\n\\[ ] x\n\\---'],
    ['signs in an address', 'https://a.co/x?a==b&c==d *so* www.a.co/_x_*y*'],
    ['a marked address', '==https://a.co/b== **https://a.co/c**, ++www.a.co++'],
    ['a table as text', '|a|b|\n|-|-|\n|1|2|'],
    ['spaces and tabs', '    four\n\ttab\ntrailing  \nnext'],
    ['Nepali', 'नमस्ते **दुनिया**। राम_श्याम'],
    ['nothing', ''],
  ])('%s', (_name, text) => {
    expect(trip(text)).toBe(text);
  });

  it('writes the other spellings one way', () => {
    expect(trip('[ ] a\n[x] b')).toBe('- [ ] a\n- [x] b');
    expect(trip('_i_ and __b__')).toBe('*i* and **b**');
    expect(trip('==**b**==')).toBe('**==b==**');
    expect(trip('***\n___')).toBe('---\n---');
    expect(trip('- a\n  - b')).toBe('- a\n    - b');
  });

  it('cleans up backslashes an older version left', () => {
    expect(trip('my\\_file\\_name and 2 \\* 3')).toBe('my_file_name and 2 * 3');
  });
});

describe('signs that were typed as signs', () => {
  const write = (text) => {
    const editor = makeEditor();
    editor.update(() => { $getRoot().append($createParagraphNode().append($createTextNode(text))); }, { discrete: true });
    return editor;
  };

  it.each(['*not italic*', '**not bold**', '_not italic_', '~~still here~~', '`not code`', '* not a list', '***', '```'])('%s stays text', (text) => {
    const editor = write(text);
    const again = load(save(editor));
    expect(shape(again)).toEqual(shape(editor));
  });

  it('only keeps the backslashes that matter', () => {
    expect(save(write('*a* and b_c'))).toBe('\\*a\\* and b_c');
    expect(save(write('one * two'))).toBe('one * two');
    expect(save(write('\\*'))).toBe('\\\\\\*');
  });
});

describe('what reads as a sign and what does not', () => {
  /** Every character with its format. A space has none worth comparing. */
  const looks = (editor) => editor.read(() => $getRoot().getAllTextNodes()
    .map((node) => [...node.getTextContent()].map((c) => (/\s/.test(c) ? c : c + node.getFormat())).join('')).join(''));
  const HIGHLIGHT = 128;
  const formats = (text) => load(text).read(() => $getRoot().getAllTextNodes().map((n) => [n.getTextContent(), n.getFormat()]));

  it('two comparisons are not a highlight', () => {
    expect(formats('a==b && c==d')).toEqual([['a==b && c==d', 0]]);
    expect(formats('C++11 and C++14')).toEqual([['C++11 and C++14', 0]]);
    expect(formats('2*(3)*4, i++;j++')).toEqual([['2*(3)*4, i++;j++', 0]]);
    expect(formats('a ==b== c')).toEqual([['a ', 0], ['b', HIGHLIGHT], [' c', 0]]);
    expect(formats('a==b==c')).toEqual([['a', 0], ['b', HIGHLIGHT], ['c', 0]]);
  });

  it('a sign closes right before a letter', () => {
    expect(formats('**Time:**5pm')).toEqual([['Time:', 1], ['5pm', 0]]);
  });

  it('a line that starts under the words of an item belongs to it', () => {
    const kinds = (text) => load(text).read(() => $getRoot().getChildren().map((n) => n.getType()));
    expect(kinds('- a\n  two\n- b')).toEqual(['list']);
    expect(kinds('- a\ntwo\n- b')).toEqual(['list', 'paragraph', 'list']);
    expect(kinds('- a\n    two')).toEqual(['list']);
    expect(kinds('- a\n two')).toEqual(['list', 'paragraph']);
  });

  it('text that starts with a sign stays text', () => {
    const editor = makeEditor();
    editor.update(() => {
      for (const text of ['# x', '- x', '2. x', '> x', '#x']) $getRoot().append($createParagraphNode().append($createTextNode(text)));
    }, { discrete: true });
    expect(save(editor)).toBe('\\# x\n\\- x\n2\\. x\n\\> x\n#x');
    expect(save(load(save(editor)))).toBe(save(editor));
  });

  // A small fixed generator, so a failure can be run again.
  const random = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  /** Random paragraphs of up to three pieces, each with a format or without. */
  function each(times, pieces, check) {
    const next = random(7);
    const pick = (list) => list[Math.floor(next() * list.length)];
    for (let n = 0; n < times; n++) {
      const editor = makeEditor();
      editor.update(() => {
        // Not at the start, where 1. and - make a list.
        const p = $createParagraphNode().append($createTextNode('x '));
        const parts = 1 + Math.floor(next() * 3);
        for (let i = 0; i < parts; i++) {
          const text = Array.from({ length: 1 + Math.floor(next() * 7) }, () => pick(pieces)).join('');
          const node = $createTextNode(text);
          if (next() < 0.4) node.toggleFormat(pick(['bold', 'italic', 'strikethrough', 'underline', 'highlight', 'code']));
          p.append(node);
        }
        $getRoot().append(p);
      }, { discrete: true });
      check(editor);
    }
  }

  it('formatted words look the same after a save, whatever stands around them', () => {
    let coded = 0;
    each(2500, ['a', 'bc', ' ', ' ', '.', ',', '!', ':', '(', ')', '1', 'न', '-', '/'], (editor) => {
      const text = save(editor);
      expect(looks(load(text)), text).toBe(looks(editor));
      expect(text).not.toContain('\\');
      if (text.includes('&#')) coded += 1;
    });
    // A letter as a number is the last resort, for a mark that starts inside a word with a comma.
    expect(coded).toBeLessThan(100);
  });

  it('lines in items, quotes and text stay where they are, whatever they start with', () => {
    const next = random(11);
    const pick = (list) => list[Math.floor(next() * list.length)];
    const START = ['', '', '', ' ', '  ', '- ', '* ', '+ ', '1. ', '12. ', '# ', '> ', '```', '---', '[ ] ', '\\- ', '\\\\1. ', '\\', '1\\. ', '\\# ', '\\\\'];
    const line = () => pick(START) + pick(['a', 'b c', 'https://a.co/_x_/y', 'C:\\', 'd ', '']);
    const text = (count) => Array.from({ length: count }, (_, i) => [
      ...(i ? [$createLineBreakNode()] : []), ...[line()].filter(Boolean).map((t) => $createTextNode(t)),
    ]).flat();
    const tree = (node) => (node.getChildren ? `${node.getType()}(${node.getChildren().map(tree).join()})` : node.getTextContent().replaceAll('\u00a0', ' '));
    const look = (editor) => editor.read(() => tree($getRoot()));
    for (let n = 0; n < 1500; n++) {
      const editor = makeEditor();
      editor.update(() => {
        for (let i = 0; i < 3; i++) {
          // The first line of an item starts with a letter: a sign there is a list in a list.
          const items = Array.from({ length: 2 }, () => $createListItemNode().append($createTextNode('x '), ...text(1 + Math.floor(next() * 3))));
          $getRoot().append($createListNode(pick(['bullet', 'number'])).append(...items), $createParagraphNode().append(...text(1)));
          if (next() < 0.3) $getRoot().append($createParagraphNode(), $createQuoteNode().append($createTextNode('x'), ...text(1)));
        }
      }, { discrete: true });
      const stored = save(editor);
      expect(look(load(stored)), stored).toBe(look(editor));
      expect(save(load(stored))).toBe(stored);
      expect(stored).not.toMatch(/&#|\u1680/);
    }
  }, 20_000);

  it('a mark at the start or end of any line in an item stays', () => {
    const next = random(3);
    const pick = (list) => list[Math.floor(next() * list.length)];
    const letters = (editor) => editor.read(() => $getRoot().getAllTextNodes().map((node) => (
      [...node.getTextContent()].map((ch) => (/\s/.test(ch) ? ch : ch + node.getFormat())).join(''))).join(''));
    for (let n = 0; n < 1000; n++) {
      const editor = makeEditor();
      editor.update(() => {
        const item = $createListItemNode().append($createTextNode('x '));
        for (let i = 0; i < 3; i++) {
          if (i) item.append($createLineBreakNode());
          for (let k = 0; k < 2; k++) {
            const text = $createTextNode(pick(['a', '(b)', '"c"', '-d-', 'e.', ' f ', '{g}', '1']));
            if (next() < 0.6) text.toggleFormat(pick(['bold', 'italic', 'strikethrough', 'underline', 'highlight']));
            item.append(text);
          }
        }
        $getRoot().append($createListNode('bullet').append(item));
      }, { discrete: true });
      const stored = save(editor);
      expect(letters(load(stored)), stored).toBe(letters(editor));
      expect(save(load(stored))).toBe(stored);
    }
  }, 20_000);

  it('typed signs keep every character', () => {
    each(2500, ['a', 'bc', ' ', ' ', '_', '*', '~', '`', '**', '~~', '==', '++', '\\', '.', '(', '1'], (editor) => {
      const text = save(editor);
      const letters = (from) => from.read(() => $getRoot().getTextContent()).replace(/[^a-z0-9.(]/g, '');
      expect(letters(load(text)), text).toBe(letters(editor));
    });
  });
});
