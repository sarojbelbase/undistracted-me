/**
 * A Drive read that fails must never look like "no backup yet": nothing may be
 * pushed over the cloud copy and no sync fingerprint may be recorded.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import syncEngine from '../../../app/utilities/syncEngine';

const state = vi.hoisted(() => ({
  manifest: null,
  shards: {},
  legacy: null,
  writes: [],
  fail: { manifest: false, shard: null, config: false },
}));

vi.mock('../../../app/utilities/syncTransport', () => ({
  SYNC_SCHEMA_VERSION: 4,
  syncTransport: {
    isConnected: () => true,
    // null is what the real transport returns for a read that did not work
    readManifest: async () => {
      if (state.fail.manifest) return null;
      return state.manifest ? JSON.parse(state.manifest) : { notFound: true };
    },
    writeManifest: async (p) => { state.writes.push('manifest'); state.manifest = JSON.stringify(p); },
    readShard: async (name) => {
      if (state.fail.shard === name) return null;
      return state.shards[name] ? JSON.parse(state.shards[name]) : { notFound: true };
    },
    writeShard: async (name, p) => { state.writes.push(name); state.shards[name] = JSON.stringify(p); },
    readConfig: async () => {
      if (state.fail.config) return null;
      return state.legacy ? JSON.parse(state.legacy) : { notFound: true };
    },
    writeConfig: async () => { state.writes.push('config'); },
    writeConfigBackup: async () => { state.writes.push('backup'); },
  },
}));

const CLOUD_BOOKMARK = { items: { b1: { data: { id: 'b1', name: 'From the other device' }, t: 500 } }, deleted: {} };

function seedCloud() {
  state.shards = {
    data: JSON.stringify({ v: 4, rev: 1, hash: 'h', updatedAt: 500, keys: { widget_bookmarks: { v: CLOUD_BOOKMARK, t: 500 } } }),
  };
  state.manifest = JSON.stringify({ v: 4, updatedAt: 500, devices: {}, shards: {} });
}

/** A second device that just connected: it has its own data and no sync history. */
function seedNewDevice() {
  localStorage.setItem('um_bookmarks', JSON.stringify([{ id: 'mine', name: 'Local only' }]));
}

beforeEach(() => {
  localStorage.clear();
  state.manifest = null;
  state.shards = {};
  state.legacy = null;
  state.writes = [];
  state.fail = { manifest: false, shard: null, config: false };
  vi.stubGlobal('chrome', {
    runtime: { id: 'test-ext' },
    storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) } },
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  syncEngine.disableSync();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe.each([
  ['the manifest', () => { state.fail.manifest = true; }],
  ['one shard', () => { state.fail.shard = 'data'; }],
])('when %s cannot be read', (_what, breakRead) => {
  beforeEach(() => {
    seedCloud();
    seedNewDevice();
  });

  const cloudUntouched = () => {
    expect(state.writes).toEqual([]);
    expect(JSON.parse(state.shards.data).keys.widget_bookmarks.v).toEqual(CLOUD_BOOKMARK);
  };

  it('enabling sync writes nothing and records no base', async () => {
    const before = syncEngine.getSyncStatus().lastSyncAt;
    breakRead();
    await syncEngine.enableSync();
    cloudUntouched();
    expect(localStorage.getItem('sync_fingerprint')).toBeNull();
    expect(syncEngine.getSyncStatus().lastSyncAt).toBe(before);
  });

  it('every write path refuses to write', async () => {
    breakRead();
    await syncEngine.enableSync();

    expect(await syncEngine.pushSync()).toMatchObject({ changed: false, reason: 'error' });
    expect(await syncEngine.pushAll()).toMatchObject({ changed: false, error: expect.any(String) });
    localStorage.setItem('notes_index', JSON.stringify([{ id: 'n1', updatedAt: 1 }]));
    expect(await syncEngine.pushKey('notes_index')).toMatchObject({ changed: false, error: expect.any(String) });
    expect(await syncEngine.pullSync()).toMatchObject({ changed: false, reason: 'error' });
    expect(await syncEngine.mergeSync()).toMatchObject({ reason: 'error' });
    expect(await syncEngine.forceSync()).toMatchObject({ changed: false, status: 'error', reason: 'error' });
    cloudUntouched();
  });
});

describe('a v3 backup that cannot be read', () => {
  it('leaves sync off and retries the migration next time', async () => {
    seedNewDevice();
    state.fail.config = true;
    await syncEngine.enableSync();
    expect(syncEngine.isSyncEnabled()).toBe(false);
    expect(localStorage.getItem('sync_version')).toBeNull();
    expect(state.writes).toEqual([]);
  });
});
