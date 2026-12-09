/**
 * Flow vault: AES-GCM 256 encryption with a non-extractable device key.
 *
 * The key lives in IndexedDB (`um_vault` / `keys` / `device-v1`) and never
 * leaves the device. Flows are deliberately not synced: a key from one profile
 * cannot decrypt another device's ciphertext.
 *
 * `encryptJson` uses a fresh 12-byte IV on every call and binds the caller's
 * AAD (`flow:<id>:v1`) so a ciphertext cannot be moved between flows.
 *
 * Never log plaintext, ciphertext or their lengths.
 *
 * @since 5.4.0
 */

const DB_NAME = 'um_vault';
const DB_VERSION = 1;
const STORE = 'keys';
const KEY_ID = 'device-v1';
const ALGORITHM = 'AES-GCM';

/** A typed vault failure. `code` is `missing_key` or `corrupt`. */
export class VaultError extends Error {
  constructor(code) {
    super(code === 'missing_key' ? 'The flow key is missing on this device' : 'The flow data is damaged');
    this.name = 'VaultError';
    this.code = code;
  }
}

// ─── Encoding ────────────────────────────────────────────────────────────────

function toBase64(bytes) {
  let binary = '';
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary);
}

function fromBase64(value) {
  if (typeof value !== 'string' || !value) throw new VaultError('corrupt');
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function encoder() {
  return new TextEncoder();
}

/** WebCrypto in a page or worker; throws `missing_key` when unavailable. */
function subtleCrypto() {
  const cryptoImpl = globalThis.crypto;
  if (!cryptoImpl?.subtle) throw new VaultError('missing_key');
  return cryptoImpl;
}

// ─── IndexedDB key store ─────────────────────────────────────────────────────

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined' && Boolean(indexedDB);
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new VaultError('missing_key'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new VaultError('missing_key'));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new VaultError('corrupt'));
    tx.onabort = () => reject(tx.error ?? new VaultError('corrupt'));
  });
}

const idbKeyStore = {
  async get() {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(KEY_ID);
      const value = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new VaultError('missing_key'));
      });
      return value ?? null;
    } finally {
      db.close();
    }
  },

  async add(key) {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).add(key, KEY_ID);
      await txDone(tx);
    } finally {
      db.close();
    }
  },

  async remove() {
    if (!hasIndexedDb()) return;
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(KEY_ID);
      await txDone(tx);
    } finally {
      db.close();
    }
  },
};

// ─── Vault factory ───────────────────────────────────────────────────────────

/**
 * Build a vault bound to a key store. The default store is IndexedDB; tests
 * inject an in-memory store implementing `get/add/remove`.
 *
 * @param {{get:Function,add:Function,remove?:Function}} keyStore
 */
export function createVault(keyStore) {
  let pendingKey = null;
  let pendingPromise = null;

  async function generateKey() {
    const cryptoImpl = subtleCrypto();
    return cryptoImpl.subtle.generateKey(
      { name: ALGORITHM, length: 256 },
      false, // non-extractable
      ['encrypt', 'decrypt'],
    );
  }

  async function getKey() {
    if (pendingKey) return pendingKey;
    if (pendingPromise) return pendingPromise;

    pendingPromise = (async () => {
      const existing = await keyStore.get();
      if (existing) {
        pendingKey = existing;
        return existing;
      }

      const key = await generateKey();
      try {
        await keyStore.add(key);
        pendingKey = key;
        return key;
      } catch (err) {
        // The SW and the page can both create the first key. On a constraint
        // failure the other writer won: re-read instead of overwriting.
        if (err?.name === 'ConstraintError') {
          const raced = await keyStore.get();
          if (raced) {
            pendingKey = raced;
            return raced;
          }
        }
        throw err;
      }
    })().finally(() => {
      pendingPromise = null;
    });

    return pendingPromise;
  }

  async function encryptJson(obj, aad = '') {
    const cryptoImpl = subtleCrypto();
    const key = await getKey();
    const iv = cryptoImpl.getRandomValues(new Uint8Array(12));
    const plaintext = encoder().encode(JSON.stringify(obj));
    const ciphertext = await cryptoImpl.subtle.encrypt(
      { name: ALGORITHM, iv, additionalData: encoder().encode(aad) },
      key,
      plaintext,
    );
    return { v: 1, iv: toBase64(iv), ct: toBase64(ciphertext) };
  }

  async function decryptJson(enc, aad = '') {
    const cryptoImpl = subtleCrypto();
    if (!enc || typeof enc !== 'object' || enc.v !== 1 || !enc.iv || !enc.ct) {
      throw new VaultError('corrupt');
    }
    const key = await getKey();
    if (!key) throw new VaultError('missing_key');
    let plaintext;
    try {
      plaintext = await cryptoImpl.subtle.decrypt(
        { name: ALGORITHM, iv: fromBase64(enc.iv), additionalData: encoder().encode(aad) },
        key,
        fromBase64(enc.ct),
      );
    } catch {
      throw new VaultError('corrupt');
    }
    try {
      return JSON.parse(new TextDecoder().decode(plaintext));
    } catch {
      throw new VaultError('corrupt');
    }
  }

  async function deleteKey() {
    pendingKey = null;
    await keyStore.remove?.();
  }

  return { encryptJson, decryptJson, deleteKey };
}

const defaultVault = createVault(idbKeyStore);

/** Encrypt a JSON value. Returns `{ v, iv, ct }`. */
export const encryptJson = (obj, aad) => defaultVault.encryptJson(obj, aad);
/** Decrypt a `{ v, iv, ct }` record, throwing `VaultError` on failure. */
export const decryptJson = (enc, aad) => defaultVault.decryptJson(enc, aad);
/** Remove the device key (Delete all flows). */
export const deleteVaultKey = () => defaultVault.deleteKey();

/** The AAD string for a flow payload. */
export function flowAad(id) {
  return `flow:${id}:v1`;
}

/**
 * In-memory key store for tests. Never used by app code.
 * @returns {{get:Function,add:Function,remove:Function,size:Function}}
 */
export function memoryKeyStore() {
  let key = null;
  let additions = 0;
  return {
    async get() {
      return key;
    },
    async add(next) {
      if (key) {
        const err = new Error('constraint');
        err.name = 'ConstraintError';
        throw err;
      }
      additions += 1;
      key = next;
    },
    async remove() {
      key = null;
    },
    size: () => (key ? 1 : 0),
    additions: () => additions,
  };
}
