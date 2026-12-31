/**
 * The page is an app, not a document: its words cannot be selected. Fields, the
 * note editor and things made to be copied still can.
 */
import { test, expect } from '@playwright/test';

test('only fields and copyable things can be selected', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const select = await page.evaluate(() => {
    const of = (html) => {
      const box = document.body.appendChild(document.createElement('div'));
      box.innerHTML = html;
      const value = getComputedStyle(box.querySelector('[data-t]')).userSelect;
      box.remove();
      return value;
    };
    return {
      words: of('<p data-t>words</p>'),
      menu: of('<div class="um-menu"><span data-t>Remove</span></div>'),
      field: of('<input data-t>'),
      editor: of('<div contenteditable="true"><p data-t>note</p></div>'),
      command: of('<pre data-t>npx something</pre>'),
      codeOnCard: of('<div class="um-card"><pre data-t>saved</pre></div>'),
      about: of('<div class="agd-about"><span data-t>Join here</span></div>'),
    };
  });
  expect(select).toMatchObject({ words: 'none', menu: 'none', codeOnCard: 'none' });
  for (const key of ['field', 'editor', 'command', 'about']) expect(select[key], key).not.toBe('none');
});

test('taps are quick and leave no grey box behind', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const style = await page.evaluate(() => {
    const button = document.body.appendChild(document.createElement('button'));
    return {
      touch: getComputedStyle(button).touchAction,
      highlight: getComputedStyle(document.documentElement).getPropertyValue('-webkit-tap-highlight-color'),
    };
  });
  expect(style).toEqual({ touch: 'manipulation', highlight: 'rgba(0, 0, 0, 0)' });
});
