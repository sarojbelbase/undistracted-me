/**
 * Stock: the add dialog, the settings and the Holdings page, with the market
 * APIs faked so the numbers can be checked.
 */

import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 720 } });

const COMPANIES = [
  { stockSymbol: 'NABIL', companyName: 'Nabil Bank Limited' },
  { stockSymbol: 'NTC', companyName: 'Nepal Telecom' },
  { stockSymbol: 'NICA', companyName: 'NIC Asia Bank' },
];
const QUOTES = [{ symbol: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ' }];

/** Yesterday's and today's price by symbol. Anything else has no price. */
const PRICES = { NEPSE: [2000, 2010], NABIL: [500, 550], AAPL: [240, 250] };

async function mount(page, settings, { offline = false } = {}) {
  await page.route((url) => /companies|intl-search|intl-chart|stocks\/chart|ml-api|np-api/i.test(url.href), (route) => {
    const url = new URL(route.request().url());
    const json = (body) => route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } });
    if (offline) return route.abort('internetdisconnected');
    if (/companies/i.test(url.pathname)) return json({ result: COMPANIES });
    if (/intl-search/.test(url.pathname)) {
      const q = url.searchParams.get('q').toLowerCase();
      return json({ quotes: QUOTES.filter((s) => `${s.symbol} ${s.name}`.toLowerCase().includes(q)) });
    }
    const pair = PRICES[url.searchParams.get('symbol')];
    if (/intl-chart/.test(url.pathname)) {
      return json(pair ? { prices: pair, prevClose: pair[0], ltp: pair[1] } : { prices: [] });
    }
    return json(pair ? { s: 'ok', c: pair, o: pair, h: pair, l: pair, v: [1, 1] } : { s: 'no_data' });
  });
  await page.addInitScript(({ settings, offline }) => {
    if (offline) Object.defineProperty(navigator, 'onLine', { get: () => false });
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    const put = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    put('showWidgets', 'true');
    put('app_mode', 'dark');
    put('undistracted_settings', { state: { quickTourSeenVersion: '99.0.0', whatsNewSeenVersion: '99.0.0' }, version: 0 });
    put('widget_instances', {
      state: { instances: [{ id: 'stock', type: 'stock' }], widgetSettings: { stock: settings } }, version: 0,
    });
  }, { settings, offline });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
}

const card = (page) => page.locator('.react-grid-item').first();
const saved = (page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('widget_instances')).state.widgetSettings.stock);

async function openHoldings(page) {
  await card(page).hover();
  await page.getByRole('button', { name: 'Open holdings' }).click();
  const view = page.getByRole('dialog', { name: 'Stock holdings' });
  await expect(view).toBeVisible();
  return view;
}

const OWNED = {
  symbols: ['NEPSE', 'NABIL'],
  holdings: {
    NABIL: { lots: [{ date: '2026-01-10', units: 10, price: 400 }, { date: '2026-02-10', units: 10, price: 500 }] },
    'INTL:AAPL': { lots: [{ date: '2026-03-01', units: 2, price: 200 }] },
  },
};

test.describe('Adding a stock', () => {
  test('the plus opens the dialog, not the expanded view, and the keyboard is enough', async ({ page }) => {
    await mount(page, { symbols: ['NEPSE'], holdings: {} });
    await card(page).hover();
    await card(page).getByRole('button', { name: 'Add stock' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add stock' });
    await expect(dialog.getByRole('combobox', { name: 'Find a stock' })).toBeFocused();
    await expect(page.getByRole('dialog', { name: 'Stock holdings' })).toHaveCount(0);

    await page.keyboard.type('apple');
    await expect(dialog.getByRole('option', { name: /AAPL/ })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('option', { name: /AAPL/ })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(card(page)).toContainText('AAPL');
    await expect(card(page)).toContainText('250.00');
    expect((await saved(page)).symbols).toEqual(['NEPSE', 'INTL:AAPL']);
  });

  test('an empty card opens the same dialog', async ({ page }) => {
    await mount(page, { symbols: [], holdings: {} });
    await card(page).getByRole('button', { name: 'Add stock' }).click();
    await expect(page.getByRole('dialog', { name: 'Add stock' })).toBeVisible();
  });

  test('what you own goes in with it', async ({ page }) => {
    await mount(page, { symbols: ['NEPSE'], holdings: {} });
    await card(page).hover();
    await card(page).getByRole('button', { name: 'Add stock' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add stock' });
    await dialog.getByRole('combobox').fill('nabil');
    await dialog.getByRole('option', { name: /Nabil Bank/ }).click();
    await dialog.getByRole('button', { name: 'I own it', exact: true }).click();
    await dialog.getByLabel('Units').fill('10');
    await dialog.getByLabel('Price per unit').fill('480');
    await expect(dialog.getByText('Rs 4,800')).toBeVisible();
    await dialog.getByRole('group').getByRole('button').first().focus();
    await page.keyboard.type('01102026'); // month, day, year
    await dialog.getByRole('button', { name: 'Add stock' }).click();
    await expect(dialog).toHaveCount(0);
    const now = await saved(page);
    expect(now.symbols).toEqual(['NEPSE', 'NABIL']);
    expect(now.holdings.NABIL.lots).toEqual([{ date: '2026-01-10', units: 10, price: 480 }]);
  });

  test('without internet it says so', async ({ page }) => {
    await mount(page, { symbols: [], holdings: {} }, { offline: true });
    await card(page).getByRole('button', { name: 'Add stock' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add stock' });
    await dialog.getByRole('combobox').fill('nabil');
    await expect(dialog.getByText('No internet')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Try again' })).toBeVisible();
  });
});

test.describe('Holdings', () => {
  test('sums each currency on its own, also for a stock that is not on the card', async ({ page }) => {
    await mount(page, OWNED);
    const view = await openHoldings(page);
    // 20 units at 550, paid 9,000. 2 units at 250, paid 400.
    await expect(view.getByRole('heading', { name: 'Total in NPR' }).locator('..')).toContainText('Rs 11,000.00');
    await expect(view.getByRole('heading', { name: 'Total in NPR' }).locator('..')).toContainText('+Rs 2,000.00');
    await expect(view.getByRole('heading', { name: 'Total in NPR' }).locator('..')).toContainText('+22.22%');
    await expect(view.getByRole('heading', { name: 'Total in USD' }).locator('..')).toContainText('$500.00');
    const nabil = view.getByRole('row', { name: /NABIL/ });
    await expect(nabil).toContainText('Nabil Bank Limited');
    await expect(nabil).toContainText('450.00');
    await expect(view.getByRole('row', { name: /AAPL/ })).toContainText('+$100.00');
    await expect(view.getByRole('rowheader', { name: 'Watching' })).toBeVisible();
    await expect(view.getByRole('row', { name: /NEPSE/ })).toContainText('2,010.00');
  });

  test('a stock without a price is named and never counted as zero', async ({ page }) => {
    await mount(page, {
      symbols: ['NEPSE'],
      holdings: { ...OWNED.holdings, NICA: { lots: [{ date: '2026-01-10', units: 5, price: 300 }] } },
    });
    const view = await openHoldings(page);
    await expect(view.getByRole('row', { name: /NICA/ })).toContainText('No price yet');
    await expect(view.getByText('Without NICA: no price yet')).toBeVisible();
    await expect(view.getByRole('heading', { name: 'Total in NPR' }).locator('..')).toContainText('Rs 11,000.00');
  });

  test('a stock opens its buys, which can be added, changed and removed with undo', async ({ page }) => {
    await mount(page, OWNED);
    const view = await openHoldings(page);
    const toggle = view.getByRole('button', { name: 'Buys of NABIL' });
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(view.locator('.stk-buy__date')).toHaveText(['10 Feb 2026', '10 Jan 2026']);

    await view.locator('.stk-buy--add').getByRole('button', { name: 'Add a buy' }).click();
    const add = page.getByRole('dialog', { name: 'Add a buy' });
    await add.getByLabel('Units').fill('5');
    await add.getByLabel('Price per unit').fill('510');
    await add.getByRole('button', { name: 'Add buy' }).click();
    await expect(view.locator('.stk-buy__date')).toHaveCount(3);

    const january = view.locator('.stk-buy').filter({ hasText: '10 Jan 2026' });
    await january.hover();
    await january.getByRole('button', { name: 'Edit buy' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit buy' });
    await expect(edit.getByLabel('Units')).toHaveValue('10');
    await edit.getByLabel('Units').fill('25');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(january).toContainText('25');
    expect((await saved(page)).holdings.NABIL.lots[0]).toEqual({ date: '2026-01-10', units: 25, price: 400 });

    await january.hover();
    await january.getByRole('button', { name: 'Remove buy' }).click();
    await expect(view.locator('.stk-buy__date')).toHaveCount(2);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(view.locator('.stk-buy__date')).toHaveCount(3);
  });

  test('today counts a buy of today from its own price', async ({ page }) => {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    await mount(page, { symbols: [], holdings: { NABIL: { lots: [{ date: iso, units: 10, price: 545 }] } } });
    const view = await openHoldings(page); // an empty card leads there too
    await expect(view.getByRole('heading', { name: 'Total value' }).locator('..')).toContainText('+Rs 50.00');
  });

  test('saved prices stay without internet, with their age', async ({ page }) => {
    await mount(page, OWNED);
    await expect(card(page)).toContainText('550.00');
    const at = Date.now() - 2 * 60 * 60 * 1000;
    const hub = await page.evaluate((at) => new Promise((done) => setTimeout(() => {
      const hub = JSON.parse(localStorage.getItem('um_datahub'));
      hub.stocks.updatedAt = at;
      localStorage.setItem('um_datahub', JSON.stringify(hub));
      done(hub);
    }, 300)), at);
    expect(hub.stocks.data).toHaveLength(2);
    await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(card(page)).toContainText('550.00');
    await expect(card(page).getByRole('img', { name: /No internet\. Last updated 2h ago/ })).toBeVisible();
    const view = await openHoldings(page);
    await expect(view.getByRole('row', { name: /NABIL/ })).toContainText('Rs 11,000.00');
    await expect(view.getByRole('row', { name: /AAPL/ })).toContainText('No price yet');
  });

  test('what you own is there without internet or saved prices', async ({ page }) => {
    await mount(page, OWNED, { offline: true });
    const view = await openHoldings(page);
    await expect(view.getByRole('heading', { name: 'You paid in NPR' }).locator('..')).toContainText('Rs 9,000.00');
    await expect(view.getByRole('row', { name: /NABIL/ })).toContainText('No price yet');
    await expect(view.getByText('No internet', { exact: true })).toBeVisible();
  });

  test('says what the page is for when nothing is owned', async ({ page }) => {
    await mount(page, { symbols: ['NEPSE', 'NABIL'], holdings: {} });
    const view = await openHoldings(page);
    await expect(view.getByText('Own any of these? Add what you bought to see your value and gain.')).toBeVisible();
    await view.getByRole('row', { name: /NABIL/ }).getByRole('button', { name: 'I own it' }).click();
    await expect(page.getByRole('dialog', { name: 'Add a buy' })).toBeVisible();
  });
});

test.describe('Stock settings', () => {
  test('one short list and the same add dialog, nothing scrolls', async ({ page }) => {
    await mount(page, OWNED);
    await card(page).hover();
    await page.locator('[aria-label="Widget options"]').click();
    await page.getByRole('menuitem', { name: 'Settings' }).click();
    const settings = page.getByRole('dialog', { name: /Stock/ }).last();
    await settings.getByRole('button', { name: 'Remove NABIL' }).click();
    await expect.poll(async () => (await saved(page)).symbols).toEqual(['NEPSE']);
    expect((await saved(page)).holdings.NABIL.lots).toHaveLength(2); // still owned
    expect(await settings.locator('.step-dialog__body').evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
    await settings.getByRole('button', { name: 'Add stock' }).click();
    await expect(page.getByRole('dialog', { name: 'Add stock' })).toBeVisible();
  });
});
