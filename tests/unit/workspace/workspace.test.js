import { beforeEach, describe, expect, it, vi } from 'vitest';

/** chrome.storage.local over a plain object that outlives a "page". */
function chromeArea(data) {
  return {
    get: vi.fn(async (keys) => {
      if (keys == null) return structuredClone(data);
      return Object.fromEntries([keys].flat().filter((k) => k in data).map((k) => [k, structuredClone(data[k])]));
    }),
    set: vi.fn(async (values) => { Object.assign(data, structuredClone(values)); }),
    remove: vi.fn(async (keys) => { [keys].flat().forEach((k) => delete data[k]); }),
  };
}

// The shared setup mocks localStorage with a plain class. The fence patches
// Storage.prototype, so it needs the real one jsdom has.
globalThis.localStorage = globalThis.sessionStorage;

const originals = {
  setItem: Storage.prototype.setItem,
  removeItem: Storage.prototype.removeItem,
};
let disk;

/** Load the modules as a freshly opened page would. */
async function openPage() {
  Object.assign(Storage.prototype, originals);
  vi.resetModules();
  globalThis.chrome = { storage: { local: chromeArea(disk) } };
  const fence = await import('../../../app/profiles/fence');
  fence.installFence();
  const workspace = await import('../../../app/profiles/workspace');
  const registry = await import('../../../app/profiles/registry');
  return { fence, ...workspace, ...registry };
}

const settings = (state) => JSON.stringify({ state, version: 4 });
const accent = () => JSON.parse(localStorage.getItem('undistracted_settings') ?? '{}').state?.accent;

beforeEach(async () => {
  Object.assign(Storage.prototype, originals);
  localStorage.clear();
  disk = { google_tokens: { refresh_token: 'home' }, blocked_sites: ['a.com'], um_mcp_token: 'x' };
  localStorage.setItem('undistracted_settings', settings({ accent: 'Rose', strictBlocking: true }));
  localStorage.setItem('local_tasks', '["home task"]');
  localStorage.setItem('um_install_id', 'me');
  const page = await openPage();
  await page.writeRegistry({ items: [page.homeProfile(), { id: 'work', name: 'Work' }], activeId: 'home' });
  await page.parkNew('work', {
    ls: { undistracted_settings: settings({ accent: 'Mint' }) },
    cl: { google_tokens: { refresh_token: 'work' } },
  });
});

describe('switching', () => {
  it('swaps everything the profile owns and nothing else', async () => {
    const page = await openPage();
    await page.switchWorkspace('work');

    expect(accent()).toBe('Mint');
    expect(localStorage.getItem('local_tasks')).toBeNull();
    expect(disk.google_tokens.refresh_token).toBe('work');
    expect(disk.blocked_sites).toEqual(['a.com']);
    expect(disk.um_mcp_token).toBe('x');
    expect(localStorage.getItem('um_install_id')).toBe('me');
    expect(disk.um_profiles.activeId).toBe('work');
    expect(disk['um_ws:work']).toBeUndefined();
    expect(page.needsRecovery()).toBe(false);
  });

  it('comes back exactly as it was left', async () => {
    await (await openPage()).switchWorkspace('work');
    await (await openPage()).switchWorkspace('home');
    expect(accent()).toBe('Rose');
    expect(localStorage.getItem('local_tasks')).toBe('["home task"]');
    expect(disk.google_tokens.refresh_token).toBe('home');
  });

  it('carries the strict blocking promise along', async () => {
    await (await openPage()).switchWorkspace('work');
    expect(JSON.parse(localStorage.getItem('undistracted_settings')).state.strictBlocking).toBe(true);
  });

  it('changes nothing when the old profile cannot be parked', async () => {
    const page = await openPage();
    const before = page.fence.rawChrome().set;
    page.fence.rawChrome().set = vi.fn().mockRejectedValueOnce(new Error('quota')).mockImplementation(before);
    await expect(page.switchWorkspace('work')).rejects.toThrow('quota');
    expect(accent()).toBe('Rose');
    expect(disk.um_profiles.activeId).toBe('home');
    localStorage.setItem('local_tasks', '[]'); // writes work again
    expect(localStorage.getItem('local_tasks')).toBe('[]');
  });

  it('refuses a profile it does not know', async () => {
    await expect((await openPage()).switchWorkspace('nope')).rejects.toThrow('unknown_profile');
  });

  it('forgets the profile you leave when asked, but never the first one', async () => {
    await (await openPage()).switchWorkspace('work');
    await (await openPage()).switchWorkspace('home', { forget: true });
    expect(disk.um_profiles.items.map((p) => p.id)).toEqual(['home']);
    expect(disk['um_ws:work']).toBeUndefined();
  });
});

describe('a switch cut short', () => {
  /** Let `n` chrome writes through, then fail like a closed tab. */
  async function cutAfter(n) {
    const page = await openPage();
    const area = page.fence.rawChrome();
    const real = { set: area.set, remove: area.remove };
    let left = n;
    for (const name of ['set', 'remove']) {
      area[name] = async (...args) => {
        if (left-- <= 0) throw new Error('closed');
        return real[name](...args);
      };
    }
    await page.switchWorkspace('work').catch(() => {});
  }

  it('ends whole on one side, wherever it stopped', async () => {
    const saved = { disk: structuredClone(disk), ls: Object.fromEntries(Object.entries(localStorage)) };
    for (let n = 0; n < 9; n++) {
      disk = structuredClone(saved.disk);
      Object.assign(Storage.prototype, originals);
      localStorage.clear();
      Object.entries(saved.ls).forEach(([k, v]) => localStorage.setItem(k, v));

      await cutAfter(n);
      const page = await openPage();
      if (page.needsRecovery()) await page.recover();

      const { activeId } = disk.um_profiles;
      expect(disk.google_tokens.refresh_token, `stopped after ${n}`).toBe(activeId);
      expect(accent(), `stopped after ${n}`).toBe(activeId === 'work' ? 'Mint' : 'Rose');
      if (activeId === 'work') expect(disk['um_ws:home'].ls.local_tasks).toBe('["home task"]');
      expect((await openPage()).needsRecovery()).toBe(false);
    }
  });
});

describe('the fence', () => {
  it('drops workspace writes from a page that shows the old profile', async () => {
    const page = await openPage();
    page.fence.rawLocal.set('um_ws_epoch', 'moved'); // another tab switched
    localStorage.setItem('local_tasks', '["late"]');
    localStorage.setItem('um_install_id', 'still fine');
    await chrome.storage.local.set({ google_tokens: 'late', um_mcp_token: 'y' });
    expect(localStorage.getItem('local_tasks')).toBe('["home task"]');
    expect(localStorage.getItem('um_install_id')).toBe('still fine');
    expect(disk.google_tokens.refresh_token).toBe('home');
    expect(disk.um_mcp_token).toBe('y');
  });
});

describe('the registry', () => {
  it('keeps accounts out of localStorage', async () => {
    const page = await openPage();
    await page.writeRegistry({ items: [{ id: 'home', account: { email: 'someone@example.com' } }] });
    expect(JSON.stringify({ ...localStorage })).not.toContain('example.com');
    expect(disk.um_profiles.items[0].account.email).toBe('someone@example.com');
  });

  it('always has the first profile', async () => {
    const page = await openPage();
    expect(page.cleanRegistry({ items: [{ id: 'x' }, { id: 'x' }, null], activeId: 'gone' }))
      .toMatchObject({ activeId: 'home', items: [{ id: 'home', name: 'Personal' }, { id: 'x' }] });
  });
});
