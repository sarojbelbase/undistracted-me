/**
 * Unit tests for app/components/CommandPalette/commands.jsx (P2-08).
 *
 * `buildProfileCommands` (the dynamic switch-profile list) and `filterCommands`
 * (now accepting an explicit command list) are tested against the merged static
 * + dynamic list. The applier and stores are mocked so the command shape,
 * ordering, visibility gate and filtering are verified in isolation with no
 * extension or network APIs.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  applyProfile: vi.fn(),
}));

vi.mock('../../../app/profiles/applier', () => ({
  applyProfile: mocks.applyProfile,
  APPLY_SOURCES: { MANUAL: 'manual', SCHEDULE: 'schedule', MCP: 'mcp', RESTORE: 'restore' },
}));

vi.mock('../../../app/store/useUIStore', () => ({
  useUIStore: { getState: () => ({ openSettingsDialog: vi.fn() }) },
}));

vi.mock('../../../app/store/useSettingsStore', () => ({
  useSettingsStore: {
    getState: () => ({ mode: 'light', setMode: vi.fn(), resetQuickTourSeen: vi.fn() }),
  },
}));

import {
  COMMANDS,
  buildProfileCommands,
  filterCommands,
} from '../../../app/components/CommandPalette/commands';

// Orders are deliberately shuffled so the tests prove the sort is by `order`
// (ascending), not by array position.
const PROFILES = [
  { id: 'work', name: 'Work', color: 'Strawberry', order: 3 },
  { id: 'default', name: 'Default', color: 'Matte Black', order: 0 },
  { id: 'study', name: 'Study', color: 'Blueberry', order: 1 },
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe('buildProfileCommands', () => {
  it('returns an empty list until two or more profiles exist', () => {
    expect(buildProfileCommands([], 'default')).toEqual([]);
    expect(
      buildProfileCommands([{ id: 'default', name: 'Default', color: 'Matte Black' }], 'default'),
    ).toEqual([]);
    expect(buildProfileCommands(undefined, 'default')).toEqual([]);
  });

  it('returns one command per profile, sorted by order', () => {
    const commands = buildProfileCommands(PROFILES, 'default');

    expect(commands.map((c) => c.label)).toEqual([
      'Switch to Default',
      'Switch to Study',
      'Switch to Work',
    ]);
  });

  it('marks the active profile via its description and leaves others unmarked', () => {
    const commands = buildProfileCommands(PROFILES, 'study');

    expect(commands.find((c) => c.id === 'switch-profile-study').description).toBe('Active profile');
    expect(commands.find((c) => c.id === 'switch-profile-work').description).toBeUndefined();
  });

  it('carries the profile colour and switch keywords', () => {
    const commands = buildProfileCommands(PROFILES, 'default');
    const work = commands.find((c) => c.id === 'switch-profile-work');

    expect(work.color).toBe('Strawberry');
    expect(work.keywords).toEqual(expect.arrayContaining(['Work', 'profile', 'switch', 'profiles']));
  });

  it('running a profile command switches via applyProfile with a MANUAL source', () => {
    const commands = buildProfileCommands(PROFILES, 'default');
    commands.find((c) => c.id === 'switch-profile-work').run();

    expect(mocks.applyProfile).toHaveBeenCalledTimes(1);
    expect(mocks.applyProfile).toHaveBeenCalledWith('work', { source: 'manual' });
  });
});

describe('filterCommands against the dynamic list', () => {
  const all = [...COMMANDS, ...buildProfileCommands(PROFILES, 'default')];

  it('returns the full list on an empty query', () => {
    expect(filterCommands('', all)).toBe(all);
    expect(filterCommands('   ', all)).toBe(all);
  });

  it('matches a profile command by name', () => {
    const results = filterCommands('work', all);

    expect(results.some((c) => c.id === 'switch-profile-work')).toBe(true);
    expect(results.some((c) => c.id === 'switch-profile-study')).toBe(false);
  });

  it('matches every switch command via the shared keyword', () => {
    const switches = filterCommands('switch', all).filter((c) => c.id.startsWith('switch-profile-'));

    expect(switches).toHaveLength(3);
  });

  it('keeps the static Manage Profiles command and returns nothing for a miss', () => {
    expect(all.some((c) => c.id === 'manage-profiles')).toBe(true);
    expect(filterCommands('zzz-not-present', all)).toEqual([]);
  });
});
