/** The transport says "no such file" only when Drive really answered that. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { syncTransport } from '../../../app/utilities/syncTransport';

const auth = vi.hoisted(() => ({ token: vi.fn() }));
vi.mock('../../../app/utilities/googleAuth', () => ({
  getGoogleAuthToken: auth.token,
  getGoogleUserProfile: vi.fn(),
  isGoogleAuthAvailable: () => true,
}));

const listing = (files) => ({ ok: true, status: 200, json: async () => ({ files }) });

beforeEach(() => {
  auth.token.mockReset().mockResolvedValue('t');
});

afterEach(() => vi.unstubAllGlobals());

describe('syncTransport reads', () => {
  it('reports a missing file only when the listing is empty', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => listing([])));
    expect(await syncTransport.readManifest()).toEqual({ notFound: true });
  });

  it.each([
    ['the server fails', () => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })))],
    ['the network is down', () => vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }))],
    ['the token goes away before the listing', () => {
      auth.token.mockResolvedValueOnce('t').mockRejectedValue(new Error('signed out'));
      vi.stubGlobal('fetch', vi.fn(async () => listing([])));
    }],
    ['the token goes away before the download', () => {
      auth.token.mockResolvedValueOnce('t').mockResolvedValueOnce('t').mockRejectedValue(new Error('signed out'));
      vi.stubGlobal('fetch', vi.fn(async () => listing([{ id: 'f1' }])));
    }],
  ])('returns null, not "missing", when %s', async (_why, arrange) => {
    arrange();
    expect(await syncTransport.readShard('data')).toBeNull();
  });
});

describe('syncTransport.remoteSignature', () => {
  const file = (name, md5Checksum, id = name) => ({ id, name: `undistracted-me-sync-v4-${name}.json`, md5Checksum });
  const sign = (body) => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => body })));
    return syncTransport.remoteSignature();
  };

  it('changes with any shard and ignores notes', async () => {
    const before = await sign({ files: [file('manifest', 'a'), file('data', 'b')] });
    const note = { id: 'n', name: 'undistracted-me-note-n.json', md5Checksum: 'z' };

    expect(await sign({ files: [file('data', 'b'), note, file('manifest', 'a')] })).toBe(before);
    expect(await sign({ files: [file('manifest', 'a'), file('data', 'c')] })).not.toBe(before);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['there is nothing to list', { files: [] }],
    ['the list is cut off', { files: [file('data', 'b')], nextPageToken: 'more' }],
    ['a file has no checksum', { files: [{ id: 'x', name: 'undistracted-me-sync-v4-data.json' }] }],
  ])('vouches for nothing when %s', async (_why, body) => {
    expect(await sign(body)).toBeNull();
  });
});
