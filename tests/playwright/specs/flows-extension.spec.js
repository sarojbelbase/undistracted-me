/**
 * Flows in the real built extension: record steps on a small local site the way
 * a person would, then play them back and check what the site's server got.
 *
 * Needs `VITE_GOOGLE_CLIENT_ID=test bun run build` first. Runs under
 * extension.config.js. Nothing leaves the machine: every name but 127.0.0.1 is
 * unresolvable and the site is served from this file.
 */
import { test, expect, chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const DIST = resolve(process.cwd(), 'dist');
const PASSWORD = 'Corr3ct-h0rse-battery';
const NAME = 'Sam Verma-Testperson';

// ─── The site ────────────────────────────────────────────────────────────────

const site = {
  origin: '',
  server: null,
  got: [], // every form the server received
  delay: 150, // a quick real site
  lateCity: 0, // ms before the second page shows its field
  lateFinish: 0, // ms before the second page shows its Finish button
  signedOut: false, // /memo shows a sign-in form in place of the note
  slowPost: 0, // ms the sign-in takes to answer
  tokens: 0,
  reset() {
    this.got = [];
    this.delay = 150;
    this.lateCity = 0;
    this.lateFinish = 0;
    this.slowPost = 0;
    this.signedOut = false;
  },
};

const html = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font:16px system-ui;margin:24px}label{display:block;margin:12px 0}</style></head><body><h1>${title}</h1>${body}</body></html>`;

const PAGES = {
  '/signup': () => html('Sign up', `<form method="post" action="/signup">
    <label>Full name <input name="fullname" placeholder="Full name"></label>
    <label>Password <input type="password" name="password" placeholder="Password"></label>
    <label>Plan <select name="plan" aria-label="Plan"><option value="free">Free</option><option value="pro">Pro</option><option value="team">Team</option></select></label>
    <label><input type="checkbox" name="agree" value="yes"> I agree</label>
    <button type="submit">Next</button></form>`),
  '/details': () => {
    const field = '<label>City <input name="city" placeholder="City"></label>';
    const later = site.lateCity
      ? `<div id="slot">Loading</div><script>setTimeout(() => { document.getElementById('slot').innerHTML = '${field}'; }, ${site.lateCity});</script>`
      : field;
    const finish = site.lateFinish
      ? `<span id="end"></span><script>setTimeout(() => { document.getElementById('end').innerHTML = '<button type="submit">Finish</button>'; }, ${site.lateFinish});</script>`
      : '<button type="submit">Finish</button>';
    return html('Details', `<form method="post" action="/details">${later}${finish}</form>`);
  },
  '/done': () => html('All done', '<p>Thank you.</p>'),
  '/login': () => html('Log in', `<form method="post" action="/login">
    <label>User <input name="user" placeholder="User"></label>
    <label>Password <input type="password" name="password" placeholder="Password"></label>
    <button type="submit">Sign in</button></form>`),
  '/home': () => html('Welcome', '<p>You are in.</p>'),
  '/account/login': () => html('Account log in', `<form method="post" action="/account/login">
    <label>User <input name="user" placeholder="User"></label><button type="submit">Sign in</button></form>`),
  '/account': () => html('My account', `<form method="post" action="/account/note">
    <label>Note <input name="note" placeholder="Note"></label><button type="submit">Save note</button></form>`),
  '/order': () => html('Order', `<form id="f"><label>Item <input name="item" placeholder="Item"></label><button type="submit">Order</button></form>
    <p id="out">Orders: 0</p><script>let n = 0;
    document.getElementById('f').onsubmit = async (e) => {
      e.preventDefault();
      await fetch('/order', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(e.target)) });
      document.getElementById('out').textContent = 'Orders: ' + (n += 1);
    };</script>`),
  '/memo': () => (site.signedOut
    ? html('Please sign in', '<form method="post" action="/login"><label>User <input name="user" placeholder="User"></label><button type="submit">Sign in</button></form>')
    : html('Memo', '<form method="post" action="/memo"><label>Note <input name="note" placeholder="Note"></label><button type="submit">Save note</button></form>')),
  '/portal': () => html('Portal', '<form method="post" action="/portal"><button type="submit">Open my session</button></form>'),
  // A page whose address carries an id that is new every visit.
  '/session': (url) => html('Your session', `<form method="post" action="/session">
    <input type="hidden" name="t" value="${url.searchParams.get('t')}">
    <label>Note <input name="note" placeholder="Note"></label>
    <button type="submit">Send note</button></form>`),
  // A long form. At 1280x800 the Send button sits low in the middle of the first screen.
  '/long': () => html('Long form', `<form method="post" action="/long">
    <label>Title <input name="title" placeholder="Title"></label>
    <button type="submit" style="position:absolute;left:590px;top:748px;width:100px;height:32px">Send</button>
    </form><div style="height:1600px"></div>`),
  // A one page wizard that changes the address without loading a page.
  '/wizard': () => html('Wizard', `<div id="one"><button type="button" id="start">Start</button></div>
    <form id="two" hidden><label>Nickname <input name="nickname" placeholder="Nickname"></label><button type="submit">Save</button></form>
    <p id="out"></p><script>
    document.getElementById('start').onclick = () => {
      document.getElementById('one').hidden = true; document.getElementById('two').hidden = false;
      history.pushState({}, '', '/wizard/profile');
    };
    document.getElementById('two').onsubmit = async (e) => {
      e.preventDefault();
      await fetch('/wizard', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(e.target)) });
      document.getElementById('out').textContent = 'Saved';
    };</script>`),
  '/wizard/profile': () => PAGES['/wizard'](),
  // Two steps that both post to their own address, the way many server made forms do.
  '/apply': () => html('Step one', '<form method="post" action="/apply"><label>First name <input name="first" placeholder="First name"></label><button type="submit">Continue</button></form>'),
  '/apply second': () => html('Step two', '<form method="post" action="/apply"><label>Town <input name="town" placeholder="Town"></label><button type="submit">Send</button></form>'),
  '/apply done': () => html('Application sent', '<p>Thank you.</p>'),
};

const AFTER = { '/signup': '/details', '/details': '/done', '/login': '/home', '/session': '/done', '/long': '/done', '/wizard': '/wizard', '/account/login': '/account', '/account/note': '/done', '/order': '/order', '/memo': '/done' };

function handle(req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      site.got.push({ path: url.pathname, body: Object.fromEntries(new URLSearchParams(body)) });
      if (url.pathname === '/apply') {
        // The next step comes back as the answer itself, at the same address.
        const page = PAGES[body.startsWith('first=') ? '/apply second' : '/apply done']();
        setTimeout(() => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page), site.delay);
        return;
      }
      const next = url.pathname === '/portal' ? `/session?t=t${(site.tokens += 1)}` : AFTER[url.pathname];
      const signIn = url.pathname === '/account/login';
      setTimeout(() => res.writeHead(303, {
        location: next,
        ...(signIn ? { 'set-cookie': 'sid=1; Path=/; HttpOnly' } : {}),
      }).end(), signIn && site.slowPost ? site.slowPost : site.delay);
    });
    return;
  }
  // The account page is for the signed in only.
  if (url.pathname === '/account' && !/\bsid=1\b/.test(req.headers.cookie ?? '')) {
    res.writeHead(303, { location: '/account/login' }).end();
    return;
  }
  const page = PAGES[url.pathname];
  setTimeout(() => {
    res.writeHead(page ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(page ? page(url) : '');
  }, page ? site.delay : 0);
}

const posted = (path) => site.got.filter((r) => r.path === path).map((r) => r.body);

// ─── The browser ─────────────────────────────────────────────────────────────

const open = [];

async function device() {
  const dir = mkdtempSync(join(tmpdir(), 'um-flows-'));
  const context = await chromium.launchPersistentContext(dir, {
    headless: true,
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    viewport: { width: 1280, height: 800 },
    args: [
      '--headless=new',
      '--no-sandbox',
      `--disable-extensions-except=${DIST}`,
      `--load-extension=${DIST}`,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ],
  });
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

async function openSettingsTab(page, name) {
  await page.bringToFront();
  if (!(await page.getByRole('tab', { name, exact: true }).isVisible())) {
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
  }
  await page.getByRole('tab', { name, exact: true }).click();
}

// The in-page bar lives in a closed shadow root: find it through the debugger
// protocol and press it with the real mouse, as a person does.
async function barNode(page, match) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
    const kids = (n) => [...(n.shadowRoots ?? []), ...(n.children ?? [])];
    const find = (n, test) => (test(n) ? n : kids(n).reduce((hit, c) => hit ?? find(c, test), null));
    const attr = (n, key) => { const i = n.attributes?.indexOf(key) ?? -1; return i >= 0 && i % 2 === 0 ? n.attributes[i + 1] : undefined; };
    const host = find(root, (n) => attr(n, 'id') === 'um-flow-bar-host');
    if (!host) return null;
    const node = find(host, (n) => match(n, attr));
    if (!node) return null;
    const text = (n) => (n.nodeName === '#text' ? n.nodeValue : attr(n, 'hidden') !== undefined ? '' : kids(n).map(text).join(' '));
    const box = await cdp.send('DOM.getBoxModel', { backendNodeId: node.backendNodeId }).catch(() => null);
    return { text: text(node).replace(/\s+/g, ' ').trim(), box: box?.model.content };
  } catch {
    return null; // the page changed under us
  } finally {
    await cdp.detach().catch(() => {});
  }
}

const barText = async (page) => (await barNode(page, (n, attr) => attr(n, 'class') === 'bar'))?.text ?? '';

async function pressBar(page, label) {
  let found;
  await expect.poll(async () => {
    found = await barNode(page, (n) => n.nodeName === 'BUTTON' && n.children?.[0]?.nodeValue === label);
    return Boolean(found?.box);
  }, { message: `"${label}" on the flow bar` }).toBe(true);
  const [x1, y1, , , x2, y2] = found.box;
  await page.mouse.click((x1 + x2) / 2, (y1 + y2) / 2);
}

/** Wait until the recorder is on this page: its bar says so. */
const recording = (page) => expect.poll(() => barText(page), { message: 'recording bar' }).toContain('Recording');

const stored = (page) => page.evaluate(async () => ({
  local: await chrome.storage.local.get(null),
  session: await chrome.storage.session.get(null),
  page: { ...localStorage },
}));
const draftSteps = async (page) => (await stored(page)).session.um_flow_rec?.steps ?? [];
const describeSteps = (steps) => steps.map((s) => `${s.type}: ${s.label}${s.nav ? ' [nav]' : ''}`);
const lastRun = async (page) => (await stored(page)).local.um_flow_runs?.[0];

/**
 * Record a flow from Settings > Flows: type the address and a name, do `steps`
 * in the tab that opens, then press "Stop and save" there.
 */
async function record(dev, name, path, steps) {
  const { context, page } = dev;
  await openSettingsTab(page, 'Flows');
  await page.getByRole('button', { name: 'Record a flow' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Start at' }).fill(`${site.origin}${path}`);
  await dialog.getByRole('textbox', { name: 'Flow name' }).fill(name);
  const [tab] = await Promise.all([
    context.waitForEvent('page'),
    dialog.getByRole('button', { name: 'Start recording' }).click(),
  ]);
  await recording(tab);
  await steps(tab);
  await tab.waitForTimeout(500); // the last step reaches the worker
  const recorded = describeSteps(await draftSteps(page));
  test.info().annotations.push({ type: 'recorded', description: `${name}: ${recorded.join(' | ')}` });
  await pressBar(tab, 'Stop and save');
  await expect.poll(() => barText(tab)).toContain(`Saved "${name}"`);
  await tab.close();
  await page.bringToFront();
  return recorded;
}

const signup = async (tab) => {
  await tab.getByPlaceholder('Full name').click();
  await tab.keyboard.type(NAME, { delay: 10 });
  await tab.getByPlaceholder('Password').click();
  await tab.keyboard.type(PASSWORD, { delay: 10 });
  // Keyboard choice in a closed list: a real change event.
  await tab.getByRole('combobox', { name: 'Plan' }).focus();
  await tab.keyboard.press('t');
  await expect(tab.getByRole('combobox', { name: 'Plan' })).toHaveValue('team');
  await tab.getByRole('checkbox', { name: 'I agree' }).click();
  await tab.getByRole('button', { name: 'Next' }).click();
  await expect(tab.getByRole('heading', { name: 'Details' })).toBeVisible();
  await recording(tab);
  await tab.getByPlaceholder('City').click();
  await tab.keyboard.type('Pokhara', { delay: 10 });
  await tab.getByRole('button', { name: 'Finish' }).click();
  await expect(tab.getByRole('heading', { name: 'All done' })).toBeVisible();
  await recording(tab);
};

const SIGNUP_SENT = { fullname: NAME, password: PASSWORD, plan: 'team', agree: 'yes' };

/** Press Run on the flow's row and hand back the tab the run drives. */
async function startRun(dev, name) {
  await openSettingsTab(dev.page, 'Flows');
  const [tab] = await Promise.all([
    dev.context.waitForEvent('page'),
    dev.page.getByRole('button', { name: `Run ${name}` }).click(),
  ]);
  return tab;
}

/** Wait for the worker to write down how the run that started after `since` ended. */
async function outcome(page, since) {
  let run;
  await expect.poll(async () => {
    run = await lastRun(page);
    return Boolean(run && run.at >= since);
  }, { timeout: 45_000, message: 'the run ends' }).toBe(true);
  return run.ok ? 'ok' : `stopped at step ${run.failedAt}: ${run.reason}`;
}

async function runAndCheck(dev, name) {
  site.got = [];
  const since = Date.now();
  const tab = await startRun(dev, name);
  const result = await outcome(dev.page, since);
  await tab.waitForTimeout(1000); // anything still being sent
  return { tab, result };
}

test.beforeAll(async () => {
  site.server = createServer(handle);
  await new Promise((done) => site.server.listen(0, '127.0.0.1', done));
  site.origin = `http://127.0.0.1:${site.server.address().port}`;
});
test.beforeEach(() => site.reset());
test.afterEach(async () => {
  for (const { context, dir } of open.splice(0)) {
    await context.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test.afterAll(() => new Promise((done) => {
  site.server.closeAllConnections();
  site.server.close(done);
}));

// ─── The journey ─────────────────────────────────────────────────────────────

test('records across two pages, saves it listed and keeps the password encrypted', async () => {
  const dev = await device();
  const steps = await record(dev, 'Signup', '/signup', signup);
  expect(posted('/signup')).toEqual([SIGNUP_SENT]);
  expect(posted('/details')).toEqual([{ city: 'Pokhara' }]);
  for (const step of ['type: Type in "Full name"', 'type: Type in "Password"', 'select: Choose "team"', 'check: Tick "agree"', 'click: Click "Next" [nav]', 'type: Type in "City"', 'click: Click "Finish" [nav]']) {
    expect(steps).toContain(step);
  }

  const { page } = dev;
  await expect(page.getByRole('button', { name: 'Run Signup' })).toBeVisible();
  const kept = JSON.stringify(await stored(page));
  expect(kept).toContain('Signup');
  expect(kept).not.toContain(PASSWORD);
  expect(kept).not.toContain(NAME);

  // The editor never gets the saved password back.
  await page.getByRole('button', { name: /^Signup\./ }).click();
  await page.getByRole('radio', { name: 'Details' }).or(page.getByRole('tab', { name: 'Details' })).first().click();
  await expect(page.getByText("Saved. It can't be shown again.")).toBeVisible();
  const fields = await page.getByRole('dialog').locator('input').evaluateAll((els) => els.map((el) => el.value));
  expect(fields).not.toContain(PASSWORD);
});

test('playback sends the same values across both pages, twice in a row', async () => {
  const dev = await device();
  await record(dev, 'Signup', '/signup', signup);
  for (const turn of ['first', 'second, right away']) {
    const { result } = await runAndCheck(dev, 'Signup');
    expect.soft(result, `${turn} run`).toBe('ok');
    expect.soft(posted('/signup'), `${turn} run, page one`).toEqual([SIGNUP_SENT]);
    expect.soft(posted('/details'), `${turn} run, page two`).toEqual([{ city: 'Pokhara' }]);
  }
});

test('Stop on the page bar ends a run midway and the next run works', async () => {
  const dev = await device();
  await record(dev, 'Signup', '/signup', signup);

  site.got = [];
  site.delay = 1200; // room to press Stop while it is going
  const since = Date.now();
  const tab = await startRun(dev, 'Signup');
  await expect.poll(() => barText(tab)).toContain('Running Signup');
  await pressBar(tab, 'Stop');
  expect(await outcome(dev.page, since)).toContain('stopped');
  await expect.soft.poll(() => barText(tab), { message: 'the bar says it stopped' }).toContain('Stopped');
  await tab.waitForTimeout(2000);
  expect(posted('/details'), 'nothing more is sent after Stop').toEqual([]);

  site.delay = 150;
  const { result } = await runAndCheck(dev, 'Signup');
  expect(result).toBe('ok');
  expect(posted('/details')).toEqual([{ city: 'Pokhara' }]);
});

test('after Stop in the list, Run works at once even if a step was still waiting', async () => {
  const dev = await device();
  await record(dev, 'Signup', '/signup', signup);
  const { page } = dev;

  site.got = [];
  site.lateCity = 8000; // the run waits for the City field
  const tab = await startRun(dev, 'Signup');
  await expect(tab.getByRole('heading', { name: 'Details' })).toBeVisible({ timeout: 20_000 });
  await tab.waitForTimeout(2000);
  await page.bringToFront();
  await page.getByRole('button', { name: 'Stop Signup' }).click();
  await expect(page.getByRole('button', { name: 'Run Signup' })).toBeEnabled();

  site.lateCity = 0;
  const before = dev.context.pages().length;
  await page.getByRole('button', { name: 'Run Signup' }).click();
  await page.waitForTimeout(1500);
  const refused = await page.getByText('Another flow is running').count();
  expect(refused, 'Run right after Stop is refused as "Another flow is running"').toBe(0);
  expect(dev.context.pages().length).toBe(before + 1);
});

test('nothing is submitted after Stop, even if the next button shows up later', async () => {
  const dev = await device();
  await record(dev, 'Signup', '/signup', signup);

  site.got = [];
  site.lateFinish = 6000; // the run waits for the Finish button
  const since = Date.now();
  const tab = await startRun(dev, 'Signup');
  await expect(tab.getByPlaceholder('City')).toHaveValue('Pokhara', { timeout: 20_000 });
  await tab.waitForTimeout(1500);
  await pressBar(tab, 'Stop');
  await tab.waitForTimeout(1000);
  expect.soft(await barText(tab), 'the bar answers the press').not.toContain('Running');
  await tab.waitForTimeout(8000); // the button has appeared by now
  expect.soft(await outcome(dev.page, since), 'the worker took the Stop').toContain('stopped');
  expect(posted('/details'), 'the form is not sent after Stop').toEqual([]);
});

test('a routine you run by hand plays the flow', async () => {
  const dev = await device();
  await record(dev, 'Signup', '/signup', signup);
  const { page, context } = dev;

  await openSettingsTab(page, 'Routines');
  await page.getByRole('button', { name: 'New routine' }).first().click();
  const editor = page.getByRole('dialog', { name: 'New routine' });
  await editor.getByRole('radio', { name: /^Manual/ }).click();
  await editor.getByRole('button', { name: 'Next' }).click();
  await editor.getByRole('radio', { name: /Run a flow/ }).click();
  await editor.getByRole('button', { name: 'Flow to run' }).click();
  await page.getByRole('option', { name: 'Signup' }).click();
  await editor.getByRole('button', { name: 'Next' }).click();
  await editor.getByRole('textbox', { name: 'Routine name' }).fill('Sign me up');
  await editor.getByRole('button', { name: 'Add routine' }).click();
  await expect(editor).toBeHidden();

  site.got = [];
  const since = Date.now();
  await Promise.all([
    context.waitForEvent('page'),
    page.getByRole('button', { name: 'Run Sign me up' }).click(),
  ]);
  expect(await outcome(page, since)).toBe('ok');
  expect(posted('/signup')).toEqual([SIGNUP_SENT]);
  expect(posted('/details')).toEqual([{ city: 'Pokhara' }]);
});

// ─── Ordinary things people and sites do ─────────────────────────────────────

test('clicking into a password field records no step of its own', async () => {
  const dev = await device();
  const steps = await record(dev, 'Password', '/login', async (tab) => {
    await tab.getByPlaceholder('User').click();
    await tab.keyboard.type('sam');
    await tab.getByPlaceholder('Password').click();
    await tab.keyboard.type(PASSWORD);
    await tab.getByRole('button', { name: 'Sign in' }).click();
    await expect(tab.getByRole('heading', { name: 'Welcome' })).toBeVisible();
    await recording(tab);
  });
  // The text field gets no click step; the password field should not either.
  expect(steps.filter((s) => s.startsWith('click:'))).toEqual(['click: Click "Sign in" [nav]']);
});

test('signing in with the Enter key plays back once and finishes', async () => {
  const dev = await device();
  await record(dev, 'Login', '/login', async (tab) => {
    await tab.getByPlaceholder('User').click();
    await tab.keyboard.type('sam');
    await tab.getByPlaceholder('Password').click();
    await tab.keyboard.type(PASSWORD);
    await tab.keyboard.press('Enter');
    await expect(tab.getByRole('heading', { name: 'Welcome' })).toBeVisible();
    await recording(tab);
  });
  const { result } = await runAndCheck(dev, 'Login');
  expect.soft(posted('/login')).toEqual([{ user: 'sam', password: PASSWORD }]);
  expect(result).toBe('ok');
});

test('a sign-in that takes two seconds keeps you signed in on playback', async () => {
  const dev = await device();
  site.slowPost = 2000;
  await record(dev, 'Slow', '/account/login', async (tab) => {
    await tab.getByPlaceholder('User').click();
    await tab.keyboard.type('sam');
    await tab.getByRole('button', { name: 'Sign in' }).click();
    await expect(tab.getByRole('heading', { name: 'My account' })).toBeVisible();
    await recording(tab);
    await tab.getByPlaceholder('Note').click();
    await tab.keyboard.type('paid');
    await tab.getByRole('button', { name: 'Save note' }).click();
    await expect(tab.getByRole('heading', { name: 'All done' })).toBeVisible();
    await recording(tab);
  });
  expect(posted('/account/note')).toEqual([{ note: 'paid' }]);
  await dev.context.clearCookies(); // signed out again, as the next day
  const { result } = await runAndCheck(dev, 'Slow');
  expect.soft(posted('/account/note')).toEqual([{ note: 'paid' }]);
  expect(result).toBe('ok');
});

test('a server that answers at once does not stop the run', async () => {
  const dev = await device();
  site.delay = 0;
  await record(dev, 'Fast', '/signup', signup);
  const results = [];
  for (let i = 0; i < 3; i += 1) results.push((await runAndCheck(dev, 'Fast')).result);
  expect(results).toEqual(['ok', 'ok', 'ok']);
});

test('playback uses the new address of this visit, not the recorded one', async () => {
  const dev = await device();
  await record(dev, 'Session', '/portal', async (tab) => {
    await tab.getByRole('button', { name: 'Open my session' }).click();
    await expect(tab.getByRole('heading', { name: 'Your session' })).toBeVisible();
    await recording(tab);
    await tab.getByPlaceholder('Note').click();
    await tab.keyboard.type('hello');
    await tab.getByRole('button', { name: 'Send note' }).click();
    await expect(tab.getByRole('heading', { name: 'All done' })).toBeVisible();
    await recording(tab);
  });
  const { result } = await runAndCheck(dev, 'Session');
  expect(result).toBe('ok');
  // The server handed out a new id on this run: the note must go with it.
  expect(posted('/session')).toEqual([{ t: `t${site.tokens}`, note: 'hello' }]);
});

test('when the field is gone, nothing is typed or pressed in its place', async () => {
  const dev = await device();
  await record(dev, 'Memo', '/memo', async (tab) => {
    await tab.getByPlaceholder('Note').click();
    await tab.keyboard.type('private remark');
    await tab.getByRole('button', { name: 'Save note' }).click();
    await expect(tab.getByRole('heading', { name: 'All done' })).toBeVisible();
    await recording(tab);
  });
  site.signedOut = true; // the session ran out: same address, a sign-in form
  const { result } = await runAndCheck(dev, 'Memo');
  expect.soft(site.got, 'the sign-in form is left alone').toEqual([]);
  expect(result).toContain('not_found');
});

test('a button low on the first screen is not blocked by the run bar', async () => {
  const dev = await device();
  await record(dev, 'Long', '/long', async (tab) => {
    await tab.getByPlaceholder('Title').click();
    await tab.keyboard.type('Report');
    await tab.mouse.wheel(0, 400); // the recording bar covers it until you scroll
    await tab.waitForTimeout(300);
    await tab.getByRole('button', { name: 'Send' }).click();
    await expect(tab.getByRole('heading', { name: 'All done' })).toBeVisible();
    await recording(tab);
  });
  const { result } = await runAndCheck(dev, 'Long');
  expect(result).toBe('ok');
  expect(posted('/long')).toEqual([{ title: 'Report' }]);
});

test('a one page wizard that changes the address plays back', async () => {
  const dev = await device();
  await record(dev, 'Wizard', '/wizard', async (tab) => {
    await tab.getByRole('button', { name: 'Start' }).click();
    await tab.getByPlaceholder('Nickname').click();
    await tab.keyboard.type('sammy');
    await tab.getByRole('button', { name: 'Save' }).click();
    await expect(tab.getByText('Saved', { exact: true })).toBeVisible();
  });
  const { result } = await runAndCheck(dev, 'Wizard');
  expect(result).toBe('ok');
  expect(posted('/wizard')).toEqual([{ nickname: 'sammy' }]);
});

test('Enter in a form that the page sends itself sends it once', async () => {
  const dev = await device();
  await record(dev, 'Order', '/order', async (tab) => {
    await tab.getByPlaceholder('Item').click();
    await tab.keyboard.type('tea');
    await tab.keyboard.press('Enter');
    await expect(tab.getByText('Orders: 1')).toBeVisible();
  });
  const { result } = await runAndCheck(dev, 'Order');
  expect.soft(result).toBe('ok');
  expect(posted('/order'), 'one order for one press of Enter').toEqual([{ item: 'tea' }]);
});

test('a form that posts back to its own address plays back on a slow server', async () => {
  const dev = await device();
  site.delay = 900;
  await record(dev, 'Apply', '/apply', async (tab) => {
    await tab.getByPlaceholder('First name').click();
    await tab.keyboard.type('Sam');
    await tab.getByRole('button', { name: 'Continue' }).click();
    await expect(tab.getByRole('heading', { name: 'Step two' })).toBeVisible();
    await recording(tab);
    await tab.getByPlaceholder('Town').click();
    await tab.keyboard.type('Pokhara');
    await tab.getByRole('button', { name: 'Send' }).click();
    await expect(tab.getByRole('heading', { name: 'Application sent' })).toBeVisible();
  });
  const { result } = await runAndCheck(dev, 'Apply');
  expect(result).toBe('ok');
  expect(posted('/apply')).toEqual([{ first: 'Sam' }, { town: 'Pokhara' }]);
});
