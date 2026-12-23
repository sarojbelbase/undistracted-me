/** When sync runs, what it says, and the Drive calls under it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cycle = vi.hoisted(() => ({ runCycle: vi.fn() }));
vi.mock('../../../app/sync/cycle', () => cycle);
vi.mock('../../../app/components/ui/Snackbar', () => ({ snackbar: vi.fn() }));

import { snackbar } from '../../../app/components/ui/Snackbar';
import { SyncError, createDrive } from '../../../app/sync/drive';
import { edited, hasUnsent, startSync, stopSync, syncNow } from '../../../app/sync/engine';
import { tellProblems } from '../../../app/sync/tellProblems';
import { useSyncStore } from '../../../app/sync/useSyncStore';

const state = () => useSyncStore.getState().state;
const rounds = () => cycle.runCycle.mock.calls.length;
const ok = { newer: false, first: false };

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  cycle.runCycle.mockReset().mockResolvedValue(ok);
  snackbar.mockClear();
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  await startSync('g1');
});
afterEach(() => {
  stopSync();
  vi.useRealTimers();
});

describe('when it runs', () => {
  it('starts with a round, then one every half minute', async () => {
    expect(rounds()).toBe(1);
    expect(state()).toBe('idle');
    await vi.advanceTimersByTimeAsync(33_000);
    expect(rounds()).toBe(2);
  });

  it('gathers edits, but does not put them off for ever', async () => {
    for (let i = 0; i < 8; i += 1) {
      edited();
      await vi.advanceTimersByTimeAsync(1_000);
    }
    expect(rounds()).toBe(1);
    expect(hasUnsent()).toBe(true);
    for (let i = 0; i < 3; i += 1) {
      edited();
      await vi.advanceTimersByTimeAsync(1_000);
    }
    expect(rounds()).toBe(2);
  });

  it('runs once more for a call during a round, however many there are', async () => {
    let finish;
    cycle.runCycle.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const first = syncNow();
    const rest = [syncNow(), syncNow(), syncNow()];
    finish(ok);
    await Promise.all([first, ...rest]);
    expect(rounds()).toBe(3);
  });

  it('asks less and less often while Drive does not answer', async () => {
    cycle.runCycle.mockRejectedValue(new SyncError('offline'));
    await syncNow();
    expect(state()).toBe('offline');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(rounds()).toBeLessThan(8);
    cycle.runCycle.mockResolvedValue(ok);
    globalThis.dispatchEvent(new Event('offline'));
    globalThis.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(10);
    expect(state()).toBe('idle');
  });

  it('stops asking when only the user can help', async () => {
    cycle.runCycle.mockRejectedValue(new SyncError('signed_out'));
    await syncNow();
    const before = rounds();
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(rounds()).toBe(before);
    expect(state()).toBe('signed_out');
  });

  it('forgets a round that ends after sync was stopped', async () => {
    let finish;
    cycle.runCycle.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const round = syncNow();
    stopSync();
    finish(ok);
    await round;
    expect(state()).toBe('off');
    edited();
    expect(hasUnsent()).toBe(false);
  });
});

it('tells the user once that sync stopped, and again after it worked', async () => {
  const stop = tellProblems();
  const set = (next) => useSyncStore.setState({ state: next });
  set('offline');
  expect(snackbar).not.toHaveBeenCalled();
  set('full');
  set('syncing');
  set('full');
  expect(snackbar).toHaveBeenCalledTimes(1);
  set('idle');
  set('full');
  expect(snackbar).toHaveBeenCalledTimes(2);
  stop();
});

describe('Drive', () => {
  const reply = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  const refusal = (reason) => ({ error: { errors: [{ reason }] } });
  const token = vi.fn();
  const drive = createDrive(token);
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    token.mockReset().mockResolvedValue({ token: 't' });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads every page of the list, from the private folder', async () => {
    const file = (id) => ({ id, name: id, md5Checksum: 'm', modifiedTime: '2026-01-01T00:00:00Z' });
    fetch.mockResolvedValueOnce(reply(200, { files: [file('a')], nextPageToken: 'n' }))
      .mockResolvedValueOnce(reply(200, { files: [file('b')] }));
    expect((await drive.list()).map((f) => f.id)).toEqual(['a', 'b']);
    expect(fetch.mock.calls[0][0]).toContain('spaces=appDataFolder');
    expect(fetch.mock.calls[1][0]).toContain('pageToken=n');
  });

  it('renews a refused token once', async () => {
    fetch.mockResolvedValueOnce(reply(401, {})).mockResolvedValueOnce(reply(200, 'text'));
    expect(await drive.read('a')).toBe('text');
    expect(token).toHaveBeenLastCalledWith({ renew: true });
    fetch.mockImplementation(async () => reply(401, {}));
    await expect(drive.read('a')).rejects.toMatchObject({ code: 'signed_out' });
  });

  it.each([
    [403, 'storageQuotaExceeded', 'full'],
    [403, 'insufficientPermissions', 'no_access'],
    [403, 'userRateLimitExceeded', 'offline'],
    [500, 'backendError', 'offline'],
  ])('%i %s means %s', async (status, reason, code) => {
    fetch.mockResolvedValue(reply(status, refusal(reason)));
    await expect(drive.update('a', '{}')).rejects.toMatchObject({ code });
  });

  it('gives null for a file that is gone, and a network fault is offline', async () => {
    fetch.mockResolvedValueOnce(reply(404, {}));
    expect(await drive.read('a')).toBeNull();
    fetch.mockRejectedValueOnce(new TypeError('failed'));
    await expect(drive.list()).rejects.toMatchObject({ code: 'offline' });
  });
});
