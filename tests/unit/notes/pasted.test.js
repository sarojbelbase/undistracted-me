import { describe, expect, it } from 'vitest';
import { $insertDataTransferForRichText } from '@lexical/clipboard';
import { $getRoot, createEditor } from 'lexical';
import { $writeNote, NODES } from '../../../app/widgets/notes/editor/markdown';
import { tidyPasted } from '../../../app/widgets/notes/editor/pasted';

/** What a note holds after this HTML was pasted into an empty one. */
function pasted(html) {
  const editor = createEditor({ nodes: NODES, onError: (error) => { throw error; } });
  const data = { getData: (type) => (type === 'text/html' ? tidyPasted(html) : '') };
  editor.update(() => $insertDataTransferForRichText(data, $getRoot().clear().selectEnd(), editor), { discrete: true });
  return editor.read(() => $writeNote());
}

const wordLine = (level, mark, text) => `<p class=MsoListParagraphCxSpMiddle style='text-indent:-.25in;mso-list:l0 level${level} lfo1'><![if !supportLists]><span style='mso-list:Ignore'>${mark}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span><![endif]>${text}<o:p></o:p></p>`;

describe('what comes from another app', () => {
  it('code comes without the buttons and labels around it', () => {
    expect(pasted('<p>Run</p><pre><div><div>python</div><button>Copy code</button><code><span>print</span>(1)\n  x\n</code></div></pre><p>End</p>'))
      .toBe('Run\n```\nprint(1)\n  x\n```\nEnd');
  });

  it('a Word list is a list, with its levels', () => {
    expect(pasted(`<p>Before</p>${wordLine(1, '·', 'One')}${wordLine(2, 'o', 'Deep')}${wordLine(1, '·', 'Two')}<p>Between</p>${wordLine(1, '1.', 'First')}${wordLine(1, '2.', 'Second')}`))
      .toBe('Before\n- One\n    - Deep\n- Two\nBetween\n1. First\n2. Second');
  });

  it('an empty line in a mail stays', () => {
    expect(pasted('<div>Hi Ram,</div><div><br></div><div>Send the <b>file</b>.</div>')).toBe('Hi Ram,\n\nSend the **file**.');
  });

  it('a table inside a page is one line for each row', () => {
    expect(pasted('<h2>Prices</h2><table><tr><th>Name</th><th>Qty</th></tr><tr><td>Rice</td><td>2 <i>kg</i></td></tr></table>'))
      .toBe('## Prices\nName\tQty\nRice\t2 kg');
  });

  it('a link keeps its words, without a second underline', () => {
    expect(pasted('<p><a href="https://example.com/doc"><span style="text-decoration:underline">doc</span></a> and <a href="/here">here</a></p>'))
      .toBe('[doc](https://example.com/doc) and here');
  });

  it('every line of a quote is a line of the quote', () => {
    expect(pasted('<blockquote><p>First part.</p><p>Second <b>part</b>.</p></blockquote><p>a</p>')).toBe('> First part.\n> Second **part**.\na');
    expect(pasted('<blockquote>q<ul><li>l1</li><li>l2</li></ul></blockquote>')).toBe('> q\n> l1\n> l2');
    expect(pasted('<blockquote>one</blockquote>')).toBe('> one');
  });

  it('a step with code has the code under it, and the numbers go on', () => {
    expect(pasted('<ol><li><p>Install it:</p><pre><code>npm i</code></pre></li><li><p>Run it:</p><pre><code>npm start\n  --fast</code></pre><p>Then wait.</p></li><li>Done</li></ol>'))
      .toBe('1. Install it:\n```\nnpm i\n```\n2. Run it:\n```\nnpm start\n  --fast\n```\nThen wait.\n3. Done');
  });

  it('an item with two paragraphs has two lines, and its list stays a list', () => {
    expect(pasted('<ul><li><p>a</p><p>two</p><ul><li>deep</li></ul></li><li><p>b</p></li></ul>')).toBe('- a\n  two\n    - deep\n- b');
  });

  it('nothing that runs or only decorates comes in', () => {
    expect(pasted('<h1>T</h1><script>x()</script><style>p{}</style><div></div><svg><text>no</text></svg><p>a</p><br class="Apple-interchange-newline">'))
      .toBe('# T\na');
  });

  it.each([
    ['a box beside a paragraph', '<ul><li><input type="checkbox" checked> <p>done</p></li><li><input type="checkbox"> <p>not</p><p>more</p></li></ul>', '- [x] done\n- [ ] not\n  more'],
    ['a box in a label', '<ul><li><label><input type="checkbox"> a <b>b</b></label></li><li><label><input type="checkbox" checked>c</label></li></ul>', '- [ ] a **b**\n- [x] c'],
    ['from GitHub', '<ul class="contains-task-list"><li class="task-list-item"><input type="checkbox" class="task-list-item-checkbox" checked=""> a</li><li class="task-list-item"><input type="checkbox"> b<ul><li>c</li></ul></li></ul>', '- [x] a\n- [ ] b\n    - c'],
    ['tasks among other items', '<ul class="contains-task-list"><li>a</li><li><input type="checkbox"> b</li><li>c</li></ul>', '- a\n- [ ] b\n- c'],
  ])('tasks: %s', (_name, html, note) => expect(pasted(html)).toBe(note));
});
