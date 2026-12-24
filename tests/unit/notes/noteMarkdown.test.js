/**
 * The note text and the editor are the same thing in two forms: whatever the
 * card shows comes back from the full-screen editor unchanged.
 */
import { describe, expect, it } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from 'lexical';
import { $convertToMarkdownString } from '@lexical/markdown';
import { $readNote, $writeNote, NODES, tidy, TRANSFORMERS } from '../../../app/widgets/notes/editor/markdown';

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

describe('any text at all', () => {
  // A small fixed generator, so a failure can be run again.
  const random = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const PIECES = ['a', 'bc', ' ', ' ', '_', '*', '~', '`', '**', '~~', '\\', '.', ',', '(', ')', '1', 'न', '-', '/', ':'];

  it('means the same with and without the backslashes that were taken out', () => {
    const next = random(7);
    const pick = (list) => list[Math.floor(next() * list.length)];
    for (let n = 0; n < 4000; n++) {
      const editor = makeEditor();
      editor.update(() => {
        const p = $createParagraphNode();
        const parts = 1 + Math.floor(next() * 3);
        for (let i = 0; i < parts; i++) {
          const text = Array.from({ length: 1 + Math.floor(next() * 7) }, () => pick(PIECES)).join('');
          const node = $createTextNode(text);
          if (next() < 0.35) node.toggleFormat(pick(['bold', 'italic', 'strikethrough', 'code']));
          p.append(node);
        }
        $getRoot().append(p);
      }, { discrete: true });
      const full = editor.read(() => $convertToMarkdownString(TRANSFORMERS, undefined, { shouldPreserveNewLines: true, punctuation: 'cjk-friendly' }));
      const short = tidy(full);
      expect(shape(load(short)), JSON.stringify({ full, short })).toEqual(shape(load(full)));
    }
  });
});
