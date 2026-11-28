/**
 * Light store test for the sync bridge (P1-07): the sync engine writes merged
 * profile definitions straight to localStorage (as the zustand wrapper), and
 * `syncRefresh.js` rehydrates `useProfilesStore` in response. These tests
 * exercise that rehydration path without needing the sync engine or network.
 *
 * What can go wrong:
 *  - rehydrate does not pick up definitions merged in by the sync engine.
 * The "dangling activeId" fallback itself lives in `migrateProfilesState`
 * (covered in migrate.test.js) and in the engine's `writeProfilesState`
 * (covered in syncProfiles.test.js), not in plain rehydration.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore.js';
import {
  createDefaultProfile,
  createPresetProfile,
  DEFAULT_PROFILE_ID,
} from '../../../app/profiles/defaults.js';

const resetStore = () => {
  localStorage.clear();
  useProfilesStore.setState({ profiles: [createDefaultProfile()], activeId: DEFAULT_PROFILE_ID });
};

beforeEach(() => resetStore());
afterEach(() => localStorage.clear());

describe('sync rehydration (syncRefresh bridge)', () => {
  it('picks up merged definitions written by the sync engine', async () => {
    localStorage.setItem(
      'undistracted_profiles',
      JSON.stringify({
        state: { profiles: [createDefaultProfile(), createPresetProfile('work')], activeId: 'preset_work' },
        version: 1,
      }),
    );

    await useProfilesStore.persist.rehydrate();

    const { profiles, activeId } = useProfilesStore.getState();
    expect(profiles.some((p) => p.id === 'preset_work')).toBe(true);
    expect(activeId).toBe('preset_work');
  });
});
