/**
 * Unit tests for the profiles sync shard (P1-07).
 *
 * Covers the element-set merge of profile *definitions* (`undistracted_profiles`)
 * across devices:
 *  - a profile created on one device is pulled onto another (union)
 *  - a locally-deleted profile is not resurrected (tombstone)
 *  - the built-in Default profile survives any merge, including a remote tombstone
 *  - the device-local activeId never enters the sync wire and is preserved on pull
 *  - push writes profiles as an element set keyed by profile id
 *
 * The transport is mocked in-memory through the same `syncTransport` seam used by
 * syncEngine.test.js.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import syncEngine from '../../../app/utilities/syncEngine';
import {
  createDefaultProfile,
  createPresetProfile,
  DEFAULT_PROFILE_ID,
} from '../../../app/profiles/defaults';

// ─── Transport mock (in-memory sharded store) ───────────────────────────────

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

const ALL_SHARDS = ['settings', 'layout', 'data', 'focus', 'pocket', 'profiles'];
const KEY_SHARD = {
  'undistracted_settings': 'settings',
  'widget_instances': 'layout',
  'widget_events': 'data',
  'widget_bookmarks': 'data',
  'countdown_events': 'data',
  'notes_index': 'data',
  'focus_mode': 'focus',
  'pocket': 'pocket',
  'undistracted_profiles': 'profiles',
};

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

/** Build an element-set value `{ items, deleted }` for the profiles key. */
function elementSet(itemsById, deleted = {}) {
  return { items: itemsById, deleted };
}

/** Seed the remote sharded store (manifest + one file per shard). */
function setShards(keys, { deviceId = 'dev_other', updatedAt = 500, v = 4 } = {}) {
  state.shards = {};
  state.manifest = null;
  state.legacy = null;
  state.backup = null;
  const byShard = {};
  for (const [k, entry] of Object.entries(keys || {})) {
    const shard = KEY_SHARD[k] || 'data';
    (byShard[shard] ||= {})[k] = entry;
  }
  for (const shard of ALL_SHARDS) {
    const shardKeys = byShard[shard] || {};
    state.shards[shard] = JSON.stringify({
      v, rev: 1, hash: 'seedhash', updatedAt, deviceId, keys: shardKeys,
    });
  }
  state.manifest = JSON.stringify({
    v,
    deviceId,
    updatedAt,
    devices: { [deviceId]: { name: 'Windows', os: 'Windows', lastSeenAt: updatedAt } },
  });
}

/** Assemble the last-written remote state into a flat `{ keys, ... }` view. */
function getWritten() {
  const keys = {};
  for (const shard of ALL_SHARDS) {
    const p = state.shards[shard] ? JSON.parse(state.shards[shard]) : null;
    if (p && p.keys) Object.assign(keys, p.keys);
  }
  return { keys };
}

/** Seed remote keys with `updatedAt = 0` (the syncEngine.test.js `setGist` convention). */
function setGist(keys) {
  setShards(keys, { deviceId: 'dev_x', updatedAt: 0 });
}

/** Build the zustand profiles wrapper persisted under `undistracted_profiles`. */
function profilesWrapper(profiles, activeId = DEFAULT_PROFILE_ID) {
  return JSON.stringify({ state: { profiles, activeId }, version: 1 });
}

/** Read the persisted profiles wrapper's `state`. */
function readLocalProfiles() {
  return JSON.parse(localStorage.getItem('undistracted_profiles')).state;
}

beforeEach(async () => {
  localStorage.clear();
  state.manifest = null;
  state.shards = {};
  state.legacy = null;
  state.backup = null;
  stubChrome();
  await syncEngine.enableSync();
});

afterEach(() => {
  syncEngine.disableSync();
  localStorage.clear();
  vi.unstubAllGlobals();
});

// ─── pull: element-set merge ────────────────────────────────────────────────

describe('pullFromSync: profiles element-set merge', () => {
  it('pulls a profile created on another device into local definitions', async () => {
    localStorage.setItem('undistracted_profiles', profilesWrapper([createDefaultProfile()]));
    setGist({
      undistracted_profiles: {
        v: elementSet({
          default: { v: createDefaultProfile(), t: 10 },
          preset_work: { v: createPresetProfile('work'), t: 20 },
        }),
        t: 20,
      },
    });

    const changes = await syncEngine.pullFromSync();

    expect(changes.undistracted_profiles).toBe(true);
    const ids = readLocalProfiles().profiles.map((p) => p.id).sort();
    expect(ids).toEqual(['default', 'preset_work']);
  });

  it('does not resurrect a locally-deleted profile (tombstone)', async () => {
    localStorage.setItem('undistracted_profiles', profilesWrapper([createDefaultProfile()]));
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      undistracted_profiles: {
        items: { default: { v: createDefaultProfile(), t: 0 } },
        deleted: { preset_work: 100 },
      },
    }));
    setGist({
      undistracted_profiles: {
        v: elementSet({
          default: { v: createDefaultProfile(), t: 0 },
          preset_work: { v: createPresetProfile('work'), t: 50 },
        }),
        t: 50,
      },
    });

    await syncEngine.pullFromSync();

    const profiles = readLocalProfiles().profiles;
    expect(profiles.some((p) => p.id === 'preset_work')).toBe(false);
    expect(profiles.some((p) => p.id === 'default')).toBe(true);
  });

  it('re-adds the Default profile even when the remote set tombstones it', async () => {
    localStorage.setItem('undistracted_profiles', profilesWrapper([createDefaultProfile()]));
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      undistracted_profiles: {
        items: { default: { v: createDefaultProfile(), t: 0 } },
        deleted: {},
      },
    }));
    setGist({
      undistracted_profiles: {
        v: elementSet(
          { preset_work: { v: createPresetProfile('work'), t: 20 } },
          { default: 999 },
        ),
        t: 999,
      },
    });

    await syncEngine.pullFromSync();

    const ids = readLocalProfiles().profiles.map((p) => p.id).sort();
    expect(ids).toContain('default');
    expect(ids).toContain('preset_work');
  });
});

// ─── activeId stays device-local ────────────────────────────────────────────

describe('profiles sync keeps activeId device-local', () => {
  it('does not change the local activeId on pull', async () => {
    localStorage.setItem('undistracted_profiles', profilesWrapper([createDefaultProfile()], 'default'));
    setGist({
      undistracted_profiles: {
        v: elementSet({
          default: { v: createDefaultProfile(), t: 10 },
          preset_work: { v: createPresetProfile('work'), t: 20 },
        }),
        t: 20,
      },
    });

    await syncEngine.pullFromSync();

    const state_ = readLocalProfiles();
    expect(state_.activeId).toBe('default');
    expect(state_.profiles.some((p) => p.id === 'preset_work')).toBe(true);
  });

  it('never writes activeId into the sync wire on push', async () => {
    localStorage.setItem(
      'undistracted_profiles',
      profilesWrapper([createDefaultProfile(), createPresetProfile('work')], 'preset_work'),
    );

    await syncEngine.pushAll();

    const v = getWritten().keys.undistracted_profiles.v;
    expect(v).toHaveProperty('items');
    expect(v).toHaveProperty('deleted');
    expect(JSON.stringify(v)).not.toContain('activeId');
  });

  it('falls back to Default when the active profile is tombstoned on another device', async () => {
    // Local device has preset_work active (last touched at t=100 via meta).
    localStorage.setItem(
      'undistracted_profiles',
      profilesWrapper([createDefaultProfile(), createPresetProfile('work')], 'preset_work'),
    );
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      undistracted_profiles: {
        items: {
          default: { v: createDefaultProfile(), t: 10 },
          preset_work: { v: createPresetProfile('work'), t: 100 },
        },
        deleted: {},
      },
    }));
    // Remote device deleted preset_work (tombstone at t=200 > local t=100).
    setGist({
      undistracted_profiles: {
        v: elementSet(
          { default: { v: createDefaultProfile(), t: 10 } },
          { preset_work: 200 },
        ),
        t: 200,
      },
    });

    await syncEngine.pullFromSync();

    const state_ = readLocalProfiles();
    expect(state_.profiles.some((p) => p.id === 'preset_work')).toBe(false);
    expect(state_.activeId).toBe(DEFAULT_PROFILE_ID);
  });
});

// ─── push: element-set format ───────────────────────────────────────────────

describe('pushAll: profiles element-set format', () => {
  it('writes profiles as an element set keyed by profile id', async () => {
    localStorage.setItem(
      'undistracted_profiles',
      profilesWrapper([createDefaultProfile(), createPresetProfile('work')]),
    );

    await syncEngine.pushAll();

    const v = getWritten().keys.undistracted_profiles.v;
    expect(Array.isArray(v)).toBe(false);
    expect(v.items.default).toBeTruthy();
    expect(v.items.preset_work.v.name).toBe('Work');
  });
});
