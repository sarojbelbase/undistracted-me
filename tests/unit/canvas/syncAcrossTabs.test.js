/**
 * Every new tab loads its own copy of the sync engine. Together they should ask
 * Drive as little as one tab would.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const drive = vi.hoisted(() => ({ manifest: null, shards: {}, calls: [] }));

vi.mock('../../../app/utilities/syncTransport', () => ({
  SYNC_SCHEMA_VERSION: 4,
  syncTransport: {
    isConnected: () => true,
    remoteSignature: async () => {
      drive.calls.push('list');
      return drive.manifest ? JSON.stringify([drive.manifest, drive.shards]) : null;
    },
    readManifest: async () => {
      drive.calls.push('manifest');
      return drive.manifest ? JSON.parse(drive.manifest) : { notFound: true };
    },
    writeManifest: async (p) => { drive.manifest = JSON.stringify(p); },
    readShard: async (name) => {
      drive.calls.push(name);
      return drive.shards[name] ? JSON.parse(drive.shards[name]) : { notFound: true };
    },
    writeShard: async (name, p) => { drive.shards[name] = JSON.stringify(p); },
    readConfig: async () => ({ notFound: true }),
    writeConfig: async () => {},
    writeConfigBackup: async () => {},
  },
}));

const MINUTE = 60_000;
let tabs = [];

/** Load a fresh engine and let it start the way a new tab does. */
async function openTab() {
  vi.resetModules();
  const { default: engine } = await import('../../../app/utilities/syncEngine');
  tabs.push(engine);
  drive.calls = [];
  await engine.initSync();
  return engine;
}

const bookmark = (name) => localStorage.setItem('um_bookmarks', JSON.stringify([{ id: name, name }]));
const downloads = () => drive.calls.filter((c) => c !== 'list');

beforeEach(() => {
  localStorage.clear();
  drive.manifest = null;
  drive.shards = {};
  drive.calls = [];
  tabs = [];
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-03-01T09:00:00Z'));
  vi.stubGlobal('chrome', {
    runtime: { id: 'test-ext' },
    storage: {
      local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) },
      onChanged: { addListener: vi.fn() },
    },
  });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  localStorage.setItem('sync_enabled', 'true');
  bookmark('first');
});

afterEach(() => {
  tabs.forEach((engine) => engine.disableSync());
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('sync across tabs', () => {
  it('asks Drive nothing when a tab just checked', async () => {
    await openTab(); // first push
    const second = await openTab();

    expect(drive.calls).toEqual([]);
    expect(second.getSyncStatus().lastSyncAt).toEqual(expect.any(Number));
  });

  it('still checks at once when something changed here', async () => {
    await openTab();
    bookmark('second');
    await openTab();

    expect(downloads()).not.toEqual([]);
    expect(drive.shards.data).toContain('second');
  });

  it('needs one listing to learn that nothing changed anywhere', async () => {
    await openTab();
    vi.setSystemTime(Date.now() + 6 * MINUTE);
    await openTab(); // the push left no checksums behind: one full read
    vi.setSystemTime(Date.now() + 6 * MINUTE);
    const third = await openTab();

    expect(drive.calls).toEqual(['list']);
    expect(third.getSyncStatus().pendingConflict).toBeNull();
    // The base survives, so the next change is not mistaken for a first sync.
    expect(JSON.parse(localStorage.getItem('sync_fingerprint')).remote).toEqual(expect.any(String));
  });

  it('downloads again when another device wrote', async () => {
    await openTab();
    vi.setSystemTime(Date.now() + 6 * MINUTE);
    await openTab();
    const data = JSON.parse(drive.shards.data);
    data.keys.widget_bookmarks.v.items.other = { v: { id: 'other', name: 'From the laptop' }, t: Date.now() };
    drive.shards.data = JSON.stringify(data);
    vi.setSystemTime(Date.now() + 6 * MINUTE);
    await openTab();

    expect(localStorage.getItem('um_bookmarks')).toContain('From the laptop');
  });

  it('forgets nothing about a conflict: every tab looks again', async () => {
    drive.shards = {
      data: JSON.stringify({ v: 4, rev: 1, keys: { widget_bookmarks: { v: { items: { b: { v: { id: 'b', name: 'Cloud' }, t: 1 } }, deleted: {} }, t: 1 } } }),
    };
    drive.manifest = JSON.stringify({ v: 4, updatedAt: 1, devices: {} });

    await openTab();
    const second = await openTab();

    expect(second.getSyncStatus().pendingConflict).not.toBeNull();
  });

  it('leaves the check to the tab that holds the lock', async () => {
    vi.stubGlobal('navigator', { locks: { request: async (_name, _opts, run) => run(null) } });
    await openTab();

    expect(drive.calls).toEqual([]);
  });
});
