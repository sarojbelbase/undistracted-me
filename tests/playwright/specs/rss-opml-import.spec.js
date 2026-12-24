/**
 * News Feed settings: E2E Playwright tests.
 *
 * Covers:
 *  - Sources: ready-made feeds by topic, their count and the layout
 *  - Settings saved before sources were one list
 *  - Your own: a pasted link finds its feed, a wrong one says why
 *  - OPML: a file adds its feeds, skips what is there and says what is wrong
 *  - Switching a feed off, removing it with an undo, persistence
 *  - Every page fits its dialog
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Mount only the RSS widget in isolation. */
async function mountRSS(page, extraStorage = {}) {
  await page.addInitScript(({ extra }) => {
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('app_mode', 'dark');
    localStorage.setItem('language', 'en');
    localStorage.setItem(
      'widget_instances',
      JSON.stringify({
        state: { instances: [{ id: 'rss', type: 'rss' }], widgetSettings: {} },
        version: 0,
      })
    );
    // Dismiss the Quick Tour onboarding overlay so it doesn't block clicks
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { quickTourSeenVersion: '5.0.0' } }));
    Object.entries(extra).forEach(([k, v]) =>
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    );
  }, { extra: extraStorage });

  await page.goto('/', { waitUntil: 'networkidle' });
  // Wait for the RSS widget to render (skeleton or content)
  await page.waitForSelector('.react-grid-item', { timeout: 10000 });
  await page.waitForTimeout(800);
}

/** Hover the RSS widget to reveal the 3-dot menu, then click Settings. */
async function openRSSSettings(page) {
  const widgetEl = page.locator('.react-grid-item').first();
  await widgetEl.hover();
  await page.waitForTimeout(300);

  // The 3-dot button appears on hover (opacity 0 → 1 via group-hover)
  const dotsBtn = widgetEl.locator('button[aria-label="Widget options"]');
  await dotsBtn.waitFor({ state: 'visible', timeout: 3000 });
  await dotsBtn.click();
  await page.waitForTimeout(200);

  // Click "Settings" in the dropdown menu
  const settingsOption = page.getByText('Settings', { exact: true });
  await settingsOption.click();
  await page.waitForTimeout(300);

  await expect(settings(page)).toBeVisible({ timeout: 5000 });
}

const settings = (page) => page.getByRole('dialog', { name: 'News Feed' });
const goToOwn = (page) => settings(page).getByRole('button', { name: 'Next: Your own' }).click();
const feeds = (page) => settings(page).getByRole('list', { name: 'Your feeds' }).getByRole('listitem');
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('widget_instances')).state.widgetSettings.rss);

/** Give the file picker behind "Import OPML" a file. */
const uploadOPML = (page, content) => page.locator('input[type="file"]').first()
  .setInputFiles({ name: 'feeds.opml', mimeType: 'text/xml', buffer: Buffer.from(content) });

// ─── Test fixtures ────────────────────────────────────────────────────────────

const SAMPLE_OPML = `<opml version="2.0">
  <head><title>Test Feeds</title></head>
  <body>
    <outline type="rss" xmlUrl="https://example.com/feed.xml" title="Example Blog"/>
    <outline type="rss" xmlUrl="https://news.site/rss" title="News Site"/>
    <outline text="Tech">
      <outline type="rss" xmlUrl="https://tech.blog/feed" title="Tech Blog"/>
    </outline>
  </body>
</opml>`;

const SAMPLE_OPML_DUPLICATE = `<opml version="2.0">
  <head><title>Dupes</title></head>
  <body>
    <outline type="rss" xmlUrl="https://example.com/feed.xml" title="Example Blog"/>
    <outline type="rss" xmlUrl="https://new-feed.com/rss" title="New Feed"/>
  </body>
</opml>`;

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe('News Feed settings', () => {
  const own = (customFeeds) => ({ widgetSettings_rss: { sourceMode: 'custom', customFeeds, viewMode: 'brief' } });

  test('sources and layout are on the first page', async ({ page }) => {
    await mountRSS(page);
    await openRSSSettings(page);
    const dialog = settings(page);
    await expect(dialog.getByText('3 sources on your card')).toBeVisible();
    await dialog.getByRole('checkbox', { name: 'Setopati' }).check();
    await dialog.getByRole('checkbox', { name: 'BBC World' }).uncheck();
    await dialog.getByRole('checkbox', { name: 'Wired' }).check();
    await expect(dialog.getByText('4 sources on your card')).toBeVisible();
    await dialog.getByRole('radio', { name: 'Digest' }).click();
    await expect.poll(async () => (await saved(page)).viewMode).toBe('brief');
    expect((await saved(page)).activeFeedIds).toEqual(['hn', 'guardian', 'setopati', 'wired']);
  });

  test('settings from before keep their feeds, and ready-made ones can join them', async ({ page }) => {
    await mountRSS(page, own([{ label: 'Example Blog', url: 'https://example.com/feed.xml', active: true }]));
    await openRSSSettings(page);
    const dialog = settings(page);
    await expect(dialog.getByText('1 source on your card')).toBeVisible();
    await expect(dialog.getByRole('checkbox', { name: 'BBC World' })).not.toBeChecked();
    await dialog.getByRole('checkbox', { name: 'BBC World' }).check();
    await expect(dialog.getByText('2 sources on your card')).toBeVisible();
    expect(await saved(page)).toMatchObject({ sourceMode: 'all', activeFeedIds: ['bbc'] });
  });

  test('a pasted link finds the feed of its site', async ({ page }) => {
    await page.route(/\/rss\/feed\?/, (route) => {
      const url = new URL(route.request().url()).searchParams.get('url');
      const items = url === 'https://blog.example.com/feed' ? [{ title: 'Hello', link: 'https://blog.example.com/1', source: 'Example Blog' }] : [];
      return route.fulfill({ json: { items } });
    });
    await mountRSS(page);
    await openRSSSettings(page);
    await goToOwn(page);
    const link = settings(page).getByLabel('Link of a site or feed');
    await link.fill('two words');
    await page.keyboard.press('Enter');
    await expect(settings(page).getByRole('alert')).toContainText('That is not a link');
    await link.fill('nothing.example.com');
    await page.keyboard.press('Enter');
    await expect(settings(page).getByRole('alert')).toContainText('No feed found there');
    await link.fill('blog.example.com');
    await settings(page).getByRole('button', { name: 'Add', exact: true }).click();
    await expect(feeds(page)).toHaveCount(1);
    await expect(feeds(page).first()).toContainText('Example Blog');
    await expect(link).toHaveValue('');
    expect((await saved(page)).customFeeds).toEqual([{ label: 'Example Blog', url: 'https://blog.example.com/feed', active: true }]);
  });

  test('a file adds its feeds and skips the ones that are there', async ({ page }) => {
    await mountRSS(page);
    await openRSSSettings(page);
    await goToOwn(page);
    await expect(settings(page).getByText('Download an example')).toBeVisible();
    await uploadOPML(page, SAMPLE_OPML);
    await expect(feeds(page)).toHaveText([/Example Blog/, /News Site/, /Tech Blog/]);
    await expect(page.getByText('3 feeds added')).toBeVisible();
    await uploadOPML(page, SAMPLE_OPML_DUPLICATE);
    await expect(feeds(page)).toHaveCount(4);
    await expect(feeds(page).last()).toContainText('New Feed');
  });

  test('a wrong file says what is wrong and leaves the list alone', async ({ page }) => {
    await mountRSS(page, own([{ label: 'Example Blog', url: 'https://example.com/feed.xml', active: true }]));
    await openRSSSettings(page);
    await goToOwn(page);
    await uploadOPML(page, 'This is not OPML content');
    await expect(settings(page).getByText('This is not an OPML file. Choose another one.')).toBeVisible();
    await expect(feeds(page)).toHaveCount(1);
  });

  test('a feed can be switched off, removed and brought back, and stays that way', async ({ page }) => {
    await mountRSS(page);
    await openRSSSettings(page);
    await goToOwn(page);
    await uploadOPML(page, SAMPLE_OPML);
    await settings(page).getByRole('switch', { name: 'Show News Site' }).click();
    await settings(page).getByRole('button', { name: 'Remove Tech Blog' }).click();
    await expect(feeds(page)).toHaveCount(2);
    await page.getByRole('button', { name: 'Undo' }).last().click();
    await expect(feeds(page)).toHaveCount(3);
    await settings(page).getByRole('button', { name: 'Done' }).click();
    await expect(settings(page)).toBeHidden();
    await openRSSSettings(page);
    await goToOwn(page);
    await expect(settings(page).getByRole('switch', { name: 'Show News Site' })).toHaveAttribute('aria-checked', 'false');
    await expect(settings(page).getByRole('switch', { name: 'Show Tech Blog' })).toHaveAttribute('aria-checked', 'true');
  });

  test('both pages fit the dialog on a small screen, whatever is on them', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await mountRSS(page);
    await openRSSSettings(page);
    const scrolls = () => settings(page).evaluate((el) => [...el.querySelectorAll('.step-dialog__body, .step-dialog__page')]
      .some((b) => b.scrollHeight > b.clientHeight + 1));
    expect(await scrolls()).toBe(false);
    await goToOwn(page);
    await uploadOPML(page, SAMPLE_OPML);
    await uploadOPML(page, SAMPLE_OPML_DUPLICATE);
    await settings(page).getByLabel('Link of a site or feed').fill('two words');
    await page.keyboard.press('Enter');
    await expect(settings(page).getByRole('alert')).toBeVisible();
    expect(await scrolls()).toBe(false);
  });
});
