/**
 * Profiles and sync in the real built extension, on two "devices" that share a
 * fake Google (fakeGoogle.js).
 *
 * Needs `VITE_GOOGLE_CLIENT_ID=test bun run build` first. Runs under
 * extension.config.js.
 */
import { test, expect, chromium } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createFakeGoogle } from '../fakeGoogle';

const DIST = resolve(process.cwd(), 'dist');
const WORK = 'sam@acme.test';
const HOME = 'sam@gmail.com';

test.describe.configure({ mode: 'serial' });

let google;
const open = [];

async function device() {
  const dir = mkdtempSync(join(tmpdir(), 'um-device-'));
  const context = await chromium.launchPersistentContext(dir, {
    headless: true,
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    viewport: { width: 1280, height: 800 },
    args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  await google.attach(context);
  open.push({ context, dir });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const url = `chrome-extension://${worker.url().split('/')[2]}/entries/index.html`;
  const page = await context.newPage();
  await page.goto(url);
  // Past the first-run tour.
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('undistracted_settings') ?? '{"state":{},"version":5}');
    raw.state.quickTourSeenVersion = '99.0.0';
    raw.state.whatsNewSeenVersion = '99.0.0';
    localStorage.setItem('undistracted_settings', JSON.stringify(raw));
  });
  await page.reload();
  return { context, page, url };
}

const settingsOf = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('undistracted_settings')).state);
const profileRow = (page, name) => page.locator('.settings-profile-row', { hasText: name });
const wake = (page) => page.evaluate(() => globalThis.dispatchEvent(new Event('online')));

async function addProfile({ context, page, url }, email, name) {
  google.next.set(context, email);
  await page.goto(`${url}?open=profiles`);
  await page.getByRole('button', { name: 'Add profile' }).click();
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  const field = page.getByRole('textbox', { name: 'Name' });
  await expect(field).toBeVisible();
  if (name) await field.fill(name);
  const suggested = await field.inputValue();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Add and switch' }).click()]);
  await expect(page.locator('.um-dock__name')).toHaveText(suggested);
  await expect(page.locator('.um-veil')).toHaveCount(0, { timeout: 10_000 });
  return suggested;
}

test.beforeAll(() => { google = createFakeGoogle(); });
test.afterAll(async () => {
  for (const { context, dir } of open) {
    await context.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

let one;
let two;

test('starts with one profile that is not called Default', async () => {
  one = await device();
  await expect(one.page.locator('.um-dock')).toBeVisible();
  await expect(one.page.locator('.um-dock__name')).toHaveCount(0);
  await one.page.goto(`${one.url}?open=profiles`);
  await expect(profileRow(one.page, 'Lotus')).toContainText('In use');
});

test('a second Google account gets its own setup', async () => {
  const { page } = one;
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('undistracted_settings'));
    raw.state.accent = 'Emerald';
    localStorage.setItem('undistracted_settings', JSON.stringify(raw));
  });
  await page.reload();
  await addProfile(one, WORK, 'Acme');
  expect((await settingsOf(page)).accent).not.toBe('Emerald');

  // The account is not where a web page script could read it.
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(WORK);
});

test('switching brings each one back as it was', async () => {
  const { page } = one;
  const name = page.locator('.um-dock__name');
  await page.locator('.um-dock__profile').click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('radio', { name: /Lotus/ }).click()]);
  await expect(name).toHaveText('Lotus');
  expect((await settingsOf(page)).accent).toBe('Emerald');

  const other = await one.context.newPage();
  await other.goto(one.url);
  await page.locator('.um-dock__profile').click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('radio', { name: /Acme/ }).click()]);
  await expect(name).toHaveText('Acme');
  await expect(other.locator('.um-dock__name')).toHaveText('Acme'); // every open tab follows
  await other.close();
});

test('the same account can not be added twice', async () => {
  const { page, url, context } = one;
  google.next.set(context, WORK.toUpperCase());
  await page.goto(`${url}?open=profiles`);
  await page.getByRole('button', { name: 'Add profile' }).click();
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByText('You have that one')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
});

test('another device gets the name and the setup, then both stay the same', async () => {
  const add = (page, name) => page.evaluate((id) => {
    const list = JSON.parse(localStorage.getItem('countdown_events') ?? '[]');
    list.push({ id, title: id, targetDate: '2030-01-01' });
    localStorage.setItem('countdown_events', JSON.stringify(list));
  }, name);
  const ids = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('countdown_events') ?? '[]').map((e) => e.id));

  await add(one.page, 'from-one');
  await expect.poll(() => [...google.drive(WORK).values()].some((f) => f.text.includes('from-one')), { timeout: 15_000 }).toBe(true);

  two = await device();
  expect(await addProfile(two, WORK)).toBe('Acme');
  await expect.poll(() => ids(two.page), { timeout: 15_000 }).toContain('from-one');

  // Both change something at the same time.
  await Promise.all([add(one.page, 'one-more'), add(two.page, 'two-more')]);
  await expect.poll(async () => {
    await Promise.all([wake(one.page), wake(two.page)]);
    return [(await ids(one.page)).sort().join(), (await ids(two.page)).sort().join()];
  }, { timeout: 40_000, intervals: [3_000] }).toEqual(Array(2).fill('from-one,one-more,two-more'));

  // Nothing of the first profile is in the work account.
  expect([...google.drive(WORK).values()].some((f) => f.text.includes('Emerald'))).toBe(false);
});

test('signed out by Google: says so, keeps everything, picks up again', async () => {
  const { page, url } = two;
  google.revoked.add(WORK);
  await page.evaluate(() => chrome.storage.local.get('google_tokens').then(({ google_tokens: t }) =>
    chrome.storage.local.set({ google_tokens: { ...t, expires_at: 0 } })));
  await page.goto(`${url}?open=profiles`);
  await expect(page.getByText('Google signed you out').first()).toBeVisible({ timeout: 15_000 });
  google.revoked.clear();
  await page.locator('.settings-profile-row--active').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('.settings-profile-row--active').getByText(/^Synced/)).toBeVisible({ timeout: 15_000 });
});

test('signing in with another account does not mix the two', async () => {
  const { page, url, context } = two;
  await page.goto(`${url}?open=accounts`);
  await page.evaluate(() => chrome.storage.local.remove('google_tokens'));
  await page.goto(`${url}?open=profiles`);
  google.next.set(context, HOME);
  await page.locator('.settings-profile-row--active').getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('That is another account')).toBeVisible();
  expect(google.drive(HOME).size).toBe(0);
  await page.getByRole('button', { name: 'Make a new profile' }).click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Add and switch' }).click()]);
  await expect(page.locator('.um-dock__name')).toHaveText('Personal');
});

test('removing a profile leaves its Google Drive alone', async () => {
  const { page, url } = two;
  await expect(page.locator('.um-veil')).toHaveCount(0, { timeout: 10_000 });
  await expect.poll(() => google.drive(HOME).size, { timeout: 15_000 }).toBeGreaterThan(0);
  const before = google.drive(HOME).size;
  await page.goto(`${url}?open=profiles`);
  const row = profileRow(page, 'Personal');
  await row.hover();
  await row.getByRole('button', { name: /more/i }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Remove', exact: true }).click()]);
  await expect(page.locator('.um-dock__name')).toHaveText('Lotus');
  const kept = await page.evaluate(() => chrome.storage.local.get(null).then((all) => JSON.stringify(all)));
  expect(kept).not.toContain(HOME);
  expect(google.drive(HOME).size).toBe(before);
});
