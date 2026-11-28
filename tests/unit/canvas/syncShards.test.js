/**
 * Unit tests for the sharded schema v4 migration + round-trip (S2-02).
 *
 * Covers:
 *  - v3 single-file config → manifest + per-shard files migration
 *  - the `.v3.bak` rollback copy and the legacy-filename stub
 *  - the stub that a pre-4.8 client reads as "newer version"
 *  - round-trip of every shard (push writes each shard, pull reassembles it)
 *
 * The transport is mocked (in-memory sharded store) via the `syncTransport`
 * dependency-injection seam, so these tests exercise the sharding without Drive.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import syncEngine from '../../../app/utilities/syncEngine';
import { syncApply as applyPocket, getSnapshot as getPocketSnapshot } from '../../../app/widgets/pocket/pocketStore';

const ALL_SHARDS = ['settings', 'layout', 'data', 'focus', 'pocket', 'profiles'];

// ─── Transport mock (in-memory sharded store + legacy config) ───────────────

const state = vi.hoisted(() => ({ manifest: null, shards: {}, legacy: null, backup: null }));

vi.mock('../../../app/utilities/syncTransport', () => ({
  SYNC_SCHEMA_VERSION: 4,
  syncTransport: {
    isConnected: () => true,
    readManifest: async () => (state.manifest ? JSON.parse(state.manifest) : { notFound: true }),
    writeManifest: async (payload) => { state.manifest = JSON.stringify(payload); },
    readShard: async (name) => (state.shards[name] ? JSON.parse(state.shards[name]) : { notFound: true }),
    writeShard: async (name, payload) => { state.shards[name] = JSON.stringify(payload); },
    readConfig: async () => (state.legacy ? JSON.parse(state.legacy) : { notFound: true }),
    writeConfig: async (payload) => { state.legacy = JSON.stringify(payload); },
    writeConfigBackup: async (payload) => { state.backup = JSON.stringify(payload); },
  },
}));

// ─── Helpers ────────────────────────────────────────────────────────────────

function stubChrome() {
  vi.stubGlobal('chrome', {
    runtime: { id: 'test-ext' },
    storage: {
      local: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async () => {}),
        remove: vi.fn(async () => {}),
      },
    },
  });
}

/** Build a realistic v3 config payload (the pre-4.8 single-file shape). */
function seedV3() {
  state.legacy = JSON.stringify({
    v: 3,
    deviceId: 'dev_old',
    updatedAt: 1000,
    hash: 'legacyhash',
    devices: { dev_old: { name: 'Mac', os: 'macOS', lastSeenAt: 1000 } },
    keys: {
      undistracted_settings: { v: { fields: { accent: { v: 'green', t: 900 } }, version: 0 }, t: 900 },
      widget_instances: {
        v: { instances: { items: { clock: { v: { id: 'clock', type: 'clock' }, t: 900 } }, deleted: {} }, widgetSettings: { items: {}, deleted: {} }, version: 0 },
        t: 900,
      },
      widget_events: { v: { items: { e1: { v: { id: 'e1', title: 'Event' }, t: 900 } }, deleted: {} }, t: 900 },
      widget_bookmarks: { v: { items: { 'https://a.com': { v: { url: 'https://a.com' }, t: 900 } }, deleted: {} }, t: 900 },
      countdown_events: { v: { items: { c1: { v: { id: 'c1', title: 'C' }, t: 900 } }, deleted: {} }, t: 900 },
      notes_index: { v: { n1: { fileId: 'f1', label: 'Note', updatedAt: 900 } }, t: 900 },
      focus_mode: { v: { fields: { bgSource: { v: 'curated', t: 900 } }, version: 0 }, t: 900 },
      pocket: { v: { items: [], folders: [] }, t: 900 },
    },
  });
}

function shardKeys(name) {
  const p = state.shards[name] ? JSON.parse(state.shards[name]) : null;
  return (p && p.keys) || {};
}

beforeEach(() => {
  localStorage.clear();
  state.manifest = null;
  state.shards = {};
  state.legacy = null;
  state.backup = null;
  stubChrome();
});

afterEach(() => {
  syncEngine.disableSync();
  localStorage.clear();
  vi.unstubAllGlobals();
});

// ─── v3 → v4 migration ──────────────────────────────────────────────────────

describe('sharded schema v4 migration', () => {
  it('splits a real v3 config into shards, manifest, backup and stub', async () => {
    seedV3();
    await syncEngine.enableSync();

    // Legacy filename is poisoned with the upgrade stub.
    expect(JSON.parse(state.legacy)).toEqual({ v: 4, upgradeRequired: true });

    // The original payload is preserved for rollback.
    const backup = JSON.parse(state.backup);
    expect(backup.v).toBe(3);
    expect(backup.deviceId).toBe('dev_old');
    expect(backup.keys.undistracted_settings).toBeDefined();
    expect(backup.keys.notes_index).toBeDefined();

    // Manifest is advisory + self-describing.
    const manifest = JSON.parse(state.manifest);
    expect(manifest.v).toBe(4);
    expect(manifest.devices.dev_old).toBeDefined();
    expect(Object.keys(manifest.shards).sort()).toEqual([...ALL_SHARDS].sort());

    // Each key landed in the right shard.
    expect(shardKeys('settings')).toHaveProperty('undistracted_settings');
    expect(shardKeys('layout')).toHaveProperty('widget_instances');
    expect(shardKeys('data')).toHaveProperty('widget_events');
    expect(shardKeys('data')).toHaveProperty('widget_bookmarks');
    expect(shardKeys('data')).toHaveProperty('countdown_events');
    expect(shardKeys('data')).toHaveProperty('notes_index');
    expect(shardKeys('focus')).toHaveProperty('focus_mode');
    expect(shardKeys('pocket')).toHaveProperty('pocket');
    // A v3 config predates profiles (added in P1-07): the profiles shard stays empty.
    expect(shardKeys('profiles')).toEqual({});
  });

  it('is a no-op when no legacy config exists', async () => {
    await syncEngine.enableSync();

    expect(state.legacy).toBeNull();
    expect(state.backup).toBeNull();
  });

  it('leaves the legacy file alone when a manifest already exists', async () => {
    seedV3();
    // Simulate another device that already migrated.
    state.manifest = JSON.stringify({ v: 4, deviceId: 'dev_other', updatedAt: 1, devices: {}, shards: {} });

    await syncEngine.enableSync();

    expect(state.backup).toBeNull();
    expect(JSON.parse(state.legacy).v).toBe(3); // untouched (still the v3 payload)
  });

  it('writes a stub that a pre-4.8 client reads as newer (upgrade guard)', async () => {
    seedV3();
    await syncEngine.enableSync();

    const stub = JSON.parse(state.legacy);
    expect(stub.v).toBe(4);
    expect(stub.upgradeRequired).toBe(true);
    // A pre-4.8 client has SYNC_SCHEMA_VERSION === 3, so stub.v (4) > 3 trips the
    // existing "newer version" guard instead of clobbering (covered in syncEngine.test.js).
    expect(stub.v).toBeGreaterThan(3);
  });
});

// ─── round-trip of every shard ──────────────────────────────────────────────

describe('shard round-trip', () => {
  it('pushAll writes every shard self-describing with the correct keys', async () => {
    await syncEngine.enableSync(); // enabled, empty remote
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'green' }, version: 0 }));
    localStorage.setItem('widget_instances', JSON.stringify({ state: { instances: [{ id: 'clock', type: 'clock' }], widgetSettings: {} }, version: 0 }));
    localStorage.setItem('widget_events', JSON.stringify([{ id: 'e1', title: 'E' }]));
    localStorage.setItem('um_bookmarks', JSON.stringify([{ url: 'https://a.com', title: 'A' }]));
    localStorage.setItem('countdown_events', JSON.stringify([{ id: 'c1', title: 'C' }]));
    localStorage.setItem('notes_index', JSON.stringify({ n1: { fileId: 'f1', label: 'N', updatedAt: 1 } }));
    localStorage.setItem('fm_bg_source', 'curated');
    localStorage.setItem('fm_orb_palette_id', 'sunset');
    applyPocket({ items: [{ id: 'p1', kind: 'sentence', text: 'hi', title: '', host: '', sourceUrl: '', favicon: '', folderIds: [], createdAt: 1, updatedAt: 1, deletedAt: null }], folders: [] });

    await syncEngine.pushAll();

    // Every shard exists and is self-describing.
    for (const name of ALL_SHARDS) {
      const p = JSON.parse(state.shards[name]);
      expect(p.v).toBe(4);
      expect(typeof p.rev).toBe('number');
      expect(typeof p.hash).toBe('string');
      expect(typeof p.updatedAt).toBe('number');
      expect(typeof p.deviceId).toBe('string');
    }

    // Correct key → shard assignment.
    expect(shardKeys('settings')).toHaveProperty('undistracted_settings');
    expect(shardKeys('layout')).toHaveProperty('widget_instances');
    expect(shardKeys('data')).toHaveProperty('widget_events');
    expect(shardKeys('data')).toHaveProperty('widget_bookmarks');
    expect(shardKeys('data')).toHaveProperty('countdown_events');
    expect(shardKeys('data')).toHaveProperty('notes_index');
    expect(shardKeys('focus')).toHaveProperty('focus_mode');
    expect(shardKeys('pocket')).toHaveProperty('pocket');
    expect(shardKeys('profiles')).toEqual({});
  });

  it('pullFromSync reassembles every shard back into local state', async () => {
    await syncEngine.enableSync(); // enabled, empty remote
    // Seed remote shards for every sync key, then pull.
    state.shards.settings = JSON.stringify({
      v: 4, rev: 1, hash: 'h', updatedAt: 100, deviceId: 'dev_other',
      keys: { undistracted_settings: { v: { fields: { accent: { v: 'green', t: 100 } }, version: 0 }, t: 100 } },
    });
    state.shards.layout = JSON.stringify({
      v: 4, rev: 1, hash: 'h', updatedAt: 100, deviceId: 'dev_other',
      keys: { widget_instances: { v: { instances: { items: { clock: { v: { id: 'clock', type: 'clock' }, t: 100 } }, deleted: {} }, widgetSettings: { items: {}, deleted: {} }, version: 0 }, t: 100 } },
    });
    state.shards.data = JSON.stringify({
      v: 4, rev: 1, hash: 'h', updatedAt: 100, deviceId: 'dev_other',
      keys: {
        widget_events: { v: { items: { e1: { v: { id: 'e1', title: 'E' }, t: 100 } }, deleted: {} }, t: 100 },
        widget_bookmarks: { v: { items: { 'https://a.com': { v: { url: 'https://a.com' }, t: 100 } }, deleted: {} }, t: 100 },
        countdown_events: { v: { items: { c1: { v: { id: 'c1', title: 'C' }, t:100 } }, deleted: {} }, t: 100 },
        notes_index: { v: { n1: { fileId: 'f1', label: 'N', updatedAt: 100 } }, t: 100 },
      },
    });
    state.shards.focus = JSON.stringify({
      v: 4, rev: 1, hash: 'h', updatedAt: 100, deviceId: 'dev_other',
      keys: { focus_mode: { v: { fields: { bgSource: { v: 'curated', t: 100 } }, version: 0 }, t: 100 } },
    });
    state.shards.pocket = JSON.stringify({
      v: 4, rev: 1, hash: 'h', updatedAt: 100, deviceId: 'dev_other',
      keys: { pocket: { v: { items: [{ id: 'p1', kind: 'sentence', text: 'hi', title: '', host: '', sourceUrl: '', favicon: '', folderIds: [], createdAt: 1, updatedAt: 1, deletedAt: null }], folders: [] }, t: 100 } },
    });
    state.shards.profiles = JSON.stringify({ v: 4, rev: 1, hash: 'h', updatedAt: 100, deviceId: 'dev_other', keys: {} });
    state.manifest = JSON.stringify({
      v: 4, deviceId: 'dev_other', updatedAt: 100,
      devices: { dev_other: { name: 'Windows', os: 'Windows', lastSeenAt: 100 } },
      shards: {},
    });

    const result = await syncEngine.pullSync();

    expect(result.changed).toBe(true);
    expect(JSON.parse(localStorage.getItem('undistracted_settings')).state.accent).toBe('green');
    expect(JSON.parse(localStorage.getItem('widget_instances')).state.instances[0].id).toBe('clock');
    expect(JSON.parse(localStorage.getItem('widget_events'))[0].title).toBe('E');
    expect(JSON.parse(localStorage.getItem('um_bookmarks'))[0].url).toBe('https://a.com');
    expect(JSON.parse(localStorage.getItem('countdown_events'))[0].title).toBe('C');
    expect(JSON.parse(localStorage.getItem('notes_index')).n1.fileId).toBe('f1');
    expect(localStorage.getItem('fm_bg_source')).toBe('curated');
    expect(getPocketSnapshot().items.find((i) => i.id === 'p1').text).toBe('hi');
  });
});
