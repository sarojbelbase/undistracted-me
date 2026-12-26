/**
 * The widget pictures of the site, shot from the built extension.
 *
 *   VITE_POSTHOG_KEY= bun run build
 *   node scripts/widget-shots.mjs --landing [--ext dist] [--only calendar,notes] [--out dir]
 *
 * What each card shows is in widget-seeds/landing.mjs. Writes one WebP per card
 * and style to landing/src/assets/screenshots/widgets/<card>-<style>.webp, three
 * image pixels to a CSS pixel, and the wide canvas.webp beside them.
 *
 * No network: the browser resolves no host and every saved list is seeded. Site
 * icons and the UI font (Google Sans) are fetched here and handed to the page.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CANVAS, CARDS, NOW, STYLES, TIMEZONE, TOP_SITES, TRACK } from './widget-seeds/landing.mjs';
import { box } from '../app/pen/pen.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const SCALE = 3;
const QUALITY = 0.9;
/** The corner of a card on the site, and how wide a card is there on a desktop. */
const SITE_CORNER = 33;
const SITE_CARD = 390;
/** The line of a paper card, as PenOutline draws it, at the corner asked for. */
const PEN = { width: 2.5, inset: 0.3 };
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

/** An abstract cover drawn here, so the player shows nobody's artwork. */
const COVER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">'
  + '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22304a"/><stop offset="1" stop-color="#c9805a"/></linearGradient></defs>'
  + '<rect width="600" height="600" fill="url(#s)"/><circle cx="420" cy="190" r="62" fill="#f5d9a8"/>'
  + '<path d="M0 420 150 250 265 370 370 290 600 470V600H0Z" fill="#1b2233"/><path d="M0 500 200 400 360 480 480 430 600 500V600H0Z" fill="#10141f"/></svg>',
)}`;

async function siteIcons() {
  const icons = new Map();
  for (const { title: host } of TOP_SITES) {
    const res = await fetch(`https://www.google.com/s2/favicons?domain=${host}&sz=128`).catch(() => null);
    if (res?.ok) icons.set(host, Buffer.from(await res.arrayBuffer()));
    else console.log(`no icon for ${host}: its letter is shown`);
  }
  return icons;
}

const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);
const fonts = new Map();

/** Without its font the pictures would be set in whatever the machine has. */
async function handFont(route, url) {
  if (!fonts.has(url.href)) {
    const res = await fetch(url, { headers: { 'user-agent': route.request().headers()['user-agent'] } });
    if (!res.ok) throw new Error(`no font from ${url.hostname}: ${res.status}`);
    fonts.set(url.href, { body: Buffer.from(await res.arrayBuffer()), contentType: res.headers.get('content-type') });
  }
  return route.fulfill({ ...fonts.get(url.href), headers: { 'access-control-allow-origin': '*' } });
}

async function launch(ext, icons, viewport, scale) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-shots-'));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium',
    headless: false,
    viewport,
    deviceScaleFactor: scale,
    colorScheme: 'light',
    locale: 'en-US',
    timezoneId: TIMEZONE,
    args: [
      '--headless=new', '--no-sandbox', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP * ~NOTFOUND',
      `--disable-extensions-except=${ext}`, `--load-extension=${ext}`,
      // A mouse that can hover, or every card draws its touch buttons.
      '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4',
    ],
  });
  await context.route(/^https?:\/\//, async (route) => {
    const url = new URL(route.request().url());
    if (FONT_HOSTS.has(url.hostname)) return handFont(route, url);
    const icon = url.pathname.endsWith('/favicon') && icons.get(url.searchParams.get('domain'));
    if (!icon) return route.abort();
    return route.fulfill({ body: icon, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } });
  });
  // Once for the whole browser, before its first page: the date is part of every picture.
  await context.clock.setFixedTime(NOW);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const app = `chrome-extension://${new URL(worker.url()).host}/entries/index.html`;
  const close = async () => { await context.close(); fs.rmSync(profile, { recursive: true, force: true }); };
  return { context, worker, app, close };
}

/** Opens the new tab with these widgets, this look and this saved data. */
async function open(browser, { style, instances, widgetSettings, layout, storage }) {
  await browser.worker.evaluate(async (data) => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set(data);
  }, storage);
  const page = await browser.context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await page.addInitScript((seed) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(seed.storage)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    localStorage.setItem('showWidgets', 'true');
    localStorage.setItem('language', 'en');
    localStorage.setItem('widget_instances', JSON.stringify({ state: { instances: seed.instances, widgetSettings: seed.widgetSettings }, version: 0 }));
    localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: seed.layout }));
    localStorage.setItem('undistracted_settings', JSON.stringify({
      state: {
        cardStyle: seed.style, modePrefs: { light: { cardStyle: seed.style }, dark: { cardStyle: seed.style } }, mode: 'light',
        quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0',
      },
      version: 6,
    }));
    chrome.topSites.get = (done) => (done ? done(seed.sites) : Promise.resolve(seed.sites));
    const send = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (message, ...rest) => {
      if (message?.type !== 'GET_CHROME_MEDIA') return send(message, ...rest);
      const done = rest.find((r) => typeof r === 'function');
      return done ? done(seed.media) : Promise.resolve(seed.media);
    };
  }, { style, instances, widgetSettings, layout, storage, sites: TOP_SITES, media: [{ ...TRACK, artwork: COVER }] });
  await page.goto(browser.app, { waitUntil: 'load' });
  await page.waitForSelector('.react-grid-item', { timeout: 15000 });
  await page.waitForFunction(() => document.fonts.check('500 16px "Google Sans"') && [...document.fonts].some((f) => f.family.includes('Google Sans') && f.status === 'loaded'), null, { timeout: 15000 });
  return page;
}

/**
 * The site clips every card with a large round corner, which would cut through
 * a card that has a smaller one. So the card is given that corner for its
 * picture: its fill, and the pen line of a paper card.
 */
async function roundForSite(page, item, width, height) {
  const radius = Math.max(24, Math.round((SITE_CORNER * width) / SITE_CARD));
  await page.addStyleTag({
    content: `${item},${item} *{--card-radius:${radius}px}${item} > *{border-radius:${radius}px!important}`,
  });
  const line = page.locator(`${item} .um-pen path`);
  if (await line.count()) await line.evaluate((path, d) => path.setAttribute('d', d), box(width, height, 7, { ...PEN, radius }));
}

/** A saved list is named after its widget, and on the canvas each has its own id. */
const rename = (storage, id) => Object.fromEntries(Object.entries(storage).map(([k, v]) => [k.replace(/_w0$/, `_${id}`), v]));

async function toWebp(page, png) {
  const base64 = await page.evaluate(async ([data, quality]) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
    let out = '';
    for (const b of bytes) out += String.fromCharCode(b);
    return btoa(out);
  }, [png.toString('base64'), QUALITY]);
  return Buffer.from(base64, 'base64');
}

export async function run(args) {
  const opt = (name, def) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : def;
  };
  const ext = path.resolve(opt('ext', path.join(root, 'dist')));
  if (!fs.existsSync(path.join(ext, 'manifest.json'))) throw new Error(`No built extension in ${ext}. Run: VITE_POSTHOG_KEY= bun run build`);
  const out = path.resolve(opt('out', path.join(root, 'landing/src/assets/screenshots/widgets')));
  const only = opt('only')?.split(',');
  fs.mkdirSync(out, { recursive: true });

  const icons = await siteIcons();
  const browser = await launch(ext, icons, { width: 1440, height: 900 }, SCALE);
  const converter = await browser.context.newPage();
  const save = async (name, png) => {
    const file = path.join(out, `${name}.webp`);
    fs.writeFileSync(file, await toWebp(converter, png));
    console.log(path.relative(root, file), `${Math.round(fs.statSync(file).size / 1024)}KB`);
  };

  for (const [name, card] of Object.entries(CARDS)) {
    if (only && !only.includes(name)) continue;
    const [width, height] = card.size;
    for (const [i, style] of STYLES.entries()) {
      const slide = card.slides[i];
      const page = await open(browser, {
        style,
        instances: [{ id: 'w0', type: card.type }],
        widgetSettings: { w0: slide.settings ?? {} },
        layout: [{ i: 'w0', x: 12, y: 8, w: card.grid[0], h: card.grid[1] }],
        storage: slide.storage ?? {},
      });
      const item = `.react-grid-item[data-widget-type="${card.type}"]`;
      await page.addStyleTag({ content: `${item}{width:${width}px!important;height:${height}px!important}` });
      await page.waitForTimeout(800);
      if (slide.click) await page.locator(item).getByRole('button', { name: slide.click }).click();
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
      // After the card has its size, or it would draw its own line again.
      await roundForSite(page, item, width, height);
      await page.waitForTimeout(300);
      await save(`${name}-${style}`, await page.locator(item).screenshot());
      await page.close();
    }
  }
  await browser.close();

  if (!only || only.includes('canvas')) {
    const [width, height] = CANVAS.size;
    const wide = await launch(ext, icons, { width, height }, CANVAS.scale);
    const ids = CANVAS.layout.map(([name]) => name);
    const slide = (name) => CARDS[name].slides[0];
    const storage = {};
    for (const name of ids) {
      for (const [k, v] of Object.entries(rename(slide(name).storage ?? {}, name))) {
        storage[k] = k === 'um_datahub' ? { ...storage[k], ...v } : v;
      }
    }
    const page = await open(wide, {
      style: STYLES[0],
      instances: ids.map((name) => ({ id: name, type: CARDS[name].type })),
      widgetSettings: Object.fromEntries(ids.map((name) => [name, slide(name).settings ?? {}])),
      layout: CANVAS.layout.map(([i, x, y, w, h]) => ({ i, x, y, w, h })),
      storage,
    });
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(3500);
    const encoder = await wide.context.newPage();
    fs.writeFileSync(path.join(out, 'canvas.webp'), await toWebp(encoder, await page.screenshot()));
    console.log(path.relative(root, path.join(out, 'canvas.webp')));
    await wide.close();
  }
}
