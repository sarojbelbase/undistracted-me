/** A new tab writes to storage only what is not already there. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mirrorState, writeMirror, mirrorsSettled } from '../../../app/utilities/mirrorStorage';

let stored;
let set;

beforeEach(() => {
  stored = { theme: { accent: 'blue', dark: true }, quiet: false };
  set = vi.fn(async (values) => { Object.assign(stored, values); });
  vi.stubGlobal('chrome', {
    storage: { local: { set, get: vi.fn(async () => ({ ...stored })) } },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('mirrorState', () => {
  it('writes nothing when storage already holds the values, in any key order', async () => {
    mirrorState({ theme: { dark: true, accent: 'blue' } });
    mirrorState({ quiet: false });
    await mirrorsSettled();
    expect(set).not.toHaveBeenCalled();
  });

  it('writes what differs or is missing, in one call', async () => {
    mirrorState({ quiet: true });
    mirrorState({ tasks: { pending: 0 }, theme: { accent: 'blue', dark: true } });
    await mirrorsSettled();
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith({ quiet: true, tasks: { pending: 0 } });
  });

  it('never puts an older value over one written since', async () => {
    mirrorState({ quiet: true });
    writeMirror({ quiet: false });
    await mirrorsSettled();
    expect(stored.quiet).toBe(false);
    expect(set).toHaveBeenCalledTimes(1);
  });
});
