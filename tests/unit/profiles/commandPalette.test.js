/** The palette's "Switch to ..." commands: one per profile that is not in use. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COMMANDS, buildProfileCommands, filterCommands } from '../../../app/components/CommandPalette/commands';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';

const PROFILES = [
  { id: 'home', name: 'Personal', color: 'Rose', account: null },
  { id: 'g1', name: 'Work', color: 'Mint', account: { email: 'sam@acme.test' } },
];
const switchTo = vi.fn();
const ids = (commands) => commands.map((c) => c.id).filter((id) => id.startsWith('switch-profile-'));

beforeEach(() => {
  vi.clearAllMocks();
  useProfilesStore.setState({ switchTo });
});

describe('profile commands', () => {
  it('leaves out the profile in use, so one profile gives none', () => {
    expect(ids(buildProfileCommands(PROFILES, 'home'))).toEqual(['switch-profile-g1']);
    expect(buildProfileCommands([PROFILES[0]], 'home')).toEqual([]);
  });

  it('says whose it is and switches', () => {
    const [work] = buildProfileCommands(PROFILES, 'home');
    expect(work).toMatchObject({ label: 'Switch to Work', description: 'sam@acme.test', color: 'Mint' });
    work.run();
    expect(switchTo).toHaveBeenCalledWith('g1', { source: 'palette' });
  });

  it('is found by name, address and "switch"', () => {
    const all = [...COMMANDS, ...buildProfileCommands(PROFILES, 'home')];
    for (const query of ['work', 'acme', 'switch']) expect(ids(filterCommands(query, all))).toEqual(['switch-profile-g1']);
    expect(filterCommands('  ', all)).toBe(all);
    expect(filterCommands('zzz-not-present', all)).toEqual([]);
  });
});
