/**
 * Cross-device Sync Engine: transport-agnostic (Google Drive backend)
 *
 * Syncs settings, widget instances, events and bookmarks across devices via a
 * single config file in the transport (Google Drive appDataFolder). Last-write-wins
 * with per-key timestamps. The config file holds one JSON payload whose shape is:
 *
 *   { v: 1, deviceId, updatedAt, keys: { <localKey>: { v, t } } }
 *
 * Architecture:
 *   - Each syncable local key is stored as { v: <value>, t: <epochMs> } inside
 *     the config's `keys` map.
 *   - On load (enableSync): read the config, merge into local (newer wins), then
 *     push local back (local wins where newer).
 *   - Sync is NOT continuous. Auto-sync runs once a day (24h) plus a throttled
 *     pull on focus, and users can trigger a manual "Sync now". A 5-minute
 *     throttle, shared by all tabs, blocks rapid/continuous syncing. Changes
 *     are accumulated and pushed on the next sync window.
 *   - Writes are serialized through a promise queue to avoid races.
 *   - The transport is injected via `syncTransport` (dependency-injection seam) -
 *     this engine never talks to a concrete service directly.
 *
 * What syncs:
 *   - Settings (undistracted_settings)
 *   - Widget instances + per-widget settings (widget_instances)
 *   - Events (widget_events): native only, GCal events are stripped
 *   - Bookmarks (widget_bookmarks)
 *   - Countdown pinned (countdown_pinned)
 *   - Focus Mode background (focus_mode): source, custom URL, orb palette,
 *     selected photo (aggregated from the `fm_*` keys)
 *   - Notes index (notes_index): note_id → file metadata; the note *content*
 *     itself is NOT synced here (it lives in per-note files managed by
 *     `notesSync.js`).
 *   - Profiles (undistracted_profiles): profile *definitions* merge per-id;
 *     the active profile id is device-local and never syncs.
 *
 * What does NOT sync:
 *   - Notes content (widgetSettings.notes): stripped from widget_instances and
 *     synced separately via per-note files.
 *   - The active profile id (device-local in chrome.storage.local).
 *   - Pomodoro history, per-instance pomodoro timers
 *   - Weather cache, curated photos, RSS items, location state, auth tokens,
 *     Spotify tokens, GCal cache, expense data
 */

import { STORAGE_KEYS } from '../constants/storageKeys';
import { isExtension } from './isExtension';
import { syncTransport, SYNC_SCHEMA_VERSION } from './syncTransport';
import {
  itemKey,
  deepEqual,
  arrayToElementSet,
  mergeElementSets,
  elementSetToArray,
  mapToElementSet,
  elementSetToObject,
} from './syncMerge';
import { readFocusModeState, writeFocusModeState } from './focusModeState';
import { getSnapshot as getPocketSnapshot, syncApply as applyPocketSync } from '../widgets/pocket/pocketStore';
import { mergeStates as mergePocketStates } from '../widgets/pocket/utils';
import { createDefaultProfile, DEFAULT_PROFILE_ID } from '../profiles/defaults';

// ── Constants ─────────────────────────────────────────────────────────────────

const DAILY_INTERVAL_MS = 24 * 60 * 60 * 1000; // auto-sync once a day
const SYNC_THROTTLE_MS = 5 * 60 * 1000; // block continuous sync: min 5 min between auto-syncs
const DRIVE_UNREADABLE = 'Google Drive could not be read';

/** Max entries per array-type key when syncing (oldest trimmed first). */
const MAX_SYNC_ENTRIES = {
  'widget_events': 200,
  'widget_bookmarks': 100,
  'countdown_events': 50,
};

/**
 * syncKey → localStorage key. The sync key names the entry inside the sync file's
 * `keys` map; the storage key is where the value lives locally. Fixes the
 * phantom-key bug: bookmarks live in `um_bookmarks`, countdowns in
 * `countdown_events`: not the old `widget_bookmarks`/`countdown_pinned`.
 */
const SYNC_MAP = {
  'undistracted_settings': 'undistracted_settings',
  'widget_instances': 'widget_instances',
  'widget_events': STORAGE_KEYS.EVENTS,
  'widget_bookmarks': STORAGE_KEYS.BOOKMARKS,
  'countdown_events': STORAGE_KEYS.COUNTDOWN_EVENTS,
  'notes_index': STORAGE_KEYS.NOTES_INDEX,
  'focus_mode': 'focus_mode',
  'pocket': 'pocket',
  'undistracted_profiles': STORAGE_KEYS.PROFILES,
};
const SYNC_KEYS = Object.keys(SYNC_MAP);

/** Array keys merge per-item (element set) instead of whole-value replace. */
const ARRAY_KEYS = new Set(['widget_events', 'widget_bookmarks', 'countdown_events']);

/**
 * Sharded schema v4: the single config file is split into one manifest plus one
 * shard per data domain, so a changed shard uploads on its own and unrelated
 * domains never conflict. This is the one-place list of shard names used by the
 * transport's per-shard files, `readRemote`/`writeRemote`, and the v3→v4
 * migration. `profiles` is reserved (empty) for P1-07.
 *
 * @since 4.8.0
 */
const SHARDS = ['settings', 'layout', 'data', 'focus', 'pocket', 'profiles'];

/**
 * syncKey → shard name. Every key the engine pushes belongs to exactly one
 * shard. `data` holds the id-merged collections (events, bookmarks, countdowns)
 * plus the notes index; `profiles` has no key yet (P1-07 wires the profiles
 * store here).
 *
 * @since 4.8.0
 */
const SHARD_OF = {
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

/**
 * Split a flat `keys` object into per-shard maps. Unknown keys are dropped
 * (forward-compatible: a v3 client never wrote keys outside SYNC_MAP).
 *
 * @since 4.8.0
 */
const splitKeysToShards = (keys) => {
  const out = {};
  for (const shard of SHARDS) out[shard] = {};
  for (const [k, entry] of Object.entries(keys || {})) {
    const shard = SHARD_OF[k];
    if (shard) out[shard][k] = entry;
  }
  return out;
};

/**
 * Assemble a flat `keys` object from per-shard payloads (the reverse of
 * `splitKeysToShards`). Reads the actual shard payloads, never the manifest, so
 * the shard always wins when the manifest disagrees.
 *
 * @since 4.8.0
 */
const assembleKeys = (shardPayloads) => {
  const keys = {};
  for (const shard of SHARDS) {
    const p = shardPayloads[shard];
    if (p && p.keys && typeof p.keys === 'object') Object.assign(keys, p.keys);
  }
  return keys;
};

/** localStorage key holding per-key merge metadata (element/field sets). */
const MERGE_META_KEY = 'sync_merge_meta';

/**
 * Read a per-category sync toggle from the settings store (default on). The
 * settings store persists to localStorage under `undistracted_settings` as
 * `{ state: { ... } }`, so a category is disabled only when explicitly `false`.
 */
const readSyncCategory = (category) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || 'null');
    return parsed?.state?.[category] !== false;
  } catch {
    return true;
  }
};

/**
 * Sync keys currently active. `notes_index` and `pocket` can be toggled off
 * from Settings → Data; when off, they are skipped so the cloud copy is left
 * untouched (non-destructive) rather than overwritten.
 */
const activeSyncKeys = () => SYNC_KEYS.filter((k) => {
  if (k === 'notes_index' && !readSyncCategory('syncNotes')) return false;
  if (k === 'pocket' && !readSyncCategory('syncPocket')) return false;
  return true;
});

// ── State ─────────────────────────────────────────────────────────────────────

let enabled = false;
let deviceId = '';
let lastSyncAt = null;
let lastError = null;
let lastAutoSyncAt = 0;
let lastMergeCount = 0; // number of keys merged from remote on the last pull
let lastRemoteHash = null; // content hash of the last sync file payload read/written
let lastRemoteSignature = null; // Drive's checksums for the files that hash came from
let shardRevs = {}; // { [shardName]: lastKnownRev } for monotonic per-shard revisions
let pendingConflict = null; // divergence preview awaiting a user pull/push/merge choice
let pollTimer = null;
let pollCleanup = null;
let writeQueue = Promise.resolve();
let onChangeCallbacks = new Set(); // external listeners for UI updates
let syncHooks = new Set(); // post-sync hooks (e.g. notesSync.syncNotes)
let refreshListeners = new Set(); // downstream state-store rehydrators

/** Record the latest sync error and notify listeners (so UI can show guidance). */
const reportError = (message) => {
  lastError = message;
  onChangeCallbacks.forEach((cb) => {
    try { cb('_error', message); } catch { /* ignore */ }
  });
};

/** Clear the last error and notify listeners. */
const clearError = () => {
  if (!lastError) return;
  lastError = null;
  onChangeCallbacks.forEach((cb) => {
    try { cb('_error', null); } catch { /* ignore */ }
  });
};

/** Generate a short random device ID for metadata tracking. */
const generateDeviceId = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return 'dev_' + buf[0].toString(36) + '_' + Date.now().toString(36);
};

// ── Device identity (registry) ────────────────────────────────────────────────
//
// Each device persists a stable id + friendly name/os. The sync file's `devices` map
// keys on the id so multiple devices can coexist without one clobbering the
// other's identity. `lastSeenAt` is the last time that device pushed.

const DEVICE_INFO_KEY = 'sync_device_info';

/** Detect a friendly OS label for the device registry. */
const detectDeviceInfo = () => {
  try {
    const ua = navigator.userAgent || '';
    const plat = navigator.userAgentData?.platform || navigator.platform || '';
    const s = `${plat} ${ua}`;
    if (/Windows|Win32|Win64/i.test(s)) return { os: 'Windows', name: 'Windows' };
    if (/Mac|Macintosh/i.test(s)) return { os: 'macOS', name: 'Mac' };
    if (/Android/i.test(s)) return { os: 'Android', name: 'Android' };
    if (/iPhone|iPad|iOS/i.test(s)) return { os: 'iOS', name: 'iOS' };
    if (/Linux/i.test(s)) return { os: 'Linux', name: 'Linux' };
  } catch {
    /* ignore */
  }
  return { os: 'Unknown', name: 'This device' };
};

/** Get (and cache) this device's registry metadata. */
const getDeviceInfo = () => {
  try {
    const cached = JSON.parse(localStorage.getItem(DEVICE_INFO_KEY) || 'null');
    if (cached && typeof cached === 'object' && cached.os) return cached;
  } catch {
    /* ignore */
  }
  const info = detectDeviceInfo();
  try {
    localStorage.setItem(DEVICE_INFO_KEY, JSON.stringify(info));
  } catch {
    /* ignore */
  }
  return info;
};

/** Build this device's registry entry (stamped now). */
const myDeviceEntry = () => {
  const { name, os } = getDeviceInfo();
  return { name, os, lastSeenAt: now() };
};

/** Merge this device's entry into a remote registry (preserving other devices). */
const mergedDevices = (remote) => ({
  ...(remote?.devices || {}),
  [deviceId]: myDeviceEntry(),
});

/** Get current epoch ms timestamp. */
/**
 * Strictly-increasing timestamp source for merge metadata.
 *
 * Element-set merges resolve last-write-wins by timestamp and prefer the remote
 * side on an exact tie. Two writes inside the same millisecond (e.g. the first
 * sync pushing the defaults, then the user changing a field) would therefore
 * let the freshly-synced remote value shadow the newer local edit. Bumping the
 * stamp guarantees a local change always beats everything this device has
 * already written.
 */
let _lastStamp = 0;
const now = () => {
  const t = Date.now();
  _lastStamp = t > _lastStamp ? t : _lastStamp + 1;
  return _lastStamp;
};

/** Read a value from localStorage safely. */
const readLocal = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

/** Write a value to localStorage safely. */
const writeLocal = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

// ── Sync timestamps (separate map, doesn't pollute Zustand state) ─────────────

const TS_KEY = 'sync_timestamps';

/** Set the sync timestamp for a local key. */
const setLocalTs = (localKey, ts) => {
  try {
    const map = JSON.parse(localStorage.getItem(TS_KEY) || '{}');
    map[localKey] = ts;
    localStorage.setItem(TS_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
};

// ── Local sync schema version (version the local side too) ───────────────────

const SYNC_VERSION_KEY = 'sync_version';

/** Read the local sync schema version (defaults to 0 = never synced). */
const getLocalSyncVersion = () => {
  try {
    const v = parseInt(localStorage.getItem(SYNC_VERSION_KEY) || '0', 10);
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
};

/**
 * Migrate local sync state from an older schema version to the current one.
 * Called once on enableSync when the stored version is behind SYNC_SCHEMA_VERSION.
 *
 * v4 (this task): reads the legacy single-file config (`undistracted-me-sync.json`),
 * splits its `keys` into shards, writes the shards + manifest, preserves the old
 * payload under `.v3.bak`, then overwrites the legacy filename with a stub
 * `{ v: 4, upgradeRequired: true }` so a pre-4.8 client hits the "newer version"
 * guard instead of clobbering. Skips when there is nothing to migrate or another
 * device already migrated (a manifest exists).
 *
 * @since 4.8.0 (async; previously a sync no-op)
 */
const migrateSync = async (fromVersion) => {
  if (fromVersion >= SYNC_SCHEMA_VERSION) return;

  // Throwing leaves the stored version alone, so the next enable tries again.
  const legacy = await syncTransport.readConfig();
  if (legacy == null) throw new Error(DRIVE_UNREADABLE);
  if (legacy.notFound) return;
  if (legacy.upgradeRequired === true) return; // another device already migrated
  if (typeof legacy.v === 'number' && legacy.v >= SYNC_SCHEMA_VERSION) return;

  // A manifest already exists: another device migrated. Leave the legacy file alone.
  const manifest = await syncTransport.readManifest();
  if (manifest == null) throw new Error(DRIVE_UNREADABLE);
  if (!manifest.notFound) return;

  // Split the legacy keys into shards and write each (self-describing).
  const shards = splitKeysToShards(legacy.keys || {});
  const ts = now();
  const shardMeta = {};
  for (const name of SHARDS) {
    const keys = shards[name] || {};
    const hash = hashValue(keys);
    const rev = 1;
    shardRevs[name] = rev;
    shardMeta[name] = { rev, hash };
    await syncTransport.writeShard(name, {
      v: SYNC_SCHEMA_VERSION,
      rev,
      hash,
      updatedAt: typeof legacy.updatedAt === 'number' ? legacy.updatedAt : ts,
      deviceId: typeof legacy.deviceId === 'string' ? legacy.deviceId : deviceId,
      keys,
    });
  }

  // Write the manifest (advisory summary + device registry).
  const registry = legacy.devices && typeof legacy.devices === 'object'
    ? legacy.devices
    : { [deviceId]: myDeviceEntry() };
  await syncTransport.writeManifest({
    v: SYNC_SCHEMA_VERSION,
    deviceId: typeof legacy.deviceId === 'string' ? legacy.deviceId : deviceId,
    updatedAt: ts,
    devices: registry,
    shards: shardMeta,
  });

  // Preserve the old payload for rollback, then poison the legacy filename.
  await syncTransport.writeConfigBackup(legacy);
  await syncTransport.writeConfig({ v: SYNC_SCHEMA_VERSION, upgradeRequired: true });

  lastRemoteHash = hashValue(legacy.keys || {});
};

/** Persist the current local sync schema version. */
const setLocalSyncVersion = () => {
  try {
    localStorage.setItem(SYNC_VERSION_KEY, String(SYNC_SCHEMA_VERSION));
  } catch {
    /* ignore */
  }
};

// ── Content hash (change detection) ───────────────────────────────────────────

/**
 * Stable stringify with sorted object keys. Produces a deterministic string for
 * any JSON value regardless of key insertion order, so the same logical config
 * hashes identically across devices and runs.
 */
const stableStringify = (value) => {
  if (Array.isArray(value)) {
    return '[' + value.map(stableStringify).join(',') + ']';
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
};

/** djb2 hash → 8-char hex. Fast + deterministic; for change detection only. */
const hashString = (str) => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
};

/** Content hash of an arbitrary JSON value (sorted-key canonical). */
const hashValue = (value) => hashString(stableStringify(value));

/** localStorage key holding the last-synced fingerprint { local, remote, files }. */
const FINGERPRINT_KEY = 'sync_fingerprint';

const readFingerprint = () => {
  try {
    const f = JSON.parse(localStorage.getItem(FINGERPRINT_KEY) || '{}');
    return { local: f.local ?? null, remote: f.remote ?? null, files: f.files ?? null };
  } catch {
    return { local: null, remote: null, files: null };
  }
};

const writeFingerprint = (local, remote, files) => {
  try {
    localStorage.setItem(FINGERPRINT_KEY, JSON.stringify({ local, remote, files }));
  } catch {
    /* ignore */
  }
};

/**
 * Read a syncable value for a local key. Most keys read straight from their
 * storage key; `focus_mode` is a virtual key that aggregates the individual
 * `fm_*` localStorage keys (see focusModeState.js).
 */
const readLocalForKey = (localKey) => {
  if (localKey === 'focus_mode') return readFocusModeState();
  if (localKey === 'pocket') return readPocketState();
  if (localKey === 'undistracted_profiles') return readProfilesState();
  return readLocal(SYNC_MAP[localKey]);
};

/** Read the syncable pocket state ({ items, folders }) from the pocket store. */
const readPocketState = () => {
  const { items, folders } = getPocketSnapshot();
  if ((!items || items.length === 0) && (!folders || folders.length === 0)) return null;
  return { items: items || [], folders: folders || [] };
};

/**
 * Read the syncable profile definitions (the bare `profiles` array) from the
 * zustand profiles wrapper `{ state: { profiles, activeId }, version }`. The
 * `activeId` is device-local and never enters the sync path.
 *
 * @since 4.9.0
 */
const readProfilesState = () => {
  const raw = readLocal(STORAGE_KEYS.PROFILES);
  if (raw && typeof raw === 'object' && Array.isArray(raw.state?.profiles)) {
    return raw.state.profiles;
  }
  return [];
};

/**
 * Persist profile definitions back into the zustand wrapper, preserving the
 * device-local `activeId` (falling back to Default when the active profile was
 * merged away) and the wrapper `version`.
 *
 * @since 4.9.0
 */
const writeProfilesState = (profiles) => {
  const raw = readLocal(STORAGE_KEYS.PROFILES);
  const rawActiveId = raw && typeof raw === 'object' ? raw.state?.activeId : undefined;
  const activeId =
    typeof rawActiveId === 'string' && profiles.some((p) => p.id === rawActiveId)
      ? rawActiveId
      : DEFAULT_PROFILE_ID;
  const version =
    raw && typeof raw === 'object' && typeof raw.version !== 'undefined'
      ? raw.version
      : 1;
  writeLocal(STORAGE_KEYS.PROFILES, { state: { profiles, activeId }, version });
};

/**
 * Content hash of the *local* syncable state (all sync keys, raw values). This
 * is only compared against itself over time: it detects "did anything change
 * locally since the last sync" without needing the wire format.
 */
const hashLocalState = () => {
  const parts = [];
  for (const localKey of activeSyncKeys()) {
    const raw = readLocalForKey(localKey);
    parts.push(localKey + ':' + (raw === null || raw === undefined ? '∅' : hashValue(raw)));
  }
  return hashString(parts.join('|'));
};

/** Snapshot the local + remote content hashes after a completed sync cycle. */
const recordFingerprint = () => {
  writeFingerprint(hashLocalState(), lastRemoteHash, lastRemoteSignature);
};

/**
 * True when neither the local state nor the remote sync file has changed since the
 * last sync: i.e. there is nothing to pull or push. Both hashes must be known
 * (non-null); a null remote hash (sync file missing/corrupt) forces a real sync.
 */
const isSyncClean = () => {
  if (lastRemoteHash == null) return false;
  const fp = readFingerprint();
  if (fp.remote == null || fp.remote !== lastRemoteHash) return false;
  return hashLocalState() === fp.local;
};

// ── Sync transport ────────────────────────────────────────────────────────────

/**
 * Read the remote sync state via the transport (v4: manifest + shards).
 * Returns { notFound: true } when no manifest exists, or
 * { v, keys, hash, deviceId, updatedAt, devices } on success.
 *
 * Throws when anything cannot be read. A failed read must never pass for "no
 * backup yet", or the caller overwrites the cloud copy with what it has.
 *
 * The manifest is advisory: `keys` are assembled from the shards themselves, so
 * a shard always wins when the manifest disagrees with it.
 */
const readRemote = async () => {
  lastRemoteHash = null; // stays unknown unless the whole read works
  lastRemoteSignature = null;
  // Listed before reading, so a write that lands in between shows up next time.
  const signature = (await syncTransport.remoteSignature?.()) ?? null;
  const manifest = await syncTransport.readManifest();
  if (manifest == null) throw new Error(DRIVE_UNREADABLE);
  if (manifest.notFound) return { notFound: true };

  const shardPayloads = {};
  const shards = await Promise.all(SHARDS.map((name) => syncTransport.readShard(name)));
  for (const [i, name] of SHARDS.entries()) {
    const shard = shards[i];
    if (shard == null) throw new Error(DRIVE_UNREADABLE);
    if (!shard.notFound) {
      shardPayloads[name] = shard;
      if (typeof shard.rev === 'number') {
        shardRevs[name] = Math.max(shardRevs[name] ?? 0, shard.rev);
      }
    }
  }

  const parsed = manifest || {};
  const keys = assembleKeys(shardPayloads);
  const hash = hashValue(keys);
  lastRemoteHash = hash;
  lastRemoteSignature = signature;
  return {
    v: typeof parsed.v === 'number' ? parsed.v : SYNC_SCHEMA_VERSION,
    keys,
    hash,
    deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : null,
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : null,
    devices: parsed.devices && typeof parsed.devices === 'object' ? parsed.devices : {},
  };
};

/**
 * Create-or-update the remote sync state with the given `keys` object.
 *
 * Splits `keys` into shards and writes each (self-describing with `rev`, `hash`,
 * `updatedAt`, `deviceId`), then writes the advisory manifest. All shards are
 * written on every push for now; dirty-shard push scheduling is a later task
 * (S2-04).
 *
 * @param {object} keys    the sync keys payload
 * @param {object} [devices] the device registry (defaults to just this device)
 */
const writeRemote = async (keys, devices) => {
  if (!syncTransport.isConnected()) throw new Error('Not connected to Google Drive');

  const registry = devices && typeof devices === 'object'
    ? devices
    : { [deviceId]: myDeviceEntry() };
  const ts = now();
  const shards = splitKeysToShards(keys);
  const shardMeta = {};
  lastRemoteSignature = null; // not known again until the next full read

  for (const name of SHARDS) {
    const shardKeys = shards[name] || {};
    const hash = hashValue(shardKeys);
    const rev = (shardRevs[name] ?? 0) + 1;
    shardRevs[name] = rev;
    shardMeta[name] = { rev, hash };
    await syncTransport.writeShard(name, {
      v: SYNC_SCHEMA_VERSION,
      rev,
      hash,
      updatedAt: ts,
      deviceId,
      keys: shardKeys,
    });
  }

  await syncTransport.writeManifest({
    v: SYNC_SCHEMA_VERSION,
    deviceId,
    updatedAt: ts,
    devices: registry,
    shards: shardMeta,
  });

  lastRemoteHash = hashValue(keys);
};

// ── Event dispatch for hooks ──────────────────────────────────────────────────

/**
 * Dispatch a window event so hooks (useEvents, sharedBookmarks, the countdown
 * widget, FocusMode) pick up changes that were written to localStorage by the
 * sync engine. The event name is keyed by the *sync* key, not the storage key.
 */
const SYNC_HOOK_EVENTS = {
  'widget_events': 'widget_events_changed',
  'widget_bookmarks': 'um_bookmarks_changed',
  'countdown_events': 'countdown_events_changed',
  'focus_mode': 'focus_mode_changed',
};

const notifyHooks = (localKey) => {
  const event = SYNC_HOOK_EVENTS[localKey];
  if (!event) return;
  try {
    globalThis.dispatchEvent(new Event(event));
  } catch {
    /* ignore */
  }
};

// ── Merge metadata (per-key last-synced element/field sets) ──────────────────

/** Read the last-synced merge metadata for a key (or null when absent). */
const readMeta = (localKey) => {
  try {
    const map = JSON.parse(localStorage.getItem(MERGE_META_KEY) || '{}');
    const meta = map[localKey];
    return meta && typeof meta === 'object' ? meta : null;
  } catch {
    return null;
  }
};

/** Persist the last-synced merge metadata for a key. */
const writeMeta = (localKey, meta) => {
  try {
    const map = JSON.parse(localStorage.getItem(MERGE_META_KEY) || '{}');
    map[localKey] = meta;
    localStorage.setItem(MERGE_META_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
};

/**
 * Normalize an on-wire array value into an element set. Handles the legacy
 * array format (all items share the outer timestamp) and the new
 * `{ items, deleted }` format.
 */
const normalizeElementSet = (v, outerT) => {
  if (v && typeof v === 'object' && !Array.isArray(v) && ('items' in v || 'deleted' in v)) {
    return { items: v.items || {}, deleted: v.deleted || {} };
  }
  if (Array.isArray(v)) {
    const items = {};
    for (const item of v) {
      const id = itemKey(item);
      if (id) items[id] = { v: item, t: outerT || 0 };
    }
    return { items, deleted: {} };
  }
  return { items: {}, deleted: {} };
};

/** Trim an element set to the newest `maxEntries` items. */
const trimElementSet = (set, maxEntries) => {
  if (!maxEntries) return set;
  const items = set.items || {};
  const ids = Object.keys(items);
  if (ids.length <= maxEntries) return set;
  ids.sort((a, b) => (items[b].t ?? 0) - (items[a].t ?? 0));
  const keep = new Set(ids.slice(0, maxEntries));
  const trimmed = {};
  for (const id of ids) if (keep.has(id)) trimmed[id] = items[id];
  return { items: trimmed, deleted: set.deleted || {} };
};

/**
 * Strip Google Calendar events from an events array.
 * GCal events have a `calendarId` field or `source === 'gcal'`: they're
 * auto-populated on sign-in, so syncing them is redundant.
 */
const stripGcalEvents = (events) => {
  if (!Array.isArray(events)) return events;
  return events.filter(
    (e) => !e?.calendarId && e?.source !== 'gcal' && !e?.gcalEventId,
  );
};

/** Apply per-key preprocessing to a local array before merging. */
const preprocessArray = (localKey, array) => {
  if (localKey === 'widget_events') return stripGcalEvents(array);
  return array;
};

/**
 * Merge a remote element set into the local array for an array key. Diffing the
 * local array against the last-synced metadata captures un-synced local edits
 * and deletions, then the union+LWW merge reconciles them with the remote side.
 *
 * Returns { set, array, changed } where `set` is the merged element set, `array`
 * the rebuilt local array, and `changed` whether the local array changed.
 */
const mergeArrayKey = (localKey, remoteSet) => {
  const storageKey = SYNC_MAP[localKey];
  const localArray = preprocessArray(localKey, readLocal(storageKey) || []);
  const localMeta = readMeta(localKey) || { items: {}, deleted: {} };
  const localSet = arrayToElementSet(localArray, localMeta, now());
  const merged = mergeElementSets(localSet, remoteSet);
  const trimmed = trimElementSet(merged, MAX_SYNC_ENTRIES[localKey]);
  const next = elementSetToArray(trimmed, localArray);

  const changed = !deepEqual(next, localArray);

  // Always persist the merged metadata (timestamps + tombstones): even when the
  // array content is unchanged, so the next sync doesn't re-stamp every item.
  writeMeta(localKey, trimmed);
  if (changed) {
    writeLocal(storageKey, next);
  }
  return { set: trimmed, array: next, changed };
};

/**
 * Guarantee the built-in Default profile survives any merge (including a
 * remote-side tombstone or a first-connect adopt). The Default profile is the
 * stable fallback every device must keep, so it is re-added whenever a merged
 * element set lacks the `default` id.
 *
 * @since 4.9.0
 */
const ensureDefaultProfile = (set) => {
  const items = { ...(set.items || {}) };
  const deleted = { ...(set.deleted || {}) };
  if (!items[DEFAULT_PROFILE_ID]) {
    items[DEFAULT_PROFILE_ID] = { v: createDefaultProfile(), t: now() };
  }
  delete deleted[DEFAULT_PROFILE_ID];
  return { items, deleted };
};

/**
 * Merge a remote element set into the local profile definitions. Profiles
 * merge as an element set keyed by profile `id` (union + LWW + tombstones),
 * then the merged array is written back into the zustand wrapper preserving
 * the device-local `activeId` and `version`. The Default profile is always
 * re-guaranteed. Returns { set, array, changed }.
 *
 * @since 4.9.0
 */
const mergeProfilesKey = (localKey, remoteSet) => {
  const localArray = readProfilesState();
  const remoteHasData =
    (remoteSet && remoteSet.items && Object.keys(remoteSet.items).length > 0) ||
    (remoteSet && remoteSet.deleted && Object.keys(remoteSet.deleted).length > 0);

  // Nothing local and nothing remote: there is nothing to merge. Do not
  // fabricate the Default profile into the wire; the store guarantees it on
  // read, and `ensureDefaultProfile` only matters when a real merge happened.
  if (localArray.length === 0 && !remoteHasData) {
    return { set: { items: {}, deleted: {} }, array: [], changed: false };
  }

  const localMeta = readMeta(localKey) || { items: {}, deleted: {} };
  const localSet = arrayToElementSet(localArray, localMeta, now());
  const merged = mergeElementSets(localSet, remoteSet);
  const guaranteed = ensureDefaultProfile(merged);
  const next = elementSetToArray(guaranteed, localArray);

  const changed = !deepEqual(next, localArray);
  writeMeta(localKey, guaranteed);
  if (changed) writeProfilesState(next);
  return { set: guaranteed, array: next, changed };
};

/**
 * Normalize a settings wire value into `{ fields, version }`. Handles the new
 * `{ fields, version }` format and the legacy `{ state, version }` format.
 */
const normalizeSettings = (v, outerT) => {
  if (v && typeof v === 'object' && !Array.isArray(v) && 'fields' in v) {
    return { fields: v.fields || {}, version: v.version };
  }
  if (v && typeof v === 'object' && v.state && typeof v.state === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v.state)) {
      fields[k] = { v: val, t: outerT || 0 };
    }
    return { fields, version: v.version };
  }
  return { fields: {}, version: undefined };
};

/**
 * Merge the settings object (field-level LWW). Settings fields are independent;
 * concurrent edits to different fields union instead of clobbering.
 * Returns { wire, changed }.
 */
const mergeSettingsKey = (localKey, remoteWire) => {
  const storageKey = SYNC_MAP[localKey];
  const raw = readLocal(storageKey);
  const localState = raw && typeof raw === 'object' && raw.state && typeof raw.state === 'object' ? raw.state : {};
  const version = raw && typeof raw === 'object' ? raw.version : undefined;

  const meta = readMeta(localKey) || { fields: { items: {}, deleted: {} } };
  const localSet = mapToElementSet(localState, meta.fields, now());
  const remoteSet = { items: remoteWire?.fields || {}, deleted: {} };
  const merged = mergeElementSets(localSet, remoteSet);
  const newState = elementSetToObject(merged);

  const changed = !deepEqual(newState, localState);
  writeMeta(localKey, { fields: merged });
  if (changed) {
    const nextRaw = { state: newState };
    if (version !== undefined) nextRaw.version = version;
    writeLocal(storageKey, nextRaw);
  }

  return { wire: { fields: merged.items, version: version ?? 0 }, changed };
};

/**
 * Normalize a widget_instances wire value into
 * `{ instances, widgetSettings, version }` element sets. Handles legacy
 * `{ state: { instances, widgetSettings }, version }`.
 */
const normalizeWidgetInstances = (v, outerT) => {
  if (v && typeof v === 'object' && !Array.isArray(v) && ('instances' in v || 'widgetSettings' in v)) {
    return {
      instances: normalizeElementSet(v.instances, outerT),
      widgetSettings: normalizeElementSet(v.widgetSettings, outerT),
      version: v.version,
    };
  }
  if (v && typeof v === 'object' && v.state && typeof v.state === 'object') {
    const instances = { items: {}, deleted: {} };
    for (const inst of v.state.instances || []) {
      const id = itemKey(inst);
      if (id) instances.items[id] = { v: inst, t: outerT || 0 };
    }
    const ws = { ...(v.state.widgetSettings || {}) };
    delete ws.notes; // notes synced via per-note sync files
    const widgetSettings = { items: {}, deleted: {} };
    for (const [id, s] of Object.entries(ws)) {
      widgetSettings.items[id] = { v: s, t: outerT || 0 };
    }
    return { instances, widgetSettings, version: v.version };
  }
  return {
    instances: { items: {}, deleted: {} },
    widgetSettings: { items: {}, deleted: {} },
    version: undefined,
  };
};

/**
 * Merge widget_instances (per-instance + per-widget-setting LWW). The notes
 * widget's settings are excluded: notes sync via per-note sync files: and the local
 * notes settings are preserved on rebuild.
 * Returns { wire, changed }.
 */
const mergeWidgetInstancesKey = (localKey, remoteWire) => {
  const storageKey = SYNC_MAP[localKey];
  const raw = readLocal(storageKey);
  const localState = raw && typeof raw === 'object' && raw.state ? raw.state : {};
  const version = raw && typeof raw === 'object' ? raw.version : undefined;

  const localInstances = Array.isArray(localState.instances) ? localState.instances : [];
  const localWidgetSettings =
    localState.widgetSettings && typeof localState.widgetSettings === 'object'
      ? localState.widgetSettings
      : {};

  // Exclude the notes widget's settings from the synced map.
  const localWsNoNotes = { ...localWidgetSettings };
  delete localWsNoNotes.notes;

  const meta = readMeta(localKey) || {
    instances: { items: {}, deleted: {} },
    widgetSettings: { items: {}, deleted: {} },
  };

  const localInstSet = arrayToElementSet(localInstances, meta.instances, now());
  const localWsSet = mapToElementSet(localWsNoNotes, meta.widgetSettings, now());

  const mergedInstances = mergeElementSets(localInstSet, remoteWire?.instances || { items: {}, deleted: {} });
  const mergedWidgetSettings = mergeElementSets(localWsSet, remoteWire?.widgetSettings || { items: {}, deleted: {} });

  // Notes content must NEVER ride inside the config sync file: it syncs through
  // per-note private sync files (notesSync.js). The local side is stripped above, but
  // a stale `notes` entry from a previously-polluted sync file would survive the
  // union. Drop it unconditionally: the wire/remoteWire diff in pushAll then
  // detects the difference and writes a cleaned sync file. No tombstone is needed -
  // every device strips `notes` locally, so it can never be re-added via merge.
  delete mergedWidgetSettings.items.notes;

  const newInstances = elementSetToArray(mergedInstances, localInstances);
  const newWs = elementSetToObject(mergedWidgetSettings);
  // Re-inject the local notes widget settings (preserved, never synced here).
  if (localWidgetSettings.notes) newWs.notes = localWidgetSettings.notes;

  const changed =
    !deepEqual(newInstances, localInstances) || !deepEqual(newWs, localWidgetSettings);

  writeMeta(localKey, { instances: mergedInstances, widgetSettings: mergedWidgetSettings });
  if (changed) {
    const nextRaw = { state: { instances: newInstances, widgetSettings: newWs } };
    if (version !== undefined) nextRaw.version = version;
    writeLocal(storageKey, nextRaw);
  }

  return {
    wire: {
      instances: mergedInstances,
      widgetSettings: mergedWidgetSettings,
      version: version ?? 0,
    },
    changed,
  };
};

/**
 * Merge focus_mode (the Focus Mode background: source, custom URL, orb palette,
 * selected photo). Field-level LWW: the same independent-field union used by
 * settings: so a wallpaper change on one device never clobbers an unrelated
 * background field changed concurrently on another. The local side reads from
 * and writes to the individual `fm_*` keys via focusModeState.js.
 * Returns { wire, changed }.
 */
const mergeFocusModeKey = (localKey, remoteWire) => {
  const localState = readFocusModeState();
  const meta = readMeta(localKey) || { fields: { items: {}, deleted: {} } };
  const localSet = mapToElementSet(localState, meta.fields, now());
  const remoteSet = { items: remoteWire?.fields || {}, deleted: {} };
  const merged = mergeElementSets(localSet, remoteSet);
  const newState = elementSetToObject(merged);

  const changed = !deepEqual(newState, localState);
  writeMeta(localKey, { fields: merged });
  if (changed) {
    writeFocusModeState(newState);
  }
  return { wire: { fields: merged.items, version: remoteWire?.version ?? 0 }, changed };
};

// ── Pull: merge remote → local ────────────────────────────────────────────────

/**
 * Pull all syncable data from the sync file and merge into localStorage using
 * last-write-wins (higher timestamp wins).
 *
 * Returns an object describing what changed: { settings, widgetInstances, ... }
 * Each entry is true if remote was newer, false if local was kept.
 */
const pullFromSync = async () => {
  if (!enabled) return {};

  let remote;
  try {
    remote = await readRemote();
  } catch (err) {
    console.error('[sync] pull failed:', err.message);
    reportError(err.message);
    return {};
  }
  if (remote.notFound) return {};

  // If the remote was written by a newer app version we don't understand, don't
  // blindly parse/overwrite it (that risks corrupting the shared state).
  if (typeof remote.v === 'number' && remote.v > SYNC_SCHEMA_VERSION) {
    console.error('[sync] remote sync file uses a newer schema (v' + remote.v + '): skipping pull');
    reportError('Sync data was written by a newer version of the app. Please update the app.');
    return {};
  }

  clearError();

  const changes = {};
  for (const localKey of activeSyncKeys()) {
    const entry = remote.keys?.[localKey];
    if (!entry || typeof entry.t !== 'number') continue;

    // Each merge is idempotent and self-detects whether anything changed, so
    // there is no whole-key timestamp gate (which could skip a merge on clock
    // skew). Last-write-wins happens per-item / per-field.
    let changed = false;
    if (ARRAY_KEYS.has(localKey)) {
      changed = mergeArrayKey(localKey, normalizeElementSet(entry.v, entry.t)).changed;
    } else if (localKey === 'undistracted_settings') {
      changed = mergeSettingsKey(localKey, normalizeSettings(entry.v, entry.t)).changed;
    } else if (localKey === 'widget_instances') {
      changed = mergeWidgetInstancesKey(localKey, normalizeWidgetInstances(entry.v, entry.t)).changed;
    } else if (localKey === 'focus_mode') {
      changed = mergeFocusModeKey(localKey, normalizeSettings(entry.v, entry.t)).changed;
    } else if (localKey === 'pocket') {
      changed = mergePocketKey(localKey, entry.v).changed;
    } else if (localKey === 'undistracted_profiles') {
      changed = mergeProfilesKey(localKey, normalizeElementSet(entry.v, entry.t)).changed;
    } else if (localKey === 'notes_index') {
      const storageKey = SYNC_MAP[localKey];
      const merged = mergeNotesIndex(readLocal(storageKey), entry.v);
      if (!deepEqual(merged, readLocal(storageKey))) {
        writeLocal(storageKey, merged);
        changed = true;
      }
    }

    if (changed) {
      setLocalTs(localKey, entry.t);
      notifyHooks(localKey);
      changes[localKey] = true;
    }
  }

  if (Object.keys(changes).length > 0) {
    lastSyncAt = now();
    lastMergeCount = Object.keys(changes).length;
    // Rehydrate downstream stores (settings, widget instances) and any other
    // registered listeners so the UI reflects the merged local state.
    refreshListeners.forEach((fn) => {
      try { fn(changes); } catch { /* ignore */ }
    });
  }
  return changes;
};

// ── Push: merge local → remote ────────────────────────────────────────────────

/**
 * Merge two notes-index maps (note_id → { fileId, label, updatedAt }) keeping
 * the union of ids and, on conflict, the entry with the higher `updatedAt`.
 */
const mergeNotesIndex = (localIndex, remoteIndex) => {
  const merged = {};
  const a = localIndex && typeof localIndex === 'object' ? localIndex : {};
  const b = remoteIndex && typeof remoteIndex === 'object' ? remoteIndex : {};
  for (const [id, entry] of Object.entries(b)) merged[id] = entry;
  for (const [id, entry] of Object.entries(a)) {
    const r = b[id];
    if (!r || (entry && typeof entry.updatedAt === 'number' && entry.updatedAt > r.updatedAt)) {
      merged[id] = entry;
    }
  }
  return merged;
};

/**
 * Merge the pocket state (items + folders, per-id last-write-wins) using the
 * pocket module's pure `mergeStates`, then apply the merged result to the
 * pocket store (chrome.storage.local). Returns { wire, changed }.
 */
const mergePocketKey = (localKey, remoteValue) => {
  const { items, folders } = getPocketSnapshot();
  const local = { items: items || [], folders: folders || [] };
  const remote = {
    items: Array.isArray(remoteValue?.items) ? remoteValue.items : [],
    folders: Array.isArray(remoteValue?.folders) ? remoteValue.folders : [],
  };
  const merged = mergePocketStates(local, remote);
  const changed =
    !deepEqual(merged.items, local.items) || !deepEqual(merged.folders, local.folders);
  if (changed) applyPocketSync(merged);
  return { wire: merged, changed };
};

/**
 * Push a single key from localStorage to the sync file. Does nothing if sync is
 * disabled or if the value is unchanged. Writes are serialized through the
 * shared write queue. Resolves to { changed: boolean }.
 *
 * Only `notes_index` takes the targeted single-key path; every other key merges
 * through pushAll (element/field sets).
 */
const pushKey = (localKey) => {
  if (!enabled) return Promise.resolve({ changed: false });
  if (!SYNC_MAP[localKey]) return Promise.resolve({ changed: false });

  if (localKey !== 'notes_index') return pushAll();

  const storageKey = SYNC_MAP[localKey];
  const local = readLocal(storageKey);
  if (local === null || local === undefined) return Promise.resolve({ changed: false });

  const ts = now();

  writeQueue = writeQueue
    .then(async () => {
      // A failed read throws to the catch below: nothing gets written.
      const remote = await readRemote();

      const keys = { ...(remote?.keys || {}) };
      // Union with the remote index so we never drop another device's entries.
      const merged = mergeNotesIndex(local, keys[localKey]?.v);
      if (keys[localKey] && deepEqual(keys[localKey].v, merged)) {
        return { changed: false };
      }

      keys[localKey] = { v: merged, t: ts };
      await writeRemote(keys, mergedDevices(remote));
      setLocalTs(localKey, ts);
      lastSyncAt = ts;
      clearError();
      return { changed: true };
    })
    .catch((err) => {
      console.error('[sync] push failed:', err.message);
      reportError(err.message);
      return { changed: false, error: err.message };
    });

  return writeQueue;
};

/**
 * Push all syncable keys immediately (used on first enable). Skips unchanged
 * keys and skips the sync file write entirely when nothing changed.
 * Resolves to { changed: boolean }.
 */
const pushAll = async () => {
  if (!enabled) return { changed: false };

  writeQueue = writeQueue
    .then(async () => {
      // A failed read throws to the catch below: nothing gets written.
      const remote = await readRemote();

      const keys = { ...(remote?.keys || {}) };
      let changed = false;
      for (const localKey of activeSyncKeys()) {
        const storageKey = SYNC_MAP[localKey];

        // Array keys: element-set merge; write only if the merged set differs.
        if (ARRAY_KEYS.has(localKey)) {
          const remoteEntry = keys[localKey];
          const remoteSet = normalizeElementSet(remoteEntry?.v, remoteEntry?.t);
          const { set } = mergeArrayKey(localKey, remoteSet);
          if (!deepEqual(set, remoteSet)) {
            const ts = now();
            keys[localKey] = { v: set, t: ts };
            setLocalTs(localKey, ts);
            changed = true;
          }
          continue;
        }

        // Settings: field-level merge.
        if (localKey === 'undistracted_settings') {
          const remoteEntry = keys[localKey];
          const remoteWire = normalizeSettings(remoteEntry?.v, remoteEntry?.t);
          const { wire } = mergeSettingsKey(localKey, remoteWire);
          if (!deepEqual(wire, remoteWire)) {
            const ts = now();
            keys[localKey] = { v: wire, t: ts };
            setLocalTs(localKey, ts);
            changed = true;
          }
          continue;
        }

        // Widget instances: per-instance + per-widget-setting merge.
        if (localKey === 'widget_instances') {
          const remoteEntry = keys[localKey];
          const remoteWire = normalizeWidgetInstances(remoteEntry?.v, remoteEntry?.t);
          const { wire } = mergeWidgetInstancesKey(localKey, remoteWire);
          if (!deepEqual(wire, remoteWire)) {
            const ts = now();
            keys[localKey] = { v: wire, t: ts };
            setLocalTs(localKey, ts);
            changed = true;
          }
          continue;
        }

        // Focus mode background: field-level merge.
        if (localKey === 'focus_mode') {
          const remoteEntry = keys[localKey];
          const remoteWire = normalizeSettings(remoteEntry?.v, remoteEntry?.t);
          const { wire } = mergeFocusModeKey(localKey, remoteWire);
          if (!deepEqual(wire, remoteWire)) {
            const ts = now();
            keys[localKey] = { v: wire, t: ts };
            setLocalTs(localKey, ts);
            changed = true;
          }
          continue;
        }

        // Pocket: per-id last-write-wins merge (whole-value blob).
        if (localKey === 'pocket') {
          const remoteEntry = keys[localKey];
          const { wire } = mergePocketKey(localKey, remoteEntry?.v);
          if (!deepEqual(wire, remoteEntry?.v ?? null)) {
            const ts = now();
            keys[localKey] = { v: wire, t: ts };
            setLocalTs(localKey, ts);
            changed = true;
          }
          continue;
        }

        // Profiles: element-set merge by profile id (union + LWW + tombstones).
        if (localKey === 'undistracted_profiles') {
          const remoteEntry = keys[localKey];
          const remoteSet = normalizeElementSet(remoteEntry?.v, remoteEntry?.t);
          const { set } = mergeProfilesKey(localKey, remoteSet);
          if (!deepEqual(set, remoteSet)) {
            const ts = now();
            keys[localKey] = { v: set, t: ts };
            setLocalTs(localKey, ts);
            changed = true;
          }
          continue;
        }

        // Notes index: union merge (local wins where newer).
        const local = readLocal(storageKey);
        if (local === null || local === undefined) continue;
        const mergedIndex = mergeNotesIndex(local, keys[localKey]?.v);
        if (keys[localKey] && deepEqual(keys[localKey].v, mergedIndex)) continue;

        const ts = now();
        keys[localKey] = { v: mergedIndex, t: ts };
        setLocalTs(localKey, ts);
        changed = true;
      }

      if (!changed) return { changed: false };

      await writeRemote(keys, mergedDevices(remote));
      lastSyncAt = now();
      clearError();
      return { changed: true };
    })
    .catch((err) => {
      console.error('[sync] pushAll failed:', err.message);
      reportError(err.message);
      return { changed: false, error: err.message };
    });

  return writeQueue;
};

// ── Divergence detection + directional sync (pull / push / merge) ────────────
//
// The clobber bug: a device that has never synced (no base hash recorded) used
// to stamp every local field/item with `now()` and push it, beating the other
// device's older timestamps. We now classify the relationship like git
// (clean / ahead / behind / diverged) against the last-synced base hash, and
// only fast-forward when exactly one side changed. A true divergence (or a
// first-connect where both sides already have data) is surfaced to the UI for
// an explicit pull / push / merge choice instead of silently clobbering.

/** True when any syncable key holds non-trivial local data. */
const hasLocalData = () => {
  for (const localKey of activeSyncKeys()) {
    // Read through the virtual-key indirection: `focus_mode` is an aggregate of
    // the `fm_*` keys (readLocalForKey), NOT a literal `focus_mode` storage key.
    // Using readLocal(SYNC_MAP[localKey]) here returned null for focus_mode, so a
    // fresh install that had *only* changed its Focus Mode wallpaper was treated
    // as empty and its local state got clobbered on first connect.
    const raw = readLocalForKey(localKey);
    if (raw == null) continue;
    if (Array.isArray(raw)) {
      if (raw.length > 0) return true;
      continue;
    }
    if (typeof raw === 'object') {
      const inner = raw.state && typeof raw.state === 'object' ? raw.state : raw;
      if (inner && Object.keys(inner).length > 0) return true;
      continue;
    }
    return true; // scalar non-null
  }
  return false;
};

/** Build the registry entry for the sync file's last writer (for UI display). */
const remoteDeviceInfo = (remote) => {
  if (!remote || !remote.deviceId) return null;
  return remote.devices?.[remote.deviceId] || { name: 'Another device', os: 'Unknown', lastSeenAt: remote.updatedAt || null };
};

/**
 * Read the sync file fresh and classify the local↔remote relationship against the
 * last-synced base hash. Does NOT mutate anything.
 *
 * Returns:
 *   { status: 'clean' | 'ahead' | 'behind' | 'diverged',
 *     firstSync?: boolean, remote, remoteDevice, localDevice, remoteUpdatedAt }
 *
 *   - 'ahead'   → only local changed since base → safe to push
 *   - 'behind'  → only remote changed since base → safe to pull
 *   - 'diverged'→ both changed (or first-connect with data on both sides) → ask
 */
const previewSync = async () => {
  if (!enabled) return { status: 'clean', disabled: true };

  // Nothing changed here, and one listing says nothing changed in Drive either:
  // no need to download every file to learn that.
  const base = readFingerprint();
  if (base.files && base.remote != null && hashLocalState() === base.local
    && (await syncTransport.remoteSignature?.()) === base.files) {
    lastRemoteHash = base.remote;
    lastRemoteSignature = base.files;
    return { status: 'clean' };
  }

  let remote;
  try {
    remote = await readRemote();
  } catch (err) {
    return { status: 'clean', error: err.message };
  }

  const fp = readFingerprint();
  const localHash = hashLocalState();
  const remoteHash = remote && !remote.notFound ? remote.hash : null;

  // Never synced on this device (no base recorded).
  if (fp.remote == null) {
    if (remoteHash != null && hasLocalData()) {
      return {
        status: 'diverged',
        firstSync: true,
        remote,
        remoteDevice: remoteDeviceInfo(remote),
        localDevice: myDeviceEntry(),
        remoteUpdatedAt: remote?.updatedAt || null,
      };
    }
    if (remoteHash != null) return { status: 'behind', remote };
    if (hasLocalData()) return { status: 'ahead', remote };
    return { status: 'clean', remote };
  }

  const localChanged = localHash !== fp.local;
  const remoteChanged = remoteHash !== fp.remote;

  const info = {
    remote,
    remoteDevice: remoteDeviceInfo(remote),
    localDevice: myDeviceEntry(),
    remoteUpdatedAt: remote?.updatedAt || null,
  };

  if (!localChanged && !remoteChanged) return { status: 'clean', ...info };
  if (!localChanged && remoteChanged) return { status: 'behind', ...info };
  if (localChanged && !remoteChanged) return { status: 'ahead', ...info };
  return { status: 'diverged', ...info };
};

/** Replace a single local key with the remote value (remote wins, verbatim). */
const adoptRemote = (localKey, entry) => {
  const storageKey = SYNC_MAP[localKey];

  if (ARRAY_KEYS.has(localKey)) {
    const set = normalizeElementSet(entry.v, entry.t);
    writeLocal(storageKey, elementSetToArray(set, []));
    writeMeta(localKey, set);
    return;
  }

  if (localKey === 'undistracted_settings') {
    const { fields, version } = normalizeSettings(entry.v, entry.t);
    const nextRaw = { state: elementSetToObject({ items: fields, deleted: {} }) };
    if (version !== undefined) nextRaw.version = version;
    writeLocal(storageKey, nextRaw);
    writeMeta(localKey, { fields: { items: fields, deleted: {} } });
    return;
  }

  if (localKey === 'widget_instances') {
    const { instances, widgetSettings, version } = normalizeWidgetInstances(entry.v, entry.t);
    // Preserve local notes settings: notes are never synced in the config sync file.
    const localRaw = readLocal(storageKey);
    const localNotes = localRaw?.state?.widgetSettings?.notes;
    const newWs = elementSetToObject(widgetSettings);
    if (localNotes) newWs.notes = localNotes;
    const nextRaw = {
      state: { instances: elementSetToArray(instances, []), widgetSettings: newWs },
    };
    if (version !== undefined) nextRaw.version = version;
    writeLocal(storageKey, nextRaw);
    writeMeta(localKey, { instances, widgetSettings });
    return;
  }

  if (localKey === 'focus_mode') {
    const { fields } = normalizeSettings(entry.v, entry.t);
    writeFocusModeState(elementSetToObject({ items: fields, deleted: {} }));
    writeMeta(localKey, { fields: { items: fields, deleted: {} } });
    return;
  }

  if (localKey === 'pocket') {
    const v = entry.v && typeof entry.v === 'object' ? entry.v : { items: [], folders: [] };
    applyPocketSync({ items: Array.isArray(v.items) ? v.items : [], folders: Array.isArray(v.folders) ? v.folders : [] });
    return;
  }

  if (localKey === 'undistracted_profiles') {
    const set = ensureDefaultProfile(normalizeElementSet(entry.v, entry.t));
    writeProfilesState(elementSetToArray(set, []));
    writeMeta(localKey, set);
    return;
  }

  if (localKey === 'notes_index') {
    writeLocal(storageKey, entry.v && typeof entry.v === 'object' ? entry.v : {});
  }
};

/**
 * Pull: overwrite local state with the remote sync file (remote wins). Used when the
 * user explicitly chooses "pull" to resolve a divergence, or on a clean
 * fast-forward where only the remote changed.
 */
const pullSync = async () => {
  if (!enabled) return { changed: false, reason: 'disabled' };

  let remote;
  try {
    remote = await readRemote();
  } catch (err) {
    reportError(err.message);
    return { changed: false, reason: 'error', error: err.message };
  }
  if (!remote || remote.notFound) return { changed: false, reason: 'no-cloud' };
  if (typeof remote.v === 'number' && remote.v > SYNC_SCHEMA_VERSION) {
    reportError('Sync data was written by a newer version of the app. Please update the app.');
    return { changed: false, reason: 'schema' };
  }

  clearError();
  let changed = false;
  const changedKeys = {};
  for (const localKey of activeSyncKeys()) {
    const entry = remote.keys?.[localKey];
    if (!entry) continue;
    adoptRemote(localKey, entry);
    changed = true;
    changedKeys[localKey] = true;
    notifyHooks(localKey);
  }

  if (changed) {
    // Rehydrate downstream stores (settings, widget instances) and any other
    // registered listeners so the UI reflects the pulled local state.
    refreshListeners.forEach((fn) => {
      try { fn(changedKeys); } catch { /* ignore */ }
    });
  }

  pendingConflict = null;
  lastSyncAt = now();
  lastMergeCount = SYNC_KEYS.length;
  recordFingerprint();
  onChangeCallbacks.forEach((cb) => {
    try { cb('_pull', null); } catch { /* ignore */ }
  });
  return { changed, reason: 'synced' };
};

/**
 * Push: overwrite the remote sync file with local state (local wins). Used when the
 * user explicitly chooses "push" to resolve a divergence, or on a clean
 * fast-forward where only the local side changed.
 */
const pushSync = async () => {
  if (!enabled) return { changed: false, reason: 'disabled' };

  let remote;
  try {
    remote = await readRemote();
  } catch (err) {
    reportError(err.message);
    return { changed: false, reason: 'error', error: err.message };
  }

  // Build a fresh element set for every local key, stamping ALL items with now()
  // so local wins over anything remote (replace semantics, not merge).
  const keys = {};
  const metaUpdates = {};
  const ts = now();
  for (const localKey of activeSyncKeys()) {
    const raw = readLocalForKey(localKey);
    if (raw == null) continue;

    if (ARRAY_KEYS.has(localKey)) {
      const arr = preprocessArray(localKey, raw || []);
      if (!Array.isArray(arr) || arr.length === 0) continue;
      const set = arrayToElementSet(arr, { items: {}, deleted: {} }, ts);
      keys[localKey] = { v: set, t: ts };
      metaUpdates[localKey] = set;
    } else if (localKey === 'undistracted_settings') {
      const state = raw.state && typeof raw.state === 'object' ? raw.state : {};
      const set = mapToElementSet(state, { items: {}, deleted: {} }, ts);
      keys[localKey] = { v: { fields: set.items, version: raw.version ?? 0 }, t: ts };
      metaUpdates[localKey] = { fields: set };
    } else if (localKey === 'widget_instances') {
      const state = raw.state || {};
      const instances = Array.isArray(state.instances) ? state.instances : [];
      const ws = { ...(state.widgetSettings && typeof state.widgetSettings === 'object' ? state.widgetSettings : {}) };
      delete ws.notes; // never synced here
      const instSet = arrayToElementSet(instances, { items: {}, deleted: {} }, ts);
      const wsSet = mapToElementSet(ws, { items: {}, deleted: {} }, ts);
      keys[localKey] = { v: { instances: instSet, widgetSettings: wsSet, version: raw.version ?? 0 }, t: ts };
      metaUpdates[localKey] = { instances: instSet, widgetSettings: wsSet };
    } else if (localKey === 'focus_mode') {
      const state = readFocusModeState();
      const set = mapToElementSet(state, { items: {}, deleted: {} }, ts);
      keys[localKey] = { v: { fields: set.items, version: 0 }, t: ts };
      metaUpdates[localKey] = { fields: set };
    } else if (localKey === 'pocket') {
      keys[localKey] = { v: raw, t: ts };
    } else if (localKey === 'undistracted_profiles') {
      const arr = Array.isArray(raw) ? raw : [];
      if (arr.length === 0) continue;
      const set = arrayToElementSet(arr, { items: {}, deleted: {} }, ts);
      keys[localKey] = { v: set, t: ts };
      metaUpdates[localKey] = set;
    } else if (localKey === 'notes_index') {
      keys[localKey] = { v: raw, t: ts };
    }
  }

  // A category switched off keeps its cloud copy: it is not part of this push,
  // and writing without it would empty it for every other device.
  const active = new Set(activeSyncKeys());
  for (const key of SYNC_KEYS) {
    if (!active.has(key) && remote?.keys?.[key]) keys[key] = remote.keys[key];
  }

  const devices = mergedDevices(remote);

  try {
    await writeRemote(keys, devices);
  } catch (err) {
    reportError(err.message);
    return { changed: false, reason: 'error', error: err.message };
  }

  for (const [k, meta] of Object.entries(metaUpdates)) writeMeta(k, meta);
  for (const localKey of Object.keys(keys)) {
    if (active.has(localKey)) setLocalTs(localKey, ts);
  }

  pendingConflict = null;
  lastSyncAt = now();
  recordFingerprint();
  clearError();
  onChangeCallbacks.forEach((cb) => {
    try { cb('_push', null); } catch { /* ignore */ }
  });
  return { changed: true, reason: 'synced' };
};

/**
 * Merge: the existing per-field / per-item last-write-wins union (pull then
 * push). Only offered for a *non-first* divergence, where both devices share a
 * base and their merge metadata is trustworthy.
 */
const mergeSync = async () => {
  if (!isExtension() || !enabled) return { changed: false, reason: 'disabled' };
  const pulled = await pullFromSync();
  const pushed = isSyncClean() ? { changed: false } : await pushAll();
  await runSyncHooks();
  const changed = Object.keys(pulled).length > 0 || !!pushed.changed;
  // Keep the conflict and the old base when the cloud copy could not be reached.
  if (pushed.error) return { changed, reason: 'error', error: pushed.error };
  if (changed) {
    pendingConflict = null;
    lastSyncAt = now();
    recordFingerprint();
  }
  return { changed, reason: changed ? 'synced' : 'no-changes' };
};

// ── Polling (daily auto-sync, throttled to block continuous syncing) ──────────

// The last check that ended well, shared by every tab: { at, lastSyncAt }.
const LAST_CHECK_KEY = 'sync_last_check';
const readLastCheck = () => readLocal(LAST_CHECK_KEY) || {};
const checkedRecently = (at) => now() - (at || 0) < SYNC_THROTTLE_MS;

/** Only a clean result is remembered: after an error or a conflict, look again. */
const noteCheck = (preview, result) => {
  if (preview.error || preview.status === 'diverged') return;
  if (result?.reason === 'error' || result?.reason === 'schema') return;
  writeLocal(LAST_CHECK_KEY, { at: now(), lastSyncAt });
};

/** Run `fn` unless another tab is syncing right now. */
const withSyncLock = (fn) => {
  const locks = globalThis.navigator?.locks;
  if (!locks) return fn();
  return locks.request('um-sync', { ifAvailable: true }, (lock) => (lock ? fn() : undefined));
};

/** True when enough time has passed since the last automatic sync, in any tab. */
const canAutoSync = () => !checkedRecently(Math.max(lastAutoSyncAt, readLastCheck().at || 0));

/** Run one automatic sync cycle (classify, fast-forward, then hooks). */
const runAutoSync = () => withSyncLock(async () => {
  if (!canAutoSync()) return; // another tab may have just finished one
  lastAutoSyncAt = now();
  const preview = await previewSync();
  let result = {};
  if (preview.status === 'behind') {
    result = await pullSync();
  } else if (preview.status === 'ahead') {
    result = await pushSync();
  } else if (preview.status === 'diverged') {
    // Never auto-resolve a divergence: surface it for a manual choice.
    pendingConflict = preview;
    onChangeCallbacks.forEach((cb) => {
      try { cb('_conflict', preview); } catch { /* ignore */ }
    });
  }
  await runSyncHooks();
  if (result.changed) lastSyncAt = now();
  noteCheck(preview, result);
});

const setupPolling = () => {
  if (pollTimer || !isExtension()) return;

  // Daily auto-sync. The 5-minute throttle additionally blocks "continuous"
  // syncing (rapid focus events, multiple tabs) to respect Google Drive rate limits.
  pollTimer = setInterval(() => {
    if (enabled && canAutoSync()) runAutoSync();
  }, DAILY_INTERVAL_MS);

  const onVis = () => {
    if (enabled && document.visibilityState === 'visible' && canAutoSync()) {
      runAutoSync();
    }
  };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('focus', onVis);

  pollCleanup = () => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('focus', onVis);
  };
};

const teardownPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (pollCleanup) {
    pollCleanup();
    pollCleanup = null;
  }
};

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Enable cross-device sync (requires a Google Drive connection).
 * - Classifies local vs remote against the last-synced base.
 * - Fast-forwards (pull or push) when only one side changed.
 * - On a divergence (including first-connect with data on both sides), does NOT
 *   auto-merge: it surfaces a conflict for an explicit pull/push/merge choice.
 * - Starts daily auto-sync (throttled to block continuous syncing).
 */
const enableSync = async ({ onLoad = false } = {}) => {
  if (!isExtension()) {
    console.log('[sync] Not available: not running as extension');
    return;
  }
  if (!syncTransport.isConnected()) {
    console.log('[sync] Enable skipped: Google Drive not connected');
    return;
  }

  deviceId = readLocal('sync_device_id') || generateDeviceId();
  writeLocal('sync_device_id', deviceId);

  // Run any pending migration (v3 → shards) before enabling. On failure, leave
  // sync disabled and the version untouched so it retries on the next enable.
  try {
    await migrateSync(getLocalSyncVersion());
    setLocalSyncVersion();
  } catch (err) {
    console.error('[sync] migration failed:', err.message);
    reportError(err.message);
    return;
  }

  enabled = true;
  writeLocal('sync_enabled', true);

  setupPolling();

  const firstCheck = async () => {
    const preview = await previewSync();
    let result = {};
    if (preview.status === 'behind') {
      result = await pullSync();
      await runSyncHooks();
    } else if (preview.status === 'ahead') {
      result = await pushSync();
      await runSyncHooks();
    } else if (preview.status === 'diverged') {
      pendingConflict = preview;
      onChangeCallbacks.forEach((cb) => {
        try { cb('_conflict', preview); } catch { /* ignore */ }
      });
    } else if (!preview.error) {
      // Without a successful read there is no new base to record.
      recordFingerprint();
      lastSyncAt = now();
    }
    lastAutoSyncAt = now(); // start the 5-min throttle from here
    noteCheck(preview, result);
  };

  if (!onLoad) {
    await firstCheck();
  } else {
    // Every new tab comes through here. A check made moments ago, by this tab
    // or another, still holds unless something changed here since.
    const last = readLastCheck();
    lastSyncAt = lastSyncAt || last.lastSyncAt || null;
    if (checkedRecently(last.at) && hashLocalState() === readFingerprint().local) {
      lastAutoSyncAt = last.at;
    } else {
      await withSyncLock(firstCheck);
    }
  }
  console.log('[sync] Enabled: device:', deviceId);
};

/**
 * Disable cross-device sync: stops polling and clears pending push timers.
 * Does NOT delete the sync file (user may reconnect later).
 */
const disableSync = () => {
  enabled = false;
  pendingConflict = null;
  writeLocal('sync_enabled', false);

  teardownPolling();
  console.log('[sync] Disabled');
};

/** Check if sync is currently enabled. */
const isSyncEnabled = () => enabled;

/**
 * Get sync status info for UI display.
 * Returns { available, enabled, connected, lastSyncAt, deviceId, lastError,
 *           pendingConflict, deviceInfo }.
 */
const getSyncStatus = () => ({
  available: isExtension(),
  enabled,
  connected: syncTransport.isConnected(),
  lastSyncAt,
  lastMergeCount,
  deviceId,
  lastError,
  pendingConflict,
  deviceInfo: getDeviceInfo(),
});

/**
 * Subscribe to sync change events (e.g., for UI status badge updates).
 * Returns an unsubscribe function.
 */
const onSyncChange = (callback) => {
  onChangeCallbacks.add(callback);
  return () => onChangeCallbacks.delete(callback);
};

/**
 * Register a post-sync hook that runs after each full sync cycle (auto or
 * manual). Used by notesSync to reconcile per-note sync files with the config index.
 * Returns an unsubscribe function.
 */
const registerSyncHook = (fn) => {
  syncHooks.add(fn);
  return () => syncHooks.delete(fn);
};

/**
 * Register a listener invoked whenever a sync pull/merge writes incoming
 * changes to localStorage. The callback receives the changed sync keys
 * (`{ <localKey>: true }`). Used by the sync-refresh bridge to rehydrate the
 * Zustand stores so the UI reflects merged settings and widget instances
 * immediately. Returns an unsubscribe function.
 */
const registerRefreshListener = (fn) => {
  refreshListeners.add(fn);
  return () => refreshListeners.delete(fn);
};

/** Run all registered post-sync hooks (awaiting each in turn). */
const runSyncHooks = async () => {
  let changed = false;
  for (const fn of syncHooks) {
    try {
      const result = await fn();
      if (result && result.changed) changed = true;
    } catch (err) {
      console.error('[sync] hook failed:', err.message);
    }
  }
  return { changed };
};

/**
 * Force a manual sync cycle: classify the local↔remote relationship against the
 * base, then fast-forward (pull or push) when only one side changed. A true
 * divergence is NOT auto-resolved: it's returned so the UI can offer a
 * pull/push/merge choice. Post-sync hooks (notes sync) run regardless.
 *
 * Resolves to:
 *   { changed, status: 'clean'|'pulled'|'pushed'|'diverged'|'disabled',
 *     reason: 'synced'|'no-changes'|'disabled', preview }
 */
const forceSync = async () => {
  if (!isExtension() || !enabled) {
    return { changed: false, status: 'disabled', reason: 'disabled' };
  }

  const preview = await previewSync();
  if (preview.error) {
    reportError(preview.error);
    return { changed: false, status: 'error', reason: 'error', error: preview.error, preview };
  }
  let changed = false;
  let status;

  if (preview.status === 'behind') {
    changed = (await pullSync()).changed;
    status = 'pulled';
  } else if (preview.status === 'ahead') {
    changed = (await pushSync()).changed;
    status = 'pushed';
  } else if (preview.status === 'diverged') {
    pendingConflict = preview;
    status = 'diverged';
  } else {
    status = 'clean';
  }

  const hooks = await runSyncHooks();
  lastAutoSyncAt = now(); // manual sync resets the auto-sync throttle clock

  const didChange = changed || !!hooks.changed;
  if (didChange) lastSyncAt = now();

  onChangeCallbacks.forEach((cb) => {
    try { cb('_force', null); } catch { /* ignore */ }
  });

  return {
    changed: didChange,
    status,
    reason: didChange ? 'synced' : 'no-changes',
    preview,
  };
};

/**
 * Initialize sync on app load. Re-enables silently if the user had sync on and
 * is still connected to Google Drive.
 */
const initSync = async () => {
  if (!isExtension()) return;

  let wasEnabled = false;
  try {
    wasEnabled = localStorage.getItem('sync_enabled') === 'true';
  } catch {
    /* ignore */
  }

  if (wasEnabled && syncTransport.isConnected()) {
    await enableSync({ onLoad: true });
  } else if (wasEnabled && !syncTransport.isConnected()) {
    // Token was cleared elsewhere: reset the flag so we stop trying.
    writeLocal('sync_enabled', false);
  }
};

// ── Export ────────────────────────────────────────────────────────────────────

const syncEngine = {
  enableSync,
  disableSync,
  isSyncEnabled,
  getSyncStatus,
  pushKey,
  pullSync,
  pushSync,
  mergeSync,
  // Lower-level merge primitives, exported for tests and for callers that need
  // the element-set merge (field-level LWW) rather than the whole-key adopt.
  pullFromSync,
  pushAll,
  previewSync,
  forceSync,
  initSync,
  onSyncChange,
  registerSyncHook,
  registerRefreshListener,
};

export default syncEngine;
