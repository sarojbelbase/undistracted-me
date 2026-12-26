/**
 * The full-screen note editor: everything it promises, with real keys.
 *
 * What counts is the stored text (the card shows it, sync sends it, a reload reads
 * it), so each test looks there and not only at the page.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });

const PAGE = '/entries/index.html';

test.beforeEach(({ context }) => context.route(/example\.com/, (route) => route.fulfill({ body: 'ok' })));

async function open(page, notes = ['Plan\n'], { style = 'paper', mode = 'light', wait = true } = {}) {
  await page.addInitScript(({ list, look }) => {
    if (sessionStorage.seeded) return;
    sessionStorage.seeded = '1';
    localStorage.setItem('language', 'en');
    localStorage.setItem('app_mode', look.mode);
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: { defaultView: 'note', quickTourSeenVersion: '99.0.0', whatsNewSeenVersion: '99.0.0', cardStyle: look.style, mode: look.mode },
      version: 5,
    }));
    localStorage.setItem('widget_instances', JSON.stringify({
      state: {
        instances: [{ id: 'notes', type: 'notes' }],
        widgetSettings: { notes: { notes: list.map((text, i) => ({ id: `n${i}`, text, updatedAt: 1 })), idx: 0 } },
      },
      version: 0,
    }));
  }, { list: notes, look: { style, mode } });
  await page.goto(PAGE);
  if (!wait) return;
  await body(page).waitFor();
  await expect(body(page).or(title(page)).and(page.locator(':focus'))).toHaveCount(1);
}

const body = (page) => page.locator('[data-lexical-editor]');
const title = (page) => page.locator('#notes-title');
const stored = (page, id = 'n0') => page.evaluate((noteId) => JSON.parse(localStorage.widget_instances)
  .state.widgetSettings.notes.notes.find((n) => n.id === noteId)?.text, id);
const saved = (page, text, id) => expect.poll(() => stored(page, id), { timeout: 4000 }).toBe(text);
const type = (page, text) => page.keyboard.type(text);
const press = async (page, ...keys) => { for (const key of keys) await page.keyboard.press(key); };
const bar = (page) => page.getByRole('toolbar', { name: 'Format the selected text' });

async function paste(page, { text = '', html = '' }) {
  await page.evaluate(({ plain, rich }) => {
    const data = new DataTransfer();
    if (plain) data.setData('text/plain', plain);
    if (rich) data.setData('text/html', rich);
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, { plain: text, rich: html });
}

test.describe('Note editor: signs at the start of a line', () => {
  const LINES = [
    ['# Big', '.lex-h1', '# Big'],
    ['## Mid', '.lex-h2', '## Mid'],
    ['### Small', '.lex-h3', '### Small'],
    ['- Item', '.lex-ul > .lex-li', '- Item'],
    ['1. Item', '.lex-ol > .lex-li', '1. Item'],
    ['[ ] Do', '.lex-li-unchecked', '- [ ] Do'],
    ['- [x] Done', '.lex-li-checked', '- [x] Done'],
    ['> Said', '.lex-blockquote', '> Said'],
  ];
  for (const [typed, selector, text] of LINES) {
    test(`"${typed}" is styled and stored`, async ({ page }) => {
      await open(page);
      await type(page, typed);
      await expect(body(page).locator(selector)).toHaveCount(1);
      await saved(page, `Plan\n${text}`);
      await page.reload();
      await expect(body(page).locator(selector)).toHaveCount(1);
    });
  }

  test('``` and --- with Enter', async ({ page }) => {
    await open(page);
    await type(page, '```');
    await press(page, 'Enter');
    await type(page, 'a = 1;');
    await expect(body(page).locator('.lex-code-block')).toHaveText('a = 1;');
    await press(page, 'Enter', 'Enter', 'Enter');
    await type(page, '---');
    await press(page, 'Enter');
    await type(page, 'after');
    await expect(body(page).locator('hr.lex-rule')).toHaveCount(1);
    await saved(page, 'Plan\n```\na = 1;\n```\n---\nafter');
  });
});

test.describe('Note editor: words', () => {
  test('signs around words', async ({ page }) => {
    await open(page);
    await type(page, 'a **b** *c* ~~d~~ ==e== ++f++ `g` h');
    for (const cls of ['bold', 'italic', 'strike', 'highlight', 'underline', 'inline-code']) {
      await expect(body(page).locator(`.lex-${cls}`)).toHaveCount(1);
    }
    await saved(page, 'Plan\na **b** *c* ~~d~~ ==e== ++f++ `g` h');
  });

  const KEYS = [
    ['Control+b', 'bold', '**word**'], ['Control+i', 'italic', '*word*'], ['Control+u', 'underline', '++word++'],
    ['Control+Shift+x', 'strike', '~~word~~'], ['Control+Shift+h', 'highlight', '==word=='], ['Control+e', 'inline-code', '`word`'],
  ];
  for (const [key, cls, text] of KEYS) {
    test(`${key} survives a reload`, async ({ page }) => {
      await open(page, ['Plan\nword']);
      await press(page, 'Control+a', key);
      await expect(body(page).locator(`.lex-${cls}`)).toHaveText('word');
      await saved(page, `Plan\n${text}`);
      await page.reload();
      await expect(body(page).locator(`.lex-${cls}`)).toHaveText('word');
    });
  }

  test('text with signs that mean nothing is stored as typed', async ({ page }) => {
    await open(page);
    await type(page, 'my_file_name.js, 2 * 3 = 6, a~b, i++ and C:\\temp');
    await saved(page, 'Plan\nmy_file_name.js, 2 * 3 = 6, a~b, i++ and C:\\temp');
  });
});

test.describe('Note editor: lists', () => {
  test('Tab goes in, Shift+Tab out, Enter on an empty item leaves', async ({ page }) => {
    await open(page);
    await type(page, '- one');
    await press(page, 'Enter', 'Tab');
    await type(page, 'two');
    await press(page, 'Enter', 'Shift+Tab');
    await type(page, 'three');
    await press(page, 'Enter', 'Enter');
    await type(page, 'text');
    await saved(page, 'Plan\n- one\n    - two\n- three\ntext');
  });

  test('only the line with a typed box turns into a checklist', async ({ page }) => {
    await open(page, ['Plan\n- one\n- \n- three']);
    await press(page, 'ArrowUp');
    await type(page, '[ ] two');
    await saved(page, 'Plan\n- one\n- [ ] two\n- three');
    await expect(body(page).locator('.lex-li-unchecked')).toHaveText('two');
  });

  test('a click on the box ticks it, a click on the words does not', async ({ page }) => {
    await open(page, ['Plan\n- [ ] Milk and a long line']);
    const item = body(page).locator('.lex-li');
    const box = await item.boundingBox();
    await page.mouse.click(box.x + 60, box.y + box.height / 2);
    await expect(body(page).locator('.lex-li-checked')).toHaveCount(0);
    await page.mouse.click(box.x + 8, box.y + box.height / 2);
    await expect(body(page).locator('.lex-li-checked')).toHaveCount(1);
    await saved(page, 'Plan\n- [x] Milk and a long line');
    await press(page, 'Control+Enter');
    await saved(page, 'Plan\n- [ ] Milk and a long line');
  });
});

test.describe('Note editor: title and text are one page', () => {
  test('Enter and arrow down go into the text, arrow up and Backspace back', async ({ page }) => {
    await open(page, ['Plan\nfirst\nlast']);
    await title(page).click();
    await press(page, 'Enter');
    await type(page, 'A ');
    await saved(page, 'Plan\nA first\nlast');
    await press(page, 'ArrowUp');
    await expect(title(page)).toBeFocused();
    await press(page, 'ArrowDown', 'Home', 'Backspace');
    await expect(title(page)).toBeFocused();
    await saved(page, 'Plan\nA first\nlast');
  });

  test('a long title wraps instead of running out of sight', async ({ page }) => {
    await open(page, ['\n']);
    const one = (await title(page).boundingBox()).height;
    await title(page).fill('A title that is much longer than one line of this page can hold at this size');
    await expect.poll(async () => (await title(page).boundingBox()).height).toBeGreaterThan(one * 1.6);
  });

  test('several lines pasted into the title: the first is the title, the rest the text', async ({ page }) => {
    await open(page, ['\nold']);
    await title(page).click();
    await paste(page, { text: '# Trip\n\n- [ ] Pack\nGo' });
    await expect(title(page)).toHaveValue('Trip');
    await saved(page, 'Trip\n- [ ] Pack\nGo\nold');
  });

  test('a new note starts in its title, the next note at its top', async ({ page }) => {
    await open(page, [`One\n${'line\n'.repeat(80)}`, 'Two\nx']);
    await page.getByRole('button', { name: 'New note' }).click();
    await expect(title(page)).toBeFocused();
    await expect(title(page)).toHaveValue('');
    await page.getByRole('button', { name: 'Previous note' }).click();
    await expect(body(page)).toBeFocused();
    await expect(title(page)).toBeInViewport();
  });
});

test.describe('Note editor: copy and paste', () => {
  test('markdown from another app is styled', async ({ page }) => {
    await open(page);
    await paste(page, { text: '## Day 1\n- [x] Bus\n- **Lunch**\n\n[map](https://example.com/a_b)' });
    await expect(body(page).locator('.lex-h2')).toHaveText('Day 1');
    await saved(page, 'Plan\n## Day 1\n- [x] Bus\n- **Lunch**\n\n[map](https://example.com/a_b)');
  });

  test('a web page keeps its headings, lists and links', async ({ page }) => {
    await open(page);
    await paste(page, { text: 'Day\nBus\nmap', html: '<h2>Day</h2><ul><li>Bus</li></ul><p>See <a href="https://example.com">map</a></p>' });
    await saved(page, 'Plan\n## Day\n- Bus\nSee [map](https://example.com)');
  });

  test('a table keeps its cells apart', async ({ page }) => {
    await open(page);
    await paste(page, { text: 'Name\tQty\nRice\t2', html: '<table><tr><td>Name</td><td>Qty</td></tr><tr><td>Rice</td><td>2</td></tr></table>' });
    await expect.poll(() => stored(page)).toMatch(/Name\s+Qty\nRice\s+2/);
  });

  test('an address over selected words makes them a link', async ({ page }) => {
    await open(page, ['Plan\nthe map']);
    await press(page, 'Control+a');
    await paste(page, { text: 'https://example.com/x' });
    await saved(page, 'Plan\n[the map](https://example.com/x)');
  });

  test('lines pasted into a title: only the first joins it', async ({ page }) => {
    await open(page, ['T\n# Plan ']);
    await paste(page, { text: 'one\ntwo' });
    await saved(page, 'T\n# Plan one\ntwo');
  });

  test('code from a chat comes without its Copy button', async ({ page }) => {
    await open(page);
    await paste(page, { text: 'print(1)', html: '<pre><div>python</div><button>Copy code</button><code>print(1)\n</code></pre>' });
    await saved(page, 'Plan\n```\nprint(1)\n```');
  });

  test('copy and paste inside a note loses nothing', async ({ page }) => {
    const text = '# Day\n- [x] Bus\n- [ ] ==Pay==\n\n> Go';
    await open(page, [`Plan\n${text}`, 'Two\n']);
    await press(page, 'Control+a', 'Control+c');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
    await page.getByRole('button', { name: 'Next note' }).click();
    await body(page).click();
    await press(page, 'Control+v');
    await saved(page, `Two\n${text}`, 'n1');
  });
});

test.describe('Note editor: links', () => {
  test('Ctrl+Shift+K adds, edits and removes a link', async ({ page }) => {
    await open(page, ['Plan\nthe map']);
    await press(page, 'Control+a', 'Control+Shift+k');
    const dialog = page.getByRole('dialog', { name: 'Add link' });
    await expect(dialog.getByRole('textbox', { name: 'Web address' })).toBeFocused();
    await type(page, 'not an address');
    await press(page, 'Enter');
    await expect(dialog.getByRole('alert')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Web address' }).fill('example.com/map');
    await press(page, 'Enter');
    await expect(dialog).toHaveCount(0);
    await saved(page, 'Plan\n[the map](https://example.com/map)');
    await expect(body(page)).toBeFocused();

    await press(page, 'Control+Shift+k');
    const edit = page.getByRole('dialog', { name: 'Edit link' });
    await expect(edit.getByRole('textbox', { name: 'Web address' })).toHaveValue('https://example.com/map');
    await edit.getByRole('textbox', { name: 'Text' }).fill('a map');
    await edit.getByRole('button', { name: 'Save link' }).click();
    await saved(page, 'Plan\n[a map](https://example.com/map)');

    await press(page, 'Control+Shift+k');
    await edit.getByRole('button', { name: 'Remove link' }).click();
    await saved(page, 'Plan\na map');
  });

  test('Escape closes the dialog, not the note, and the words stay selected', async ({ page }) => {
    await open(page, ['Plan\nthe map']);
    await press(page, 'Control+a', 'Control+Shift+k', 'Escape');
    await expect(page.getByRole('dialog', { name: 'Add link' })).toHaveCount(0);
    await expect(body(page)).toBeFocused();
    expect(await page.evaluate(() => getSelection().toString())).toBe('the map');
    await saved(page, 'Plan\nthe map');
  });

  test('a typed address is a link and stays plain text', async ({ page }) => {
    await open(page);
    await type(page, 'see https://example.com/a_b, ok');
    await expect(body(page).locator('a.lex-link')).toHaveAttribute('href', 'https://example.com/a_b');
    await saved(page, 'Plan\nsee https://example.com/a_b, ok');
    const popup = page.waitForEvent('popup');
    await body(page).locator('a.lex-link').click();
    expect(await (await popup).evaluate(() => globalThis.opener)).toBeNull();
  });
});

test.describe('Note editor: addresses with signs', () => {
  for (const address of [
    'https://a.example/_b_/c', 'https://a.example/**b**/c', 'https://a.example/~~b~~/c',
    'https://a.example/==b==/c', 'www.a.example/*b*/c', 'https://a.example/x?a==b&c=*1*',
  ]) {
    test(`${address} is one link, stored as typed`, async ({ page }) => {
      await open(page);
      await type(page, `${address} x`);
      await press(page, 'Enter');
      await type(page, `see ${address} **bold** `);
      await saved(page, `Plan\n${address} x\nsee ${address} **bold** `);
      await expect(body(page).locator('a.lex-link')).toHaveText([address, address]);
      await expect(body(page).locator('a.lex-link .lex-bold, a.lex-link .lex-italic, a.lex-link .lex-strike')).toHaveCount(0);
      await page.reload();
      await expect(body(page).locator('a.lex-link')).toHaveText([address, address]);
    });
  }

  test('signs around an address still work, and bold takes all of it', async ({ page }) => {
    await open(page);
    await type(page, '**https://a.example/b** ');
    await expect(body(page).locator('.lex-bold')).toHaveText('https://a.example/b');
    await saved(page, 'Plan\n**https://a.example/b** ');
    await press(page, 'Enter');
    await type(page, 'https://a.example/two');
    await press(page, 'Shift+Control+ArrowLeft', 'Control+b');
    await saved(page, 'Plan\n**https://a.example/b** \n**https://a.example/two**');
  });

  for (const [typed, link] of [
    ['**Docs: https://a.example/guide** and more', 'https://a.example/guide'],
    ['(https://a.example/abc) x', 'https://a.example/abc'],
    ['is it https://a.example/x? yes', 'https://a.example/x'],
  ]) {
    test(`"${typed}" keeps its address`, async ({ page }) => {
      await open(page);
      await type(page, typed);
      await saved(page, `Plan\n${typed}`);
      await expect(body(page).locator('a.lex-link')).toHaveText([link]);
      await page.reload();
      await expect(body(page).locator('a.lex-link')).toHaveText([link]);
      await expect(body(page).locator('.lex-bold')).toHaveCount(typed.startsWith('**') ? 2 : 0);
    });
  }

  test('a whole line with an address in it can be bold, and code has no links', async ({ page }) => {
    await open(page, ['Plan\nrun `curl https://a.example/x -o f` now\nsee https://a.example/abc. ok']);
    await expect(body(page).locator('a.lex-link')).toHaveCount(1);
    await press(page, 'Control+End', 'Shift+Home', 'Control+b');
    await saved(page, 'Plan\nrun `curl https://a.example/x -o f` now\n**see https://a.example/abc. ok**');
    await press(page, 'Control+u');
    await saved(page, 'Plan\nrun `curl https://a.example/x -o f` now\n**++see https://a.example/abc. ok++**');
    await press(page, 'Control+u', 'Control+b');
    await saved(page, 'Plan\nrun `curl https://a.example/x -o f` now\nsee https://a.example/abc. ok');
  });

  test('an address that is changed or cut is the link it reads as', async ({ page }) => {
    await open(page, ['Plan\nhttps://a.example/abc end']);
    const link = body(page).locator('a.lex-link');
    await press(page, 'Home');
    for (let i = 0; i < 'https://a.example/abc'.length; i++) await press(page, 'ArrowRight');
    await type(page, '/d');
    await expect(link).toHaveAttribute('href', 'https://a.example/abc/d');
    await type(page, ' e');
    await expect(link).toHaveText(['https://a.example/abc/d']);
    await saved(page, 'Plan\nhttps://a.example/abc/d e end');
    await press(page, 'Home', 'Delete');
    await expect(link).toHaveCount(0);
    await press(page, 'Control+z');
    await expect(link).toHaveText(['https://a.example/abc/d']);
  });

  test('words selected with a space keep it and their bold, two lines are two links', async ({ page }) => {
    await open(page, ['Plan\na **bold** end\n- one\n  two']);
    const dialog = page.getByRole('dialog', { name: 'Add link' });
    await press(page, 'Control+Home', ...Array(7).fill('Shift+ArrowRight'));
    expect(await page.evaluate(() => getSelection().toString())).toBe('a bold ');
    await press(page, 'Control+Shift+k');
    await dialog.getByLabel('Address').fill('https://b.example/y');
    await press(page, 'Enter');
    await saved(page, 'Plan\n[a **bold** ](https://b.example/y)end\n- one\n  two');
    await press(page, 'Control+End', 'Shift+ArrowUp', 'Shift+Home', 'Control+Shift+k');
    await dialog.getByLabel('Address').fill('https://b.example/z');
    await press(page, 'Enter');
    await expect.poll(() => stored(page)).toContain('- [one](https://b.example/z)\n  [two](https://b.example/z)');
  });

  test('a pasted link over two lines is a link in each', async ({ page }) => {
    await open(page);
    await paste(page, { text: 'a b c', html: '<ul><li><a href="https://b.example">a<br>b</a> c</li></ul>' });
    await saved(page, 'Plan\n- [a](https://b.example)\n  [b](https://b.example) c');
  });

  test('a new address for half a link and more leaves the other half', async ({ page }) => {
    await open(page, ['Plan\n[abcdef](https://a.example/x) end']);
    await press(page, 'Home', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Shift+End', 'Control+Shift+k');
    const dialog = page.getByRole('dialog', { name: 'Add link' });
    await dialog.getByLabel('Address').fill('https://b.example/y');
    await press(page, 'Enter');
    await saved(page, 'Plan\n[abc](https://a.example/x)[def end](https://b.example/y)');
  });
});

test.describe('Note editor: the bar and the Format menu', () => {
  test('selected words get a bar that formats them', async ({ page }) => {
    await open(page, ['Plan\nsome words']);
    await press(page, 'Control+Shift+ArrowLeft');
    await expect(bar(page)).toBeVisible();
    await bar(page).getByRole('button', { name: 'Bold' }).click();
    await expect(bar(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true');
    await saved(page, 'Plan\nsome **words**');
    await bar(page).getByRole('button', { name: 'Text' }).click();
    await page.getByRole('menuitemradio', { name: 'Heading', exact: true }).click();
    await saved(page, 'Plan\n## some **words**');
    await expect(body(page)).toBeFocused();
    await press(page, 'ArrowRight');
    await expect(bar(page)).toHaveCount(0);
  });

  test('Escape puts the bar away first, then leaves the note', async ({ page }) => {
    await open(page, ['Plan\nsome words']);
    await press(page, 'Control+a');
    await expect(bar(page)).toBeVisible();
    await press(page, 'Escape');
    await expect(bar(page)).toHaveCount(0);
    await expect(body(page)).toBeVisible();
    await press(page, 'Escape');
    await expect(page.locator('.notes-fullscreen')).toHaveCount(0);
  });

  test('every kind of line in the Format menu', async ({ page }) => {
    await open(page, ['Plan\nline']);
    const kinds = [
      ['Big heading', '# line'], ['Heading', '## line'], ['Small heading', '### line'], ['List', '- line'],
      ['Numbered list', '1. line'], ['Checklist', '- [ ] line'], ['Quote', '> line'], ['Code', '```\nline\n```'], ['Text', 'line'],
    ];
    for (const [name, text] of kinds) {
      await page.getByRole('button', { name: 'Format', exact: true }).click();
      await page.getByRole('menuitemradio', { name, exact: true }).click();
      await saved(page, `Plan\n${text}`);
      await expect(body(page)).toBeFocused();
    }
  });
});

test.describe('Note editor: what is stored', () => {
  const OLD = 'Plan\n\n\n* star list\n* two\n\n\n__bold__ and _it_\n1. a\n1. b\n***\nsnake_case \\* x  \n\n';

  test('looking at a note never changes it', async ({ page }) => {
    await open(page, [OLD]);
    await press(page, 'ArrowUp', 'ArrowUp', 'Control+a', 'ArrowRight');
    await page.waitForTimeout(700);
    expect(await stored(page)).toBe(OLD);
    expect(await page.evaluate(() => JSON.parse(localStorage.widget_instances).state.widgetSettings.notes.notes[0].updatedAt)).toBe(1);
  });

  test('undo all the way is the old note to the letter', async ({ page }) => {
    await open(page, [OLD]);
    await type(page, 'more');
    await expect.poll(() => stored(page)).toContain('more');
    await press(page, 'Control+z', 'Control+z', 'Control+z', 'Control+z');
    await saved(page, OLD);
  });

  test('the page of the widget gives focus back to the button that opened it', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('undistracted_settings', JSON.stringify({ state: { defaultView: 'canvas', quickTourSeenVersion: '99.0.0', whatsNewSeenVersion: '99.0.0' }, version: 5 }));
      localStorage.setItem('widget_instances', JSON.stringify({ state: { instances: [{ id: 'notes', type: 'notes' }], widgetSettings: { notes: { notes: [{ id: 'n0', text: 'Plan\na', updatedAt: 1 }], idx: 0 } } }, version: 0 }));
    });
    await page.goto(PAGE);
    const opener = page.getByRole('button', { name: 'Open in full screen' });
    await opener.click();
    await expect(body(page)).toBeFocused();
    await type(page, 'b');
    // Tab stays on the page, not in the dashboard behind it.
    for (let i = 0; i < 12; i += 1) {
      await press(page, 'Tab');
      expect(await page.evaluate(() => document.activeElement === document.body
        || !!document.activeElement.closest('.notes-fullscreen'))).toBe(true);
    }
    await body(page).focus();
    await press(page, 'Escape');
    await expect(opener).toBeFocused();
    await expect(page.locator('.notes-textarea')).toHaveValue('ab');
  });

  test('what was typed right before leaving is there', async ({ page }) => {
    await open(page);
    await type(page, 'quick');
    await press(page, 'Escape');
    await saved(page, 'Plan\nquick');
  });
});

test.describe('Note editor: lines, code and undo', () => {
  const reload = async (page) => { await page.reload(); await expect(body(page)).toBeFocused(); };
  const FORMAT = { name: 'Format', exact: true };

  test('Shift+Enter in a list goes on in the same item, also after a reload', async ({ page }) => {
    await open(page, ['Plan\n- a\n- b']);
    await press(page, 'ArrowUp', 'End', 'Shift+Enter');
    await type(page, 'two');
    await saved(page, 'Plan\n- a\n  two\n- b');
    await reload(page);
    await expect(body(page).locator('ul')).toHaveCount(1);
    await expect(body(page).locator('li')).toHaveText(['atwo', 'b']);
    await expect(body(page).locator('li').first().locator('br')).toHaveCount(1);
  });

  test('Shift+Enter in a heading starts a line, and Enter inside a quote keeps the quote', async ({ page }) => {
    await open(page);
    await type(page, '# Day');
    await press(page, 'Shift+Enter');
    await type(page, 'text');
    await press(page, 'Enter');
    await type(page, '> one two');
    await press(page, 'Control+ArrowLeft', 'Enter');
    await saved(page, 'Plan\n# Day\ntext\n> one \n> two');
    await press(page, 'End', 'Enter');
    await type(page, 'out');
    await saved(page, 'Plan\n# Day\ntext\n> one \n> two\nout');
  });

  test('the first words can be undone, typed or pasted', async ({ page }) => {
    await open(page);
    await type(page, 'hello there');
    await press(page, 'Control+z', 'Control+z', 'Control+z');
    await expect(body(page)).toHaveText('');
    await paste(page, { text: 'pasted' });
    await expect(body(page)).toHaveText('pasted');
    await press(page, 'Control+z');
    await expect(body(page)).toHaveText('');
    await type(page, 'again');
    await saved(page, 'Plan\nagain');
  });

  test('a number typed at the start of an item is that number', async ({ page }) => {
    await open(page);
    await type(page, '- a');
    await press(page, 'Enter');
    await type(page, '1. x');
    await saved(page, 'Plan\n- a\n- 1. x');
    await page.reload();
    await expect(body(page).locator('.lex-ul > .lex-li')).toHaveText(['a', '1. x']);
  });

  test('a sign that was undone is text after a reload too', async ({ page }) => {
    await open(page);
    await type(page, '# x');
    await expect(body(page).locator('h1')).toHaveCount(1);
    await press(page, 'Control+z', 'Control+z');
    await expect(body(page).locator('h1')).toHaveCount(0);
    await type(page, 'y');
    const text = await body(page).textContent();
    await saved(page, `Plan\n\\${text}`);
    await reload(page);
    await expect(body(page).locator('h1')).toHaveCount(0);
    await expect(body(page)).toHaveText(text);
  });

  test('Tab and Shift+Tab move the selected lines of code, Alt and an arrow move them up and down', async ({ page }) => {
    const errors = [];
    page.on('console', (m) => { if (/lexical/i.test(m.text())) errors.push(m.text()); });
    await open(page, ['Plan\n```\naa\nbb\n\ncc\n```']);
    await press(page, 'Shift+ArrowUp', 'Shift+ArrowUp', 'Tab');
    await saved(page, 'Plan\n```\naa\n\tbb\n\n\tcc\n```');
    await press(page, 'Tab', 'Shift+Tab', 'Shift+Tab');
    await saved(page, 'Plan\n```\naa\nbb\n\ncc\n```');
    await press(page, 'ArrowRight', 'Alt+ArrowUp', 'Alt+ArrowUp');
    await saved(page, 'Plan\n```\naa\ncc\nbb\n\n```');
    await type(page, 'X');
    await saved(page, 'Plan\n```\naa\nccX\nbb\n\n```');
    await expect(body(page)).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('Format changes every selected line, also when they differ', async ({ page }) => {
    await open(page, ['Plan\n# One\ntwo\n- three']);
    await press(page, 'Control+a');
    await expect(bar(page).getByRole('button', { name: 'Mixed' })).toBeVisible();
    await page.getByRole('button', FORMAT).click();
    await page.getByRole('menuitemradio', { name: 'Big heading' }).click();
    await saved(page, 'Plan\n# One\n# two\n# three');
    await page.getByRole('button', FORMAT).click();
    await page.getByRole('menuitem', { name: 'Line', exact: true }).click();
    await saved(page, 'Plan\n# One\n# two\n# three\n---\n');
  });

  test('the Format menu fits a low window, says what is picked and closes on Tab', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 300 });
    await open(page, ['Plan\n## x']);
    await page.getByRole('button', FORMAT).click();
    const menu = page.getByRole('menu', { name: 'Kind of line' });
    await expect(menu.getByRole('menuitemradio', { name: 'Heading', exact: true })).toBeChecked();
    await press(page, 'End');
    await expect(menu.getByRole('menuitem', { name: 'Line', exact: true })).toBeInViewport({ ratio: 1 });
    await press(page, 'Tab');
    await expect(menu).toHaveCount(0);
    await expect(body(page)).toBeFocused();
  });

  test('what is typed before the editor is there is not lost', async ({ page }) => {
    await page.route(/LexicalEditor/, async (route) => { await new Promise((r) => { setTimeout(r, 1500); }); await route.continue(); });
    await open(page, ['Plan\nsee '], { wait: false });
    await page.locator('[data-note-preview]').waitFor();
    await page.keyboard.type('abx', { delay: 20 });
    await press(page, 'Backspace', 'Enter');
    await page.keyboard.type('- milk', { delay: 20 });
    await expect(body(page)).toHaveCount(0);
    await expect(body(page).locator('li')).toHaveText('milk', { timeout: 8000 });
    await saved(page, 'Plan\nsee ab\n- milk');
    await press(page, ...Array(12).fill('Control+z'));
    await saved(page, 'Plan\nsee ');
  });

  test('a line in an item that starts with a sign stays in the item', async ({ page }) => {
    await open(page);
    await type(page, '- meet');
    for (const line of ['- milk', '1. eggs', '# five', 'https://a.example/_b_']) {
      await press(page, 'Shift+Enter');
      await type(page, line);
    }
    await saved(page, 'Plan\n- meet\n  \\- milk\n  1\\. eggs\n  # five\n  https://a.example/_b_');
    await reload(page);
    await expect(body(page).locator('li')).toHaveCount(1);
    await expect(body(page).locator('li')).toHaveText('meet- milk1. eggs# fivehttps://a.example/_b_');
  });

  test('an item of two lines that becomes text or a heading is two lines', async ({ page }) => {
    await open(page, ['Plan\n- a\n  two']);
    await page.getByRole('button', FORMAT).click();
    await page.getByRole('menuitemradio', { name: 'Big heading' }).click();
    await expect(body(page).locator('h1')).toHaveText(['a', 'two']);
    await saved(page, 'Plan\n# a\n# two');
    await press(page, 'Control+z');
    await saved(page, 'Plan\n- a\n  two');
    await press(page, 'ArrowUp', 'Home', 'Backspace');
    await saved(page, 'Plan\na\ntwo');
    await type(page, '!');
    await saved(page, 'Plan\n!a\ntwo');
  });

  test('a click beside the second line of a task does not tick it', async ({ page }) => {
    await open(page, ['Plan\n- [ ] a\n  two']);
    const task = body(page).locator('li');
    const line = await task.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
    await task.click({ position: { x: 6, y: line * 1.5 } });
    await page.waitForTimeout(200);
    expect(await stored(page)).toBe('Plan\n- [ ] a\n  two');
    await task.click({ position: { x: 6, y: line / 2 } });
    await saved(page, 'Plan\n- [x] a\n  two');
  });

  test('after a click on Next or Delete the next key goes into the note', async ({ page }) => {
    await open(page, ['One\na', 'Two\nb', 'Three\nc']);
    await page.getByRole('button', { name: 'Next note' }).click();
    await expect(body(page)).toBeFocused();
    await type(page, '!');
    await saved(page, 'Two\nb!', 'n1');
    await page.getByRole('button', { name: 'Delete note' }).click();
    await page.getByRole('button', { name: /confirm/i }).click();
    await expect(body(page)).toBeFocused();
    await type(page, '?');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.widget_instances).state.widgetSettings.notes.notes.map((n) => n.text).join('|'))).toMatch(/^(One\na\?\|Three\nc|One\na\|Three\nc\?)$/);
    // With the keyboard the place on the button stays.
    const next = page.getByRole('button', { name: /Next note|Previous note/ }).and(page.locator(':not([aria-disabled])'));
    await next.focus();
    await press(page, 'Enter');
    await page.waitForTimeout(300);
    await expect(body(page)).not.toBeFocused();
  });

  test('a long note opens at its top', async ({ page }) => {
    await open(page, [`Plan\n${'line\n'.repeat(120)}end`]);
    await page.waitForTimeout(200);
    expect(await page.locator('.notes-fullscreen-editor-wrap').evaluate((el) => el.scrollTop)).toBe(0);
    await type(page, '!');
    await expect.poll(() => page.locator('.notes-fullscreen-editor-wrap').evaluate((el) => el.scrollTop)).toBeGreaterThan(500);
    await expect.poll(() => stored(page)).toMatch(/end!$/);
  });
});

test.describe('Note editor: the page in every style', () => {
  for (const mode of ['light', 'dark']) {
    for (const style of ['paper', 'glass']) {
      test(`${style} ${mode}: a flat ground with no rules, no margin line and a neutral quote bar`, async ({ page }) => {
        await open(page, ['Plan\n> said'], { style, mode });
        const look = await page.evaluate(() => {
          const css = (selector, pseudo) => getComputedStyle(document.querySelector(selector), pseudo);
          return {
            ground: css('.notes-fullscreen').backgroundImage,
            pane: css('.notes-fullscreen', '::before').content,
            margin: css('.notes-fullscreen-writing-col', '::before').content,
            rules: css('.notes-lexical-shell', '::before').content,
            fonts: [css('.lex-content').fontFamily, css('.notes-title').fontFamily],
            quote: css('.lex-blockquote').borderLeftColor.match(/[\d.]+/g).slice(0, 3).map(Number),
          };
        });
        expect([look.ground, look.pane, look.margin, look.rules]).toEqual(['none', 'none', 'none', 'none']);
        expect(look.fonts.join()).not.toContain('Kevin');
        if (style === 'paper') expect(look.fonts.every((font) => font.startsWith('"Google Sans"'))).toBe(true);
        // The margin line was red: the bar is the grey of the ink.
        const [r, g, b] = look.quote;
        expect(r > g * 1.5 && r > b * 1.5).toBe(false);
      });
    }
  }

  test('the card on paper keeps its ruled lines and has no margin line', async ({ page }) => {
    await open(page, ['Plan\ntext'], { style: 'paper' });
    await page.getByRole('button', { name: /back to/i }).click();
    const card = page.locator('.notes-writing-surface');
    await card.waitFor();
    expect(await card.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe('none');
    const text = card.locator('.notes-textarea');
    expect(await text.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('linear-gradient');
    expect(await text.evaluate((el) => getComputedStyle(el).fontFamily)).not.toContain('Kevin');
  });

  test('forced colors: a marked word and a ticked box can be seen', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
    await open(page, ['Plan\na ==mark==\n- [x] done\n- [ ] open']);
    const look = await page.evaluate(() => {
      const mark = getComputedStyle(document.querySelector('.lex-highlight'));
      const box = (name) => getComputedStyle(document.querySelector(name), '::before').backgroundColor;
      return { mark: [mark.color, mark.backgroundColor], boxes: [box('.lex-li-checked'), box('.lex-li-unchecked')] };
    });
    expect(look.mark[0]).not.toBe(look.mark[1]);
    expect(look.boxes[0]).not.toBe(look.boxes[1]);
  });
  const NOTE = 'Plan\n# Big\ntext ==mark==\n- [ ] do\n- [x] done\n> said\n```\ncode\n```\n---\nend';
  for (const style of ['paper', 'glass', 'retro', 'solid']) {
    test(`the preview and the editor have the same layout in ${style}`, async ({ page }) => {
      // The editor waits for idle time, so without it the preview stays.
      await page.addInitScript(() => { globalThis.requestIdleCallback = () => 0; globalThis.matchMedia = ((old) => (q) => (q === '(hover: none)' ? { matches: true } : old.call(globalThis, q)))(globalThis.matchMedia); });
      const measure = (selector) => page.evaluate((sel) => [...document.querySelector(sel).children]
        .map((el) => [el.tagName, el.className.trim(), Math.round(el.getBoundingClientRect().top), Math.round(el.getBoundingClientRect().height)]), selector);
      await page.addInitScript(({ look, text }) => {
        localStorage.setItem('undistracted_settings', JSON.stringify({ state: { defaultView: 'note', quickTourSeenVersion: '99.0.0', whatsNewSeenVersion: '99.0.0', cardStyle: look }, version: 5 }));
        localStorage.setItem('widget_instances', JSON.stringify({ state: { instances: [{ id: 'notes', type: 'notes' }], widgetSettings: { notes: { notes: [{ id: 'n0', text, updatedAt: 1 }], idx: 0 } } }, version: 0 }));
      }, { look: style, text: NOTE });
      await page.goto(PAGE);
      await page.locator('[data-note-preview]').waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      const before = await measure('[data-note-preview]');
      const box = await page.locator('.lex-li-unchecked').boundingBox();
      await page.mouse.click(box.x + 60, box.y + box.height / 2);
      await body(page).waitFor();
      await page.waitForTimeout(200);
      expect(await measure('[data-lexical-editor]')).toEqual(before);
      // The caret is where the click was, not at the end.
      await type(page, 'X');
      await expect(body(page).locator('.lex-li-unchecked')).toContainText('X');
    });
  }
});
