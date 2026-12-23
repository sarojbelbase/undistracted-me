/**
 * SyncTransport: the swappable cross-device sync backend.
 *
 * Dependency-injection seam: `syncEngine.js` and `notesSync.js` depend ONLY on
 * this interface, never on a concrete service. To switch backends (Google Drive
 * → Dropbox → anything), change this file's internals only: the callers, their
 * merge logic, and the UI all keep calling the same methods.
 *
 * Current implementation: Google Drive `appDataFolder` (hidden, per-app), using
 * the app's existing Google OAuth (`scope: drive.appdata`).
 *
 * Interface:
 *   isAvailable() / isConnected() / connect() / disconnect() / getProfile() / getUrl()
 *   remoteSignature()                       (changes when any synced file does)
 *   readManifest() / writeManifest(payload)
 *   readShard(name) / writeShard(name, payload)
 *   readConfig() / writeConfig(payload)    (legacy v3 config: migration only)
 *   writeConfigBackup(payload)              (v3 → .v3.bak rollback copy)
 *   readNote(fileId) / writeNote(payload, fileId) / deleteNote(fileId)
 */

import {
  getGoogleAuthToken,
  getGoogleUserProfile,
  isGoogleAuthAvailable,
} from "./googleAuth";

/** Schema version of the sync payload: shared with syncEngine. */
export const SYNC_SCHEMA_VERSION = 4;

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";

/** Legacy single-file config (v3). v4 reads it only during migration, then stubs it. */
const CONFIG_FILENAME = "undistracted-me-sync.json";
/** v3 payload preserved under this name for 30 days after migration (rollback safety). */
const CONFIG_BACKUP_FILENAME = "undistracted-me-sync.json.v3.bak";
/** v4 manifest: shard names + per-shard rev/hash + device registry + schema version. */
const MANIFEST_FILENAME = "undistracted-me-sync-v4-manifest.json";
/** v4 shard files: `undistracted-me-sync-v4-<name>.json` (one per shard). */
const SHARD_FILENAME_PREFIX = "undistracted-me-sync-v4-";
const NOTE_FILENAME_PREFIX = "undistracted-me-note-";
const MIME_JSON = "application/json";

const CONNECTED_FLAG = "drive_sync_connected";

// ── low-level helpers ──────────────────────────────────────────────────────────

/** A valid Google access token, or null. */
async function token() {
  try {
    return await getGoogleAuthToken(false);
  } catch {
    return null;
  }
}

/** Find the first file in appDataFolder matching `name` (or null). Throws when
 *  Drive cannot be asked: null always means "there is no such file". */
async function findFile(name) {
  const t = await token();
  if (!t) throw new Error("Not signed in to Google");
  const q = name ? `name='${name}'` : undefined;
  let url = `${DRIVE_API}/files?spaces=appDataFolder&pageSize=1`;
  if (q) url += `&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${t}` } });
  if (!res.ok) throw new Error(`Drive list failed (${res.status})`);
  const data = await res.json();
  return data.files?.[0] ?? null;
}

/** Raw file content as text, or null on 404. */
async function getFileContent(fileId) {
  const t = await token();
  if (!t) throw new Error("Not signed in to Google");
  const res = await fetch(`${DRIVE_API}/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${t}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Drive read failed (${res.status})`);
  return res.text();
}

/** Create a file in appDataFolder; returns its id. */
async function createFile(name, content, mimeType) {
  const t = await getGoogleAuthToken(false);
  const boundary = `um${Date.now()}${Math.random().toString(36).slice(2)}`;
  const meta = JSON.stringify({ name, parents: ["appDataFolder"], mimeType });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${meta}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n` +
    `${content}\r\n--${boundary}--`;
  const res = await fetch(`${DRIVE_UPLOAD}?uploadType=multipart`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${t}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!res.ok) {
    const b = await res.json().catch(() => ({}));
    throw new Error(
      `Drive create failed (${res.status}): ${b.error?.message || res.statusText}`,
    );
  }
  const data = await res.json();
  return data.id;
}

/** Overwrite a file's content; returns the file id. */
async function updateFileContent(fileId, content, mimeType) {
  const t = await getGoogleAuthToken(false);
  const res = await fetch(`${DRIVE_UPLOAD}/${fileId}?uploadType=media`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${t}`, "Content-Type": mimeType },
    body: content,
  });
  if (!res.ok) throw new Error(`Drive update failed (${res.status})`);
  return fileId;
}

/** Best-effort delete of a file. */
async function deleteFile(fileId) {
  const t = await token();
  if (!t) return;
  await fetch(`${DRIVE_API}/files/${fileId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${t}` },
  });
}

/** Shard name → deterministic appDataFolder filename. */
function shardFilename(name) {
  return `${SHARD_FILENAME_PREFIX}${name}.json`;
}

/**
 * Read a named file's parsed JSON. Resolves to `{ notFound: true }` when the
 * file is absent, or null when disconnected/unreadable.
 *
 * @since 4.8.0
 */
async function readNamedFile(name) {
  if (!(await token())) return null;
  try {
    const file = await findFile(name);
    if (!file) return { notFound: true };
    const content = await getFileContent(file.id);
    if (content == null) return { notFound: true };
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * Persist a JSON payload to a named file (create-or-update by deterministic name).
 *
 * @since 4.8.0
 */
async function writeNamedFile(name, payload) {
  const content = JSON.stringify(payload);
  const file = await findFile(name);
  if (!file) await createFile(name, content, MIME_JSON);
  else await updateFileContent(file.id, content, MIME_JSON);
}

// ── public transport interface ────────────────────────────────────────────────

export const syncTransport = {
  isAvailable: () => isGoogleAuthAvailable(),

  isConnected: () => {
    try {
      return localStorage.getItem(CONNECTED_FLAG) === "1";
    } catch {
      return false;
    }
  },

  /** Interactive connect: prompts for the Drive scope, then marks connected. */
  connect: async () => {
    await getGoogleAuthToken(true);
    syncTransport.setConnected(true);
    return getGoogleUserProfile();
  },

  /** Set/clear the connected flag (used by the Google store after OAuth). */
  setConnected: (flag) => {
    try {
      if (flag) localStorage.setItem(CONNECTED_FLAG, "1");
      else localStorage.removeItem(CONNECTED_FLAG);
    } catch {
      /* ignore */
    }
  },

  disconnect: async () => {
    try {
      localStorage.removeItem(CONNECTED_FLAG);
    } catch {
      /* ignore */
    }
  },

  getProfile: () => getGoogleUserProfile(),

  /** Drive's appDataFolder is hidden: there is no browsable link. */
  getUrl: async () => null,

  /**
   * One line that changes whenever the manifest or a shard does (names, ids and
   * checksums, from a single list call). Null when Drive cannot vouch for it.
   */
  remoteSignature: async () => {
    const t = await token();
    if (!t) return null;
    try {
      const res = await fetch(
        `${DRIVE_API}/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,md5Checksum)`,
        { headers: { Authorization: `Bearer ${t}` } },
      );
      if (!res.ok) return null;
      const { files = [], nextPageToken } = await res.json();
      const synced = files.filter((f) => f.name?.startsWith(SHARD_FILENAME_PREFIX));
      if (nextPageToken || !synced.length || synced.some((f) => !f.md5Checksum)) return null;
      return synced.map((f) => `${f.name}:${f.id}:${f.md5Checksum}`).sort().join('|');
    } catch {
      return null;
    }
  },

  /**
   * Read the legacy v3 config payload. Resolves to the parsed JSON object,
   * `{ notFound: true }` when no config file exists, or null when
   * disconnected/unreadable. v4 reads this only during migration.
   */
  readConfig: async () => readNamedFile(CONFIG_FILENAME),

  /** Persist the legacy config filename (v4 migration uses this to write the stub). */
  writeConfig: async (payload) => writeNamedFile(CONFIG_FILENAME, payload),

  /**
   * Read the v4 manifest payload. Resolves to the parsed JSON object,
   * `{ notFound: true }` when no manifest exists, or null when disconnected.
   *
   * @since 4.8.0
   */
  readManifest: async () => readNamedFile(MANIFEST_FILENAME),

  /**
   * Persist the v4 manifest payload (create-or-update by deterministic name).
   *
   * @since 4.8.0
   */
  writeManifest: async (payload) => writeNamedFile(MANIFEST_FILENAME, payload),

  /**
   * Read one shard's parsed JSON. Resolves to the parsed payload, `{ notFound:
   * true }` when the shard file is absent, or null when disconnected.
   *
   * @since 4.8.0
   */
  readShard: async (name) => readNamedFile(shardFilename(name)),

  /**
   * Persist one shard payload (create-or-update by deterministic name).
   *
   * @since 4.8.0
   */
  writeShard: async (name, payload) => writeNamedFile(shardFilename(name), payload),

  /**
   * Persist the v3 config payload to the `.v3.bak` rollback copy (migration only).
   *
   * @since 4.8.0
   */
  writeConfigBackup: async (payload) => writeNamedFile(CONFIG_BACKUP_FILENAME, payload),

  /** Read a note payload (raw parsed JSON), or null. */
  readNote: async (fileId) => {
    if (!fileId) return null;
    try {
      const content = await getFileContent(fileId);
      return content == null ? null : JSON.parse(content);
    } catch {
      return null;
    }
  },

  /** Create-or-update a note payload; returns the file id. */
  writeNote: async (payload, existingFileId) => {
    const name = `${NOTE_FILENAME_PREFIX}${payload.id}.json`;
    const content = JSON.stringify(payload);
    if (existingFileId) {
      return updateFileContent(existingFileId, content, MIME_JSON);
    }
    return createFile(name, content, MIME_JSON);
  },

  deleteNote: async (fileId) => {
    if (fileId) await deleteFile(fileId).catch(() => {});
  },
};

export default syncTransport;
