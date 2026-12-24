/**
 * Google Drive's app data folder: a private folder only this extension can see.
 *
 * Errors carry a `code`: `signed_out` and `no_access` need the user, `full`
 * needs space, `offline` fixes itself.
 */
import { getGoogleTokenState } from '../utilities/googleAuth';
import { netFetch } from '../utilities/online';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const JSON_TYPE = 'application/json';
const FIELDS = 'id,md5Checksum';

export class SyncError extends Error {
  constructor(code, detail = '') {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
  }
}

/** @param {(options?: Object) => Promise<{ token: string|null, reason?: string }>} getToken */
export function createDrive(getToken = getGoogleTokenState) {
  async function call(url, options = {}, renewed = false) {
    const { token, reason } = await getToken({ renew: renewed });
    if (!token) throw new SyncError(reason ?? 'signed_out');
    let res;
    try {
      res = await netFetch(url, {
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new SyncError('offline');
    }
    if (res.ok) return res;
    if (res.status === 404) return null;
    if (res.status === 401) {
      if (!renewed) return call(url, options, true);
      throw new SyncError('signed_out');
    }
    const body = await res.json().catch(() => ({}));
    const why = body.error?.errors?.[0]?.reason ?? '';
    if (/storageQuota/i.test(why)) throw new SyncError('full');
    if (res.status === 403 && /insufficient|permission|accessNotConfigured/i.test(why)) throw new SyncError('no_access');
    throw new SyncError('offline', `${res.status} ${why}`.trim()); // busy, limits, server trouble
  }

  const saved = async (res) => {
    if (!res) return null;
    const { id, md5Checksum } = await res.json();
    return { id, md5: md5Checksum };
  };

  return {
    async list() {
      const files = [];
      let page = '';
      do {
        const query = new URLSearchParams({
          spaces: 'appDataFolder',
          pageSize: '1000',
          fields: 'nextPageToken,files(id,name,md5Checksum,modifiedTime)',
          ...(page && { pageToken: page }),
        });
        const res = await call(`${API}?${query}`);
        if (!res) throw new SyncError('offline', 'list');
        const data = await res.json();
        files.push(...(data.files ?? []));
        page = data.nextPageToken ?? '';
      } while (page);
      return files.map((file) => ({
        id: file.id, name: file.name, md5: file.md5Checksum, at: Date.parse(file.modifiedTime) || 0,
      }));
    },

    /** The text of a file, or null when it is gone. */
    async read(id) {
      const res = await call(`${API}/${id}?alt=media`);
      return res ? res.text() : null;
    },

    async create(name, text) {
      const edge = `um${crypto.randomUUID()}`;
      const about = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: JSON_TYPE });
      const part = (content) => `--${edge}\r\nContent-Type: ${JSON_TYPE}; charset=UTF-8\r\n\r\n${content}\r\n`;
      const file = await saved(await call(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${edge}` },
        body: `${part(about)}${part(text)}--${edge}--`,
      }));
      if (!file) throw new SyncError('offline', 'create');
      return file;
    },

    /** Null when the file is gone. */
    async update(id, text) {
      return saved(await call(`${UPLOAD}/${id}?uploadType=media&fields=${FIELDS}`, {
        method: 'PATCH',
        headers: { 'Content-Type': JSON_TYPE },
        body: text,
      }));
    },

    async remove(id) {
      await call(`${API}/${id}`, { method: 'DELETE' });
    },
  };
}
