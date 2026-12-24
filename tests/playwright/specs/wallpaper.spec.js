/**
 * wallpaper.spec.js
 *
 * One chosen photo, on screen in both modes, whatever order things happen in.
 * Every photo is one plain color, so a test reads what is really painted and
 * does not care how the page draws it.
 */
import { createServer } from 'node:http';
import { deflateSync } from 'node:zlib';
import { test, expect } from '@playwright/test';

const HOST = 'https://media.undistracted.me/backgrounds';
const COLORS = {
  red: [224, 60, 50], green: [60, 190, 80], blue: [60, 90, 230], pink: [230, 70, 200], teal: [40, 200, 200],
};
const NAMES = Object.keys(COLORS);
/** The list is longer than what an old cache kept, and the last ones are the interesting ones. */
const PHOTOS = Array.from({ length: 26 }, (_, i) => ({
  id: String(i + 1), url: `${HOST}/${i + 1}.jpg`, regular: `${HOST}/${i + 1}.jpg`,
  small: `${HOST}/thumbs/${i + 1}.webp`, thumb: `${HOST}/thumbs/${i + 1}.webp`, color: '#18191b',
}));
const colorOf = (id) => NAMES[(Number(id) - 1) % NAMES.length];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};
const png = ([r, g, b], w = 64, h = 40) => {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, Buffer.from([r, g, b]))]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0)),
  ]);
};

/** Which photo is painted: read near the bottom edge, where no widget sits. */
async function painted(page) {
  const shot = await page.screenshot({ clip: { x: 300, y: page.viewportSize().height - 40, width: 8, height: 8 } });
  const [r, g, b] = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas').getContext('2d');
    c.drawImage(img, 0, 0);
    return [...c.getImageData(3, 3, 1, 1).data];
  }, shot.toString('base64'));
  if (Math.max(r, g, b) - Math.min(r, g, b) < 24) return 'none';
  const unit = (v) => { const m = Math.max(...v); return v.map((x) => x / m); };
  const seen = unit([r, g, b]);
  const far = (name) => unit(COLORS[name]).reduce((sum, v, i) => sum + (v - seen[i]) ** 2, 0);
  return NAMES.toSorted((a, z) => far(a) - far(z))[0];
}

const SETTINGS = {
  quickTourSeenVersion: '99.0.0', whatsNewSeenVersion: '99.0.0', mode: 'light', cardStyle: 'glass', accent: 'Cocoa',
};

/** A browser that holds `ls` before the page first runs. */
async function start(context, { settings = {}, ls = {} } = {}) {
  await context.route(`${HOST}/**`, async (route) => {
    const id = route.request().url().match(/(\d+)\.\w+$/)[1];
    await route.fulfill({
      status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png(COLORS[colorOf(id)]),
    });
  });
  await context.route('**/photos/curated*', (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(PHOTOS),
  }));
  const data = {
    widget_instances: { state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} }, version: 0 },
    undistracted_settings: { state: { ...SETTINGS, ...settings }, version: 5 }, ...ls,
  };
  await context.addInitScript((entries) => {
    if (localStorage.getItem('test_seeded')) return;
    localStorage.setItem('test_seeded', '1');
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }, data);
}
const open = async (page) => {
  await page.goto('/');
  await page.locator('.react-grid-item, .fm-root').first().waitFor();
};
const openSettings = async (page, tab) => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('tab', { name: tab }).click();
  return page.getByRole('dialog', { name: 'Settings', exact: true });
};
const closeSettings = async (page) => {
  await page.getByRole('button', { name: 'Close settings' }).click();
  await expect(page.getByRole('dialog', { name: 'Settings', exact: true })).toHaveCount(0);
};
const focusMode = async (page) => {
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Alt+Shift+F');
  await page.locator('.fm-root').waitFor();
};
const cached = PHOTOS.slice(0, 20).map((p) => ({ ...p, cachedAt: 1 }));

test.describe('The photo you chose is the one you see', () => {
  test('a photo picked for the widgets is there in Focus Mode, live and after a reload', async ({ context, page }) => {
    await start(context, { settings: { canvasBg: { type: 'photo', url: PHOTOS[2].url, photoId: '3', color: null }, focusBgSync: false } });
    await open(page);
    await expect.poll(() => painted(page)).toBe('blue');
    await focusMode(page);
    await expect.poll(() => painted(page)).toBe('blue');
    await page.reload();
    await focusMode(page);
    await expect.poll(() => painted(page)).toBe('blue');
  });

  test('a choice from before that is not in the saved list is not replaced by the first photo', async ({ context, page }) => {
    await start(context, { ls: { fm_bg_source: 'curated', fm_selected_photo_id: '24', fm_current_photo_id: '24', fm_photos_cache: cached } });
    await open(page);
    await focusMode(page);
    await expect.poll(() => painted(page)).toBe(colorOf(24));
  });

  test('a photo that was picked is not swapped for another one in the list', async ({ context, page }) => {
    await start(context, { ls: { fm_bg_source: 'curated', fm_selected_photo_id: '7', fm_current_photo_id: '9', fm_photos_cache: cached } });
    await open(page);
    await focusMode(page);
    await expect.poll(() => painted(page)).toBe(colorOf(7));
  });

  test('another tab that is already open follows', async ({ context, page }) => {
    await start(context, { settings: { canvasBg: { type: 'photo', url: PHOTOS[0].url, photoId: '1', color: null } } });
    await open(page);
    const other = await context.newPage();
    await open(other);
    await focusMode(other);
    await page.bringToFront();
    await page.evaluate((url) => {
      const s = JSON.parse(localStorage.getItem('undistracted_settings'));
      s.state.canvasBg = { type: 'photo', url, photoId: '23', color: null };
      localStorage.setItem('undistracted_settings', JSON.stringify(s));
    }, PHOTOS[22].url);
    await other.bringToFront();
    await expect.poll(() => painted(other)).toBe(colorOf(23));
  });
});

/**
 * A photo host that sends half of a photo and the rest when it is told to, so a
 * test can look at every state for as long as it wants. Nothing may be cached by
 * the browser: what opens without it was saved by the page.
 */
async function photoHost() {
  const waiting = [];
  const host = { broken: false, slow: false, release: () => waiting.splice(0).forEach((send) => send()) };
  const server = createServer((req, res) => {
    const head = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
    const id = req.url.match(/(\d+)\.png/)?.[1];
    if (!id || (host.broken && !req.url.includes('thumb'))) {
      res.writeHead(404, head).end();
      return;
    }
    const body = png(COLORS[colorOf(id)]);
    res.writeHead(200, { ...head, 'content-type': 'image/png', 'content-length': body.length });
    if (!host.slow || req.url.includes('thumb')) {
      res.end(body);
      return;
    }
    const half = Math.ceil(body.length / 2);
    res.write(body.subarray(0, half));
    waiting.push(() => res.end(body.subarray(half)));
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const at = `http://127.0.0.1:${server.address().port}`;
  host.photos = PHOTOS.map(({ id }) => ({ id, url: `${at}/${id}.png`, regular: `${at}/${id}.png`, thumb: `${at}/thumb/${id}.png` }));
  host.close = () => { server.closeAllConnections(); server.close(); };
  return host;
}

/** From here on, notes every frame in which nothing opaque is behind the page. */
const watchForGaps = (page) => page.evaluate(() => {
  globalThis.gaps = [];
  const look = () => {
    const layers = [...document.querySelectorAll('.um-wallpaper__layer')];
    const solid = layers.some((el) => getComputedStyle(el).opacity === '1' && (el.tagName !== 'IMG' || (el.complete && el.naturalWidth)));
    if (!solid || layers.length > 2) globalThis.gaps.push(layers.map((el) => `${el.tagName} ${getComputedStyle(el).opacity}`).join(', ') || 'no layer');
    requestAnimationFrame(look);
  };
  look();
});
const gaps = (page) => page.evaluate(() => globalThis.gaps);
const tile = (dialog, n) => dialog.getByRole('button', { name: `Photo ${n}`, exact: true });
/** The number of the photo behind an open dialog, once it is the only layer. */
const settled = (page) => page.evaluate(() => {
  const layers = [...document.querySelectorAll('.um-wallpaper__layer')];
  return layers.length === 1 ? Number(layers[0].dataset.url?.match(/(\d+)\.png$/)?.[1] ?? 0) : null;
});

test.describe('While a photo is on its way', () => {
  let host;
  test.beforeEach(async ({ context, page }) => {
    host = await photoHost();
    await start(context, { settings: { canvasBg: { type: 'solid', orbId: null, url: null } } });
    await context.route('**/photos/curated*', (route) => route.fulfill({
      status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(host.photos),
    }));
    await open(page);
    await watchForGaps(page);
  });
  test.afterEach(() => host.close());

  for (const from of ['Plain', 'Motion']) {
    test(`${from} stays until the photo is there, and the tile and the page say how far it is`, async ({ page }) => {
      host.slow = true;
      const dialog = await openSettings(page, 'Appearance');
      await dialog.getByRole('radio', { name: from }).click();
      await dialog.getByRole('radio', { name: 'Photos' }).click();
      await tile(dialog, 5).click();
      await expect(tile(dialog, 5).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
      await closeSettings(page);
      const status = page.locator('.um-wallpaper-status');
      await expect(status).toContainText('Downloading photo50%');
      await expect(page.locator('.um-wallpaper img')).toHaveCount(0);

      host.release();
      await expect.poll(() => painted(page)).toBe(colorOf(5));
      await expect(status).toHaveCount(0);
      await expect(page.locator('.um-wallpaper__layer')).toHaveCount(1);
      expect(await gaps(page)).toEqual([]);
    });
  }

  test('of several quick picks the last one stays', async ({ page }) => {
    const dialog = await openSettings(page, 'Appearance');
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    for (const n of [1, 2, 3, 4]) await tile(dialog, n).click();
    await expect.poll(() => settled(page)).toBe(4);
    await expect(tile(dialog, 4)).toHaveAttribute('aria-pressed', 'true');
    expect(await gaps(page)).toEqual([]);
  });

  test('a photo that does not load leaves the old background, and Try again gets it', async ({ page }) => {
    const dialog = await openSettings(page, 'Appearance');
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    await tile(dialog, 2).click();
    await expect.poll(() => settled(page)).toBe(2);
    host.broken = true;
    await tile(dialog, 3).click();
    await expect(dialog.getByRole('alert')).toContainText('Could not load this photo');
    expect(await settled(page)).toBe(2);
    host.broken = false;
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => settled(page)).toBe(3);
    await expect(dialog.getByRole('alert')).toHaveCount(0);
  });

  test('without internet a saved photo still opens and a new one comes by itself later', async ({ context, page }) => {
    const dialog = await openSettings(page, 'Appearance');
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    await tile(dialog, 2).click();
    await expect.poll(() => settled(page)).toBe(2);
    await tile(dialog, 3).click();
    await expect.poll(() => settled(page)).toBe(3);

    await context.setOffline(true);
    await tile(dialog, 2).click();
    await expect.poll(() => settled(page)).toBe(2);
    await tile(dialog, 6).click();
    await expect(dialog.getByText('No internet. This photo loads once you are online')).toBeVisible();
    expect(await settled(page)).toBe(2);
    await context.setOffline(false);
    await expect.poll(() => settled(page)).toBe(6);
  });

  test('a new tab opens on the saved photo, not on an empty page', async ({ page }) => {
    const dialog = await openSettings(page, 'Appearance');
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    await tile(dialog, 3).click();
    await expect.poll(() => settled(page)).toBe(3);
    host.broken = true;
    await page.reload();
    await expect.poll(() => painted(page)).toBe(colorOf(3));
  });

  test('a photo that never arrives leaves the widgets plain and Focus Mode on the bundled one', async ({ page }) => {
    const dialog = await openSettings(page, 'Appearance');
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    host.broken = true;
    await tile(dialog, 3).click();
    await expect(dialog.getByRole('alert')).toContainText('Could not load this photo');
    await page.reload();
    await expect(page.locator('.um-wallpaper-status')).toContainText('Could not load this photo');
    const layers = page.locator('.um-wallpaper');
    expect(await layers.innerHTML()).not.toContain('thumb');
    expect(await layers.innerHTML()).not.toContain('bg.webp');
    await focusMode(page);
    await expect(page.locator('.um-wallpaper__layer')).toHaveAttribute('style', /bg.*\.webp/);
    expect(await layers.innerHTML()).not.toContain('thumb');
    host.broken = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => painted(page)).toBe(colorOf(3));
  });

  test('Focus Mode can have its own, and joins again with one switch', async ({ page }) => {
    let dialog = await openSettings(page, 'Appearance');
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    await tile(dialog, 2).click();
    await dialog.getByRole('tab', { name: 'Focus Mode' }).click();
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    await expect(tile(dialog, 2)).toHaveAttribute('aria-pressed', 'true'); // starts from what it showed
    await tile(dialog, 4).click();
    await expect(tile(dialog, 4).getByRole('progressbar')).toHaveCount(0);
    await closeSettings(page);
    expect(await painted(page)).toBe(colorOf(2));
    await focusMode(page);
    await expect.poll(() => painted(page)).toBe(colorOf(4));
    await page.keyboard.press('Escape');
    await expect.poll(() => painted(page)).toBe(colorOf(2));

    dialog = await openSettings(page, 'Appearance');
    const same = dialog.getByRole('switch', { name: 'Same in Focus Mode' });
    await expect(same).not.toBeChecked();
    await expect(dialog.getByText('Focus Mode has its own background')).toBeVisible();
    await same.click();
    await closeSettings(page);
    await focusMode(page);
    await expect.poll(() => painted(page)).toBe(colorOf(2));
  });

  test('a photo picked while Focus Mode is open changes there at once', async ({ page }) => {
    await focusMode(page);
    await page.mouse.move(700, 90);
    const dialog = await openSettings(page, 'Focus Mode');
    await dialog.getByRole('radio', { name: 'Photos' }).click();
    await tile(dialog, 6).click();
    await expect.poll(() => settled(page)).toBe(6);
    expect(await gaps(page)).toEqual([]);
  });
});
