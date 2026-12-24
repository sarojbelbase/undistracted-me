/** Coming from 5.x, and switches the service worker asks for. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { migrateOldProfiles } from '../../../app/profiles/fromV5';
import { REQUEST_KEY } from '../../../app/profiles/keys';
import { watchRequests } from '../../../app/profiles/requests';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';

let disk;
let listeners;
beforeEach(() => {
  localStorage.clear();
  disk = {};
  listeners = new Set();
  globalThis.chrome = {
    storage: {
      local: {
        get: async (keys) => Object.fromEntries([keys].flat().filter((k) => k in disk).map((k) => [k, disk[k]])),
        set: async (values) => { Object.assign(disk, values); },
        remove: vi.fn(async (keys) => { [keys].flat().forEach((k) => delete disk[k]); }),
      },
      onChanged: { addListener: (fn) => listeners.add(fn), removeListener: (fn) => listeners.delete(fn) },
    },
  };
});
afterEach(() => vi.useRealTimers());

describe('earlier profiles', () => {
  const routine = (id, ...types) => ({
    id, name: id, enabled: true,
    trigger: { type: 'schedule', days: [1], time: '09:00' },
    actions: types.map((type) => ({ type, params: {} })),
  });
  const store = (state) => localStorage.setItem('undistracted_profiles', JSON.stringify({ state, version: 3 }));
  const routines = () => JSON.parse(localStorage.getItem('um_routines') ?? '[]');

  it('go, their routines stay without the steps that named a profile', () => {
    store({ activeId: 'b', profiles: [
      { id: 'a', routines: [routine('one', 'openTab', 'activateProfile'), routine('gone', 'activateProfile')] },
      { id: 'b', routines: [routine('two', 'openTab')] },
    ] });
    localStorage.setItem('undistracted_settings', '{"state":{"accent":"Mint"}}');
    migrateOldProfiles();
    expect(routines().map((r) => r.id)).toEqual(['two', 'one']);
    expect(routines()[1].actions.map((a) => a.type)).toEqual(['openTab']);
    expect(localStorage.getItem('undistracted_profiles')).toBeNull();
    expect(localStorage.getItem('undistracted_settings')).toContain('Mint');
  });

  it('do not replace routines made since, and unreadable ones do no harm', () => {
    localStorage.setItem('um_routines', '[{"id":"mine"}]');
    store({ profiles: [{ id: 'a', routines: [routine('one', 'openTab')] }] });
    migrateOldProfiles();
    expect(routines()).toEqual([{ id: 'mine' }]);
    localStorage.setItem('undistracted_profiles', '{oops');
    expect(migrateOldProfiles).not.toThrow();
  });
});

describe('a switch asked for by the service worker', () => {
  const switchTo = vi.fn();
  beforeEach(() => {
    switchTo.mockReset();
    useProfilesStore.setState({
      switchTo, load: async () => {}, activeId: 'home', profiles: [{ id: 'home' }, { id: 'g1' }],
    });
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

  it('that waited for a page is done when one opens', async () => {
    disk[REQUEST_KEY] = { id: 'g1', at: Date.now(), source: 'mcp' };
    watchRequests()();
    await settle();
    expect(switchTo).toHaveBeenCalledWith('g1', { source: 'mcp' });
    expect(listeners.size).toBe(0);
  });

  it.each([
    ['old', { id: 'g1', at: Date.now() - 13 * 3_600_000 }],
    ['for a profile that is gone', { id: 'g9', at: Date.now() }],
    ['for the one in use', { id: 'home', at: Date.now() }],
  ])('that is %s is dropped', async (_name, request) => {
    disk[REQUEST_KEY] = request;
    watchRequests();
    await settle();
    expect(switchTo).not.toHaveBeenCalled();
    expect(disk).toEqual({});
  });
});
