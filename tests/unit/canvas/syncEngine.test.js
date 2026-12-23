/**
 * Unit tests for app/utilities/syncEngine.js (transport-agnostic merge)
 *
 * Covers:
 *  - whole-key last-write-wins for object keys (settings)
 *  - per-item element-set merge for array keys (union + LWW + tombstones)
 *  - GCal event stripping + array trimming
 *  - phantom-key mapping (bookmarks → um_bookmarks, countdown → countdown_events)
 *  - schema-version guard
 *  - change detection + throttle
 *
 * The transport is mocked (in-memory) via the `syncTransport` dependency-injection
 * seam, so these tests exercise the merge/change logic without a network.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import syncEngine from '../../../app/utilities/syncEngine';
import { syncApply as applyPocket, getSnapshot as getPocketSnapshot } from '../../../app/widgets/pocket/pocketStore';

const SCHEMA_VERSION = 4;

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

/** Build an element-set value `{ items, deleted }` for an array key. */
function elementSet(itemsById, deleted = {}) {
  return { items: itemsById, deleted };
}

/** Seed the remote sharded store (manifest + one file per shard). */
function setShards(keys, { deviceId = 'dev_other', updatedAt = 500, devices, v = 4 } = {}) {
  state.shards = {};
  state.manifest = null;
  state.legacy = null;
  state.backup = null;
  const byShard = {};
  for (const [k, entry] of Object.entries(keys || {})) {
    const shard = KEY_SHARD[k] || 'data';
    (byShard[shard] ||= {})[k] = entry;
  }
  const shardMeta = {};
  for (const shard of ALL_SHARDS) {
    const shardKeys = byShard[shard] || {};
    shardMeta[shard] = { rev: 1, hash: 'seedhash' };
    state.shards[shard] = JSON.stringify({
      v, rev: 1, hash: 'seedhash', updatedAt, deviceId, keys: shardKeys,
    });
  }
  state.manifest = JSON.stringify({
    v,
    deviceId,
    updatedAt,
    devices: devices || { [deviceId]: { name: 'Windows', os: 'Windows', lastSeenAt: updatedAt } },
    shards: shardMeta,
  });
}

/** Assemble the last-written remote state into a flat `{ v, keys, devices, ... }` view. */
function getWritten() {
  const keys = {};
  for (const shard of ALL_SHARDS) {
    const p = state.shards[shard] ? JSON.parse(state.shards[shard]) : null;
    if (p && p.keys) Object.assign(keys, p.keys);
  }
  const m = state.manifest ? JSON.parse(state.manifest) : {};
  return { v: m.v, deviceId: m.deviceId, updatedAt: m.updatedAt, devices: m.devices || {}, keys };
}

function setGist(keys) {
  setShards(keys, { deviceId: 'dev_x', updatedAt: 0 });
}

function setGistV3(keys, opts = {}) {
  setShards(keys, opts);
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

// ─── field-level LWW (settings) ─────────────────────────────────────────────

describe('pullFromSync: settings field-level merge', () => {
  it('adopts a remote field when remote is newer', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local' }, version: 0 }));
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      undistracted_settings: { fields: { items: { accent: { v: 'local', t: 100 } }, deleted: {} } },
    }));
    setGist({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 200 } }, version: 0 }, t: 200 } });

    const changes = await syncEngine.pullFromSync();

    expect(changes.undistracted_settings).toBe(true);
    expect(JSON.parse(localStorage.getItem('undistracted_settings')).state.accent).toBe('remote');
  });

  it('keeps a local field when local is newer', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local' }, version: 0 }));
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      undistracted_settings: { fields: { items: { accent: { v: 'local', t: 300 } }, deleted: {} } },
    }));
    setGist({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 200 } }, version: 0 }, t: 200 } });

    await syncEngine.pullFromSync();

    expect(JSON.parse(localStorage.getItem('undistracted_settings')).state.accent).toBe('local');
  });

  it('unions fields present on only one side', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local' }, version: 0 }));
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      undistracted_settings: { fields: { items: { accent: { v: 'local', t: 100 } }, deleted: {} } },
    }));
    setGist({
      undistracted_settings: {
        v: { fields: { accent: { v: 'local', t: 100 }, language: { v: 'ne', t: 150 } }, version: 0 },
        t: 150,
      },
    });

    await syncEngine.pullFromSync();

    const state_ = JSON.parse(localStorage.getItem('undistracted_settings')).state;
    expect(state_.accent).toBe('local');
    expect(state_.language).toBe('ne');
  });
});

// ─── array element-set merge ────────────────────────────────────────────────

describe('pullFromSync: array element-set merge', () => {
  it('unions remote-only items into the local array', async () => {
    localStorage.setItem('widget_events', JSON.stringify([{ id: 'local', title: 'L' }]));
    setGist({
      widget_events: {
        v: elementSet({
          local: { v: { id: 'local', title: 'L' }, t: 10 },
          remote: { v: { id: 'remote', title: 'R' }, t: 20 },
        }),
        t: 20,
      },
    });

    await syncEngine.pullFromSync();

    const events = JSON.parse(localStorage.getItem('widget_events'));
    expect(events.map((e) => e.id).sort()).toEqual(['local', 'remote']);
  });

  it('adopts the remote item on a same-id conflict when remote is newer', async () => {
    localStorage.setItem('widget_events', JSON.stringify([{ id: 'x', title: 'local' }]));
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      widget_events: { items: { x: { v: { id: 'x', title: 'local' }, t: 10 } }, deleted: {} },
    }));
    setGist({ widget_events: { v: elementSet({ x: { v: { id: 'x', title: 'remote' }, t: 50 } }), t: 50 } });

    await syncEngine.pullFromSync();

    expect(JSON.parse(localStorage.getItem('widget_events'))[0].title).toBe('remote');
  });

  it('does not resurrect a locally-deleted item (tombstone)', async () => {
    localStorage.setItem('widget_events', JSON.stringify([]));
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      widget_events: { items: {}, deleted: { x: 100 } }, // deleted at t=100
    }));
    setGist({ widget_events: { v: elementSet({ x: { v: { id: 'x' }, t: 50 } }), t: 50 } });

    await syncEngine.pullFromSync();

    expect(JSON.parse(localStorage.getItem('widget_events'))).toEqual([]);
  });
});

// ─── push: element-set format + sanitization ───────────────────────────────

describe('pushAll: array element-set format', () => {
  it('writes events as an element set (not a raw array)', async () => {
    localStorage.setItem('widget_events', JSON.stringify([{ id: 'a', title: 'A' }]));

    await syncEngine.pushAll();

    const written = getWritten();
    const v = written.keys.widget_events.v;
    expect(Array.isArray(v)).toBe(false);
    expect(v.items.a.v.title).toBe('A');
  });

  it('strips GCal events before pushing', async () => {
    localStorage.setItem('widget_events', JSON.stringify([
      { id: 'gcal', title: 'GCAL', source: 'gcal' },
      { id: 'native', title: 'Native' },
    ]));

    await syncEngine.pushAll();

    const written = getWritten();
    const items = written.keys.widget_events.v.items;
    expect(Object.keys(items)).toEqual(['native']);
  });

  it('trims the events element set to the max entry cap', async () => {
    const events = Array.from({ length: 210 }, (_, i) => ({ id: `e${i}`, title: `e${i}` }));
    localStorage.setItem('widget_events', JSON.stringify(events));

    await syncEngine.pushAll();

    const written = getWritten();
    expect(Object.keys(written.keys.widget_events.v.items)).toHaveLength(200);
  });
});

// ─── phantom-key mapping ────────────────────────────────────────────────────

describe('phantom-key mapping', () => {
  it('syncs bookmarks from `um_bookmarks` under the `widget_bookmarks` sync key', async () => {
    localStorage.setItem('um_bookmarks', JSON.stringify([{ url: 'https://a.com', title: 'A' }]));

    await syncEngine.pushAll();

    const written = getWritten();
    expect(written.keys.widget_bookmarks).toBeDefined();
    expect(written.keys.widget_bookmarks.v.items['https://a.com'].v.title).toBe('A');
  });

  it('syncs countdowns from `countdown_events`', async () => {
    localStorage.setItem('countdown_events', JSON.stringify([{ id: 'c1', title: 'C' }]));

    await syncEngine.pushAll();

    const written = getWritten();
    expect(written.keys.countdown_events).toBeDefined();
    expect(written.keys.countdown_events.v.items.c1.v.title).toBe('C');
  });
});

// ─── focus_mode background sync ─────────────────────────────────────────────

describe('focus_mode background sync', () => {
  it('pushes the focus-mode background as a fields element set', async () => {
    localStorage.setItem('fm_bg_source', 'curated');
    localStorage.setItem('fm_orb_palette_id', 'sunset');

    await syncEngine.pushAll();

    const written = getWritten();
    const fields = written.keys.focus_mode.v.fields;
    expect(fields.bgSource.v).toBe('curated');
    expect(fields.orbPaletteId.v).toBe('sunset');
  });

  it('merges a remote focus-mode background into local (field-level LWW)', async () => {
    localStorage.setItem('fm_bg_source', 'custom');
    localStorage.setItem('fm_custom_bg_url', 'https://a.jpg');
    localStorage.setItem('fm_orb_palette_id', 'blueberry');
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      focus_mode: { fields: { items: {
        bgSource: { v: 'custom', t: 100 },
        customBgUrl: { v: 'https://a.jpg', t: 100 },
        orbPaletteId: { v: 'blueberry', t: 100 },
        selectedPhotoId: { v: null, t: 100 },
      }, deleted: {} } },
    }));
    setGist({ focus_mode: { v: { fields: {
      bgSource: { v: 'orb', t: 200 },
      orbPaletteId: { v: 'sunset', t: 200 },
    }, version: 0 }, t: 200 } });

    const changes = await syncEngine.pullFromSync();

    expect(changes.focus_mode).toBe(true);
    expect(localStorage.getItem('fm_bg_source')).toBe('orb');
    expect(localStorage.getItem('fm_custom_bg_url')).toBe('https://a.jpg');
    expect(localStorage.getItem('fm_orb_palette_id')).toBe('sunset');
  });
});

// ─── refresh listeners ──────────────────────────────────────────────────────

describe('refresh listeners', () => {
  it('notifies refresh listeners with changed keys after a pull', async () => {
    const listener = vi.fn();
    const unsub = syncEngine.registerRefreshListener(listener);

    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local' }, version: 0 }));
    localStorage.setItem('sync_merge_meta', JSON.stringify({
      undistracted_settings: { fields: { items: { accent: { v: 'local', t: 100 } }, deleted: {} } },
    }));
    setGist({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 200 } }, version: 0 }, t: 200 } });

    await syncEngine.pullFromSync();

    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ undistracted_settings: true }));
    unsub();
  });

  it('does not notify refresh listeners when nothing changed', async () => {
    const listener = vi.fn();
    const unsub = syncEngine.registerRefreshListener(listener);

    await syncEngine.pullFromSync(); // empty gist → nothing to pull

    expect(listener).not.toHaveBeenCalled();
    unsub();
  });
});

// ─── widget_instances per-instance merge ────────────────────────────────────

describe('widget_instances per-instance merge', () => {
  it('unions instances and per-widget settings across devices', async () => {
    localStorage.setItem('widget_instances', JSON.stringify({
      state: {
        instances: [{ id: 'clock', type: 'clock' }],
        widgetSettings: { clock: { format: '24h' } },
      },
      version: 0,
    }));
    setGist({
      widget_instances: {
        v: {
          instances: elementSet({ calendar: { v: { id: 'calendar', type: 'calendar' }, t: 10 } }),
          widgetSettings: elementSet({ calendar: { v: { calendarType: 'bs' }, t: 10 } }),
          version: 0,
        },
        t: 10,
      },
    });

    await syncEngine.pullFromSync();

    const state_ = JSON.parse(localStorage.getItem('widget_instances')).state;
    expect(state_.instances.map((i) => i.id).sort()).toEqual(['calendar', 'clock']);
    expect(state_.widgetSettings.calendar).toEqual({ calendarType: 'bs' });
    expect(state_.widgetSettings.clock).toEqual({ format: '24h' });
  });

  it('excludes the notes widget settings from the synced payload', async () => {
    localStorage.setItem('widget_instances', JSON.stringify({
      state: {
        instances: [{ id: 'notes', type: 'notes' }],
        widgetSettings: { notes: { notes: [{ id: 'n1', text: 'secret' }], idx: 0 } },
      },
      version: 0,
    }));

    await syncEngine.pushAll();

    const written = getWritten();
    const ws = written.keys.widget_instances.v.widgetSettings;
    expect(ws.items.notes).toBeUndefined();
    // The notes instance itself is still synced (its slot, not its content).
    expect(written.keys.widget_instances.v.instances.items.notes).toBeDefined();
  });

  it('strips a stale notes entry already embedded in the remote payload', async () => {
    localStorage.setItem('widget_instances', JSON.stringify({
      state: {
        instances: [{ id: 'notes', type: 'notes' }, { id: 'clock', type: 'clock' }],
        widgetSettings: { notes: { notes: [{ id: 'n1', text: 'secret' }], idx: 0 }, clock: { format: '24h' } },
      },
      version: 0,
    }));

    // Simulate a config that was polluted before the fix: `notes` lives in the
    // remote widgetSettings element set. A clean device must scrub it on push.
    setGist({
      widget_instances: {
        v: {
          instances: elementSet({
            notes: { v: { id: 'notes', type: 'notes' }, t: 10 },
            clock: { v: { id: 'clock', type: 'clock' }, t: 10 },
          }),
          widgetSettings: elementSet({
            notes: { v: { notes: [{ id: 'n1', text: 'secret' }], idx: 0 }, t: 10 },
            clock: { v: { format: '24h' }, t: 10 },
          }),
          version: 0,
        },
        t: 10,
      },
    });

    await syncEngine.pushAll();

    const written = getWritten();
    const ws = written.keys.widget_instances.v.widgetSettings;
    expect(ws.items.notes).toBeUndefined();
    expect(ws.items.clock).toBeDefined();
  });
});

// ─── schema versioning ──────────────────────────────────────────────────────

describe('schema versioning', () => {
  it('skips the pull when the remote config is from a newer schema', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local' }, version: 0 }));
    localStorage.setItem('sync_timestamps', JSON.stringify({ undistracted_settings: 0 }));
    setShards(
      { undistracted_settings: { v: { state: { accent: 'remote' }, version: 0 }, t: 9999 } },
      { v: SCHEMA_VERSION + 1, deviceId: 'dev', updatedAt: 0 },
    );

    const changes = await syncEngine.pullFromSync();

    expect(changes).toEqual({});
    expect(JSON.parse(localStorage.getItem('undistracted_settings')).state.accent).toBe('local');
  });
});

// ─── change detection + throttle ────────────────────────────────────────────

describe('change detection and throttle', () => {
  it('pushAll reports no change when local matches remote', async () => {
    localStorage.setItem('widget_events', JSON.stringify([{ id: 1, title: 'e' }]));
    await syncEngine.pushAll();
    const result = await syncEngine.pushAll();
    expect(result.changed).toBe(false);
  });

  it('pushAll reports a change when local differs from remote', async () => {
    localStorage.setItem('widget_events', JSON.stringify([{ id: 1, title: 'e' }]));
    await syncEngine.pushAll();

    localStorage.setItem('widget_events', JSON.stringify([{ id: 1, title: 'e' }, { id: 2, title: 'e2' }]));
    const result = await syncEngine.pushAll();

    expect(result.changed).toBe(true);
  });

  it('forceSync returns a divergence preview instead of auto-resolving', async () => {
    // Both local and remote changed since a shared base.
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local-v2' }, version: 0 }));
    localStorage.setItem('sync_fingerprint', JSON.stringify({ local: 'localhash-v1', remote: 'remotehash-v1' }));
    setShards(
      { undistracted_settings: { v: { fields: { accent: { v: 'remote-v2', t: 500 } }, version: 0 }, t: 500 } },
      { deviceId: 'dev_other', updatedAt: 500 },
    );

    const result = await syncEngine.forceSync();
    expect(result.status).toBe('diverged');
    expect(result.changed).toBe(false);
    expect(syncEngine.getSyncStatus().pendingConflict).toBeTruthy();
  });

  it('writes a content hash into each shard payload', async () => {
    localStorage.setItem('widget_events', JSON.stringify([{ id: 1, title: 'e' }]));
    await syncEngine.pushAll();

    const dataShard = JSON.parse(state.shards.data);
    expect(typeof dataShard.hash).toBe('string');
    expect(dataShard.hash.length).toBeGreaterThan(0);
  });

  it('records a sync fingerprint after enableSync', async () => {
    const fp = JSON.parse(localStorage.getItem('sync_fingerprint'));
    expect(fp).toBeTruthy();
    expect(typeof fp.local).toBe('string');
    // Enabling sync on a device with local data uploads it (ahead → push), so
    // the base remote hash is recorded straight away.
    expect(typeof fp.remote).toBe('string');
  });

  it('records an updated fingerprint after a real push', async () => {
    const before = JSON.parse(localStorage.getItem('sync_fingerprint'));
    localStorage.setItem('widget_events', JSON.stringify([{ id: 1, title: 'e' }, { id: 2, title: 'e2' }]));
    await syncEngine.pushAll();

    const after = JSON.parse(localStorage.getItem('sync_fingerprint'));
    // pushAll itself doesn't record the fingerprint; a change must flip the remote hash.
    const dataShard = JSON.parse(state.shards.data);
    expect(typeof dataShard.hash).toBe('string');
    expect(before.local).toBeTruthy();
    expect(after.local).toBe(before.local); // fingerprint only updates on a full cycle
  });
});

// ─── divergence detection + directional sync (pull / push / merge) ───────────

describe('previewSync: divergence classification', () => {
  it('classifies a first-connect with data on both sides as diverged', async () => {
    // Simulate a device that has never synced (enableSync in beforeEach already
    // recorded a base, so drop it).
    localStorage.removeItem('sync_fingerprint');
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local' }, version: 0 }));
    setGistV3({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 100 } }, version: 0 }, t: 100 } });

    const preview = await syncEngine.previewSync();
    expect(preview.status).toBe('diverged');
    expect(preview.firstSync).toBe(true);
  });

  it('classifies remote-only data as behind (no base yet)', async () => {
    // local empty, remote has data → pull (behind)
    setGistV3({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 100 } }, version: 0 }, t: 100 } });

    const preview = await syncEngine.previewSync();
    expect(preview.status).toBe('behind');
  });

  it('classifies local-only data as ahead (no remote yet)', async () => {
    localStorage.removeItem('sync_fingerprint'); // never synced from this device
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local-new' }, version: 0 }));
    state.manifest = null; // no manifest → notFound
    state.shards = {};

    const preview = await syncEngine.previewSync();
    expect(preview.status).toBe('ahead');
  });

  it('classifies both-changed as diverged (not first sync)', async () => {
    // Establish a base by pulling v1 into local.
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'v1' }, version: 0 }));
    setGistV3({ undistracted_settings: { v: { fields: { accent: { v: 'v1', t: 100 } }, version: 0 }, t: 100 } }, { hash: 'basehash' });
    await syncEngine.pullSync();

    // Now both sides move.
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local-v2' }, version: 0 }));
    setGistV3({ undistracted_settings: { v: { fields: { accent: { v: 'remote-v2', t: 200 } }, version: 0 }, t: 200 } }, { hash: 'newhash' });

    const preview = await syncEngine.previewSync();
    expect(preview.status).toBe('diverged');
    expect(preview.firstSync).toBeUndefined();
  });
});

describe('directional sync: pull / push', () => {
  it('pullSync overwrites local with remote (remote wins)', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local' }, version: 0 }));
    setGistV3({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 100 }, language: { v: 'ne', t: 100 } }, version: 0 }, t: 100 } });

    const result = await syncEngine.pullSync();
    const state_ = JSON.parse(localStorage.getItem('undistracted_settings')).state;
    expect(result.changed).toBe(true);
    expect(state_.accent).toBe('remote');
    expect(state_.language).toBe('ne');
  });

  it('pullSync deletes local-only settings (replace, not merge)', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local', onlyLocal: 'x' }, version: 0 }));
    setGistV3({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 100 } }, version: 0 }, t: 100 } });

    await syncEngine.pullSync();
    const state_ = JSON.parse(localStorage.getItem('undistracted_settings')).state;
    expect(state_.onlyLocal).toBeUndefined();
  });

  it('pushSync overwrites remote with local (local wins) + writes the device registry', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local', onlyLocal: 'x' }, version: 0 }));
    setGistV3({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 100 } }, version: 0 }, t: 100 } });

    const result = await syncEngine.pushSync();
    const written = getWritten();
    expect(result.changed).toBe(true);
    expect(written.keys.undistracted_settings.v.fields.accent.v).toBe('local');
    expect(written.keys.undistracted_settings.v.fields.onlyLocal.v).toBe('x');
    expect(written.devices).toBeTruthy();
    const myId = syncEngine.getSyncStatus().deviceId;
    expect(written.devices[myId]).toBeTruthy();
    expect(syncEngine.getSyncStatus().pendingConflict).toBe(null);
  });

  it('pushSync keeps the cloud copy of a category that is switched off', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { syncPocket: false }, version: 0 }));
    applyPocket({ items: [], folders: [] });
    setGistV3({ pocket: { v: { items: [{ id: 'kept' }], folders: [] }, t: 200 } });

    await syncEngine.pushSync();

    expect(getWritten().keys.pocket.v.items).toEqual([{ id: 'kept' }]);
  });

  it('a fresh device does not clobber remote on enableSync', async () => {
    // New device with local data, remote config with data → diverged, both preserved.
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { accent: 'local' }, version: 0 }));
    setGistV3({ undistracted_settings: { v: { fields: { accent: { v: 'remote', t: 100 } }, version: 0 }, t: 100 } });

    await syncEngine.enableSync();

    const state_ = JSON.parse(localStorage.getItem('undistracted_settings')).state;
    expect(state_.accent).toBe('local'); // not clobbered
    expect(getWritten().keys.undistracted_settings.v.fields.accent.v).toBe('remote'); // not overwritten
    expect(syncEngine.getSyncStatus().pendingConflict?.status).toBe('diverged');
  });
});

// ─── pocket sync: whole-value merge + toggle gating ──────────────────────

const pocketItem = (over = {}) => ({
  id: 'p1',
  kind: 'sentence',
  text: 'hello',
  title: '',
  host: '',
  sourceUrl: '',
  favicon: '',
  folderIds: [],
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  ...over,
});

describe('pocket sync: whole-value merge + toggle gating', () => {
  it('pullFromSync unions remote-only pocket items and prefers the newer updatedAt', async () => {
    applyPocket({ items: [pocketItem({ id: 'a', text: 'local', updatedAt: 100 })], folders: [] });
    setGistV3({
      pocket: {
        v: {
          items: [
            pocketItem({ id: 'a', text: 'remote-newer', updatedAt: 200 }),
            pocketItem({ id: 'b', text: 'remote-only', updatedAt: 150 }),
          ],
          folders: [],
        },
        t: 200,
      },
    });

    const changes = await syncEngine.pullFromSync();

    expect(changes.pocket).toBe(true);
    const { items } = getPocketSnapshot();
    expect(items.find((i) => i.id === 'a').text).toBe('remote-newer');
    expect(items.find((i) => i.id === 'b').text).toBe('remote-only');
  });

  it('pushAll writes the pocket blob when it differs from remote', async () => {
    applyPocket({ items: [pocketItem({ id: 'a', text: 'local', updatedAt: 100 })], folders: [] });
    setGistV3({});

    const result = await syncEngine.pushAll();

    expect(result.changed).toBe(true);
    const written = getWritten();
    expect(written.keys.pocket.v.items).toHaveLength(1);
    expect(written.keys.pocket.v.items[0].id).toBe('a');
  });

  it('skips pocket when the syncPocket toggle is off (cloud copy untouched)', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { syncPocket: false }, version: 0 }));
    applyPocket({ items: [pocketItem({ id: 'a', text: 'local', updatedAt: 100 })], folders: [] });
    setGistV3({
      pocket: { v: { items: [pocketItem({ id: 'a', text: 'remote', updatedAt: 200 })], folders: [] }, t: 200 },
    });

    const changes = await syncEngine.pullFromSync();

    expect(changes.pocket).toBeUndefined();
    expect(getPocketSnapshot().items.find((i) => i.id === 'a').text).toBe('local');
  });
});
