import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock } from '../bg/chromeMock';
import { activateProfile, listProfiles, SWITCH_DELAY_MS } from '../../../app/mcp/handlers/profiles.js';

const registry = {
  v: 1,
  activeId: 'home',
  items: [{ id: 'home', name: 'Personal' }, { id: 'work', name: 'Work', account: { email: 'a@example.com' } }],
};

let mock;
beforeEach(() => {
  mock = createChromeMock({ local: { um_profiles: registry } });
  vi.stubGlobal('chrome', mock.chrome);
  vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('profile tools', () => {
  it('lists profiles without account details', async () => {
    const list = await listProfiles();
    expect(list.map((p) => [p.id, p.active])).toEqual([['home', true], ['work', false]]);
    expect(JSON.stringify(list)).not.toContain('example.com');
  });

  it('answers first, then asks for the switch', async () => {
    await expect(activateProfile({ profile: 'Work' })).resolves.toEqual({ id: 'work', name: 'Work', pending: true });
    expect(mock.local.um_profile_request).toBeUndefined();

    await vi.advanceTimersByTimeAsync(SWITCH_DELAY_MS);
    expect(mock.local.um_profile_request).toMatchObject({ id: 'work', source: 'mcp' });
  });

  it('does nothing for the profile in use and refuses an unknown one', async () => {
    await expect(activateProfile({ profile: 'home' })).resolves.toMatchObject({ pending: false });
    await expect(activateProfile({ profile: 'nope' })).rejects.toThrow('Unknown profile');
    await vi.advanceTimersByTimeAsync(SWITCH_DELAY_MS);
    expect(mock.local.um_profile_request).toBeUndefined();
  });
});
