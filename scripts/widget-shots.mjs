#!/usr/bin/env node
/**
 * Screenshot one widget at every size it allows, for review and the PR gallery.
 *
 *   node scripts/widget-shots.mjs <type> [--state populated|empty|all] [--theme light|dark|both]
 *        [--sizes 1x1,2x2-default] [--out dir] [--url http://localhost:5173] [--root repo-dir]
 *
 * Needs a dev server running (`npx vite --port 5173`). Browser: playwright-core
 * with the system chromium (override with CHROMIUM_PATH).
 *
 * Seeds live in scripts/widget-seeds/<type>.json:
 *   { "empty":     { "settings": {...}, "storage": { "<localStorage key>": <value> } },
 *     "populated": { "settings": {...}, "storage": {...} } }
 * `settings` is the widget instance's settings; `storage` is extra localStorage
 * (strings are written as-is, everything else as JSON). A missing file or state
 * means "no seed": the widget renders its fresh-install face.
 *
 * Output: <out>/<type>/<state>-<size>-<theme>.png (size "2x2-default" = signature size), cropped to the card.
 *
 *   node scripts/widget-shots.mjs --landing
 *
 * shoots the pictures of the site instead: see landing-shots.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const args = process.argv.slice(2);
// The pictures on the site are their own run: every card, in every widget style.
if (args.includes('--landing')) {
  await (await import('./landing-shots.mjs')).run(args);
  process.exit(0);
}
const type = args.find((a) => !a.startsWith('--'));
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
if (!type) {
  console.error('usage: node scripts/widget-shots.mjs <type> [--state ..] [--theme ..] [--sizes ..] [--out dir]');
  process.exit(1);
}

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIRS = { bookmark: 'bookmark' };
const cfgRoot = opt('root', root);
const configText = fs.readFileSync(path.join(cfgRoot, 'app/widgets', DIRS[type] ?? type, 'config.js'), 'utf8');
// Sizes come from config.js: `size.default` + `size.allowed` (cells), with the
// default drawn at its signature grid size (`w`, `h`). Pre-resize configs have
// no `size`; then only the default (w x h) is shot, labelled "default".
const num = (re) => { const m = configText.match(re); return m ? Number(m[1]) : null; };
const sigW = num(/^\s*x:\s*\d+,\s*y:\s*\d+,\s*w:\s*(\d+)/m);
const sigH = num(/^\s*x:\s*\d+,\s*y:\s*\d+,\s*w:\s*\d+,\s*h:\s*(\d+)/m);
const defMatch = configText.match(/default:\s*\[(\d+),\s*(\d+)\]/);
const allowedMatch = configText.match(/allowed:\s*(\[\s*\[[^\]]*\](?:\s*,\s*\[[^\]]*\])*\s*\])/);
const def = defMatch ? [Number(defMatch[1]), Number(defMatch[2])] : null;
const allowed = allowedMatch ? JSON.parse(allowedMatch[1]) : [];
// every shot: { label, w, h } in grid units (lg: 4 cols x 5 rows per cell)
let shots = [];
if (!allowed.length) shots.push({ label: 'default', w: sigW, h: sigH });
for (const [c, r] of allowed) {
  const isDef = def && c === def[0] && r === def[1];
  shots.push({ label: `${c}x${r}${isDef ? '-default' : ''}`, w: isDef ? sigW : c * 4, h: isDef ? sigH : r * 5 });
}
const only = opt('sizes');
if (only) {
  const want = only.split(',');
  shots = shots.filter((x) => want.includes(x.label) || want.includes(x.label.replace('-default', '')) );
}
const sizes = shots;

const seedPath = path.join(root, 'scripts/widget-seeds', `${type}.json`);
const seeds = fs.existsSync(seedPath) ? JSON.parse(fs.readFileSync(seedPath, 'utf8')) : {};
const stateArg = opt('state', 'all');
const states = stateArg === 'all' ? ['populated', 'empty'] : [stateArg];
const themeArg = opt('theme', 'light');
const themes = themeArg === 'both' ? ['light', 'dark'] : [themeArg];
const url = opt('url', 'http://localhost:5198');
const outDir = path.resolve(opt('out', path.join(root, '.docs/screenshots/widget-sizes')), type);
fs.mkdirSync(outDir, { recursive: true });

// Lay the sizes out left to right on the 12-cell lg grid, wrapping rows, with
// one empty cell between neighbours so every crop is clean.
const layoutFor = (ids) => {
  let cx = 0, cy = 0, rowH = 0;
  return ids.map((id, i) => {
    const { w, h } = sizes[i];
    if (cx + w > 48) { cx = 0; cy += rowH + 5; rowH = 0; }
    const item = { i: id, x: cx, y: cy, w, h };
    cx += w + 4;
    rowH = Math.max(rowH, h);
    return item;
  });
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium',
  args: ['--no-sandbox'],
});
for (const theme of themes) {
  for (const state of states) {
    const seed = seeds[state] ?? {};
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1400 },
      colorScheme: theme,
      deviceScaleFactor: 2,
    });
    const ids = sizes.map((_, i) => `w${i}`);
    const instances = ids.map((id) => ({ id, type }));
    const widgetSettings = Object.fromEntries(ids.map((id) => [id, seed.settings ?? {}]));
    await page.addInitScript(([instances, widgetSettings, layout, theme, storage]) => {
      for (const [k, v] of Object.entries(storage)) {
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      }
      localStorage.setItem('showWidgets', 'true');
      localStorage.setItem('language', 'en');
      localStorage.setItem('widget_instances', JSON.stringify({ state: { instances, widgetSettings }, version: 0 }));
      localStorage.setItem('undistracted_settings', JSON.stringify({
        state: { quickTourSeenVersion: '5.3.0', whatsNewSeenVersion: '5.3.0', mode: theme },
        version: 0,
      }));
      localStorage.setItem('widget_grid_layouts', JSON.stringify({ lg: layout }));
    }, [instances, widgetSettings, layoutFor(ids), theme, seed.storage ?? {}]);
    page.on('pageerror', (e) => console.log('PAGEERR', e.message));
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('.react-grid-item', { timeout: 15000 });
    await page.waitForTimeout(2500);
    for (let i = 0; i < ids.length; i++) {
      const card = page.locator(`.react-grid-item[data-widget-type="${type}"]`).nth(i);
      const file = path.join(outDir, `${state}-${sizes[i].label}-${theme}.png`);
      await card.screenshot({ path: file });
      console.log(path.relative(root, file));
    }
    await page.close();
  }
}
await browser.close();
