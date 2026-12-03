/**
 * Unit tests for the profile-schedule storage plumbing (P3-02b).
 *
 * Covers:
 *  - `_syncProfileSchedules`: the store mirrors a minimal
 *    `{ id, order, name, schedule, blocking }` slice to `um_profile_schedules`
 *    after a mutation.
 *  - The SW -> UI receive path: `chrome.storage.onChanged` for `um_profile_active`
 *    adopts the new id into the store via `setState` without echoing a mirror
 *    write (no loop).
 *  - `getBlockSource`: a real `until` for `mode === 'until-schedule-ends'`.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore.js';
import { getBlockSource } from '../../../app/profiles/blocking.js';
import {
  createDefaultProfile,
  createPresetProfile,
  DEFAULT_PROFILE_ID,
} from '../../../app/profiles/defaults.js';

const resetStore = () => {
  localStorage.clear();
  useProfilesStore.setState({
    profiles: [createDefaultProfile()],
    activeId: DEFAULT_PROFILE_ID,
  });
};

beforeEach(resetStore);

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// ────────────────────────────────────────────────────────────────────────────
// Schedule mirror
// ────────────────────────────────────────────────────────────────────────────

describe('schedule mirror', () => {
  it('writes a minimal { id, order, name, color, isDefault, schedule, blocking, quiet, strict, allowAiSwitch, routines } slice after a mutation', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });

    useProfilesStore.getState().addProfile({
      id: 'sched',
      name: 'Deep Focus',
      order: 3,
      color: 'Rose',
      icon: 'book',
      quiet: true,
      strict: { enabled: true },
      allowAiSwitch: false,
      schedule: { enabled: true, days: [1, 2, 3], start: '09:00', end: '17:00' },
      blocking: { sites: ['youtube.com'], mode: 'until-schedule-ends' },
    });

    const call = set.mock.calls.find((c) => c[0] && 'um_profile_schedules' in c[0]);
    expect(call).toBeTruthy();
    const slice = call[0].um_profile_schedules;
    expect(Array.isArray(slice)).toBe(true);

    const entry = slice.find((p) => p.id === 'sched');
    expect(entry).toBeTruthy();
    // Only the eleven fields the service worker needs, nothing else leaks out.
    expect(Object.keys(entry).sort()).toEqual([
      'allowAiSwitch',
      'blocking',
      'color',
      'id',
      'isDefault',
      'name',
      'order',
      'quiet',
      'routines',
      'schedule',
      'strict',
    ]);
    expect(entry.order).toBe(3);
    expect(entry.name).toBe('Deep Focus');
    expect(entry.color).toBe('Rose');
    expect(entry.isDefault).toBe(false);
    expect(entry.routines).toEqual([]);
    expect(entry.schedule).toEqual({
      enabled: true,
      days: [1, 2, 3],
      start: '09:00',
      end: '17:00',
    });
    expect(entry.blocking).toEqual({
      sites: ['youtube.com'],
      mode: 'until-schedule-ends',
    });
    expect(entry.quiet).toBe(true);
    expect(entry.strict).toEqual({ enabled: true });
  });

  it('mirrors the post-mutation list length', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });

    useProfilesStore.getState().addProfile('work');

    const call = set.mock.calls.find((c) => c[0] && 'um_profile_schedules' in c[0]);
    // Default + one added preset.
    expect(call[0].um_profile_schedules).toHaveLength(2);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// SW -> UI receive path
// ────────────────────────────────────────────────────────────────────────────

describe('active-id receive path', () => {
  it('adopts a schedule-driven active id without echoing a mirror write', async () => {
    const set = vi.fn();
    let handler = null;
    vi.stubGlobal('chrome', {
      storage: {
        local: { set },
        onChanged: {
          addListener: vi.fn((fn) => {
            handler = fn;
          }),
        },
      },
    });

    vi.resetModules();
    const mod = await import('../../../app/profiles/useProfilesStore.js');
    const store = mod.useProfilesStore;
    store.setState({
      profiles: [createDefaultProfile(), createPresetProfile('work')],
      activeId: DEFAULT_PROFILE_ID,
    });

    expect(handler).toBeTypeOf('function');
    // Rehydration already mirrored the initial id; clear so we assert only on
    // the receive path below.
    set.mockClear();
    handler({ um_profile_active: { newValue: 'preset_work' } }, 'local');

    expect(store.getState().activeId).toBe('preset_work');
    // No echo: the adopt uses setState, never the setActiveId mirror write.
    expect(set).not.toHaveBeenCalled();
  });

  it('ignores an identical id and a non-string value', async () => {
    let handler = null;
    vi.stubGlobal('chrome', {
      storage: {
        onChanged: {
          addListener: vi.fn((fn) => {
            handler = fn;
          }),
        },
      },
    });

    vi.resetModules();
    const mod = await import('../../../app/profiles/useProfilesStore.js');
    const store = mod.useProfilesStore;
    store.setState({ profiles: [createDefaultProfile()], activeId: DEFAULT_PROFILE_ID });

    // Same id: no-op.
    handler({ um_profile_active: { newValue: DEFAULT_PROFILE_ID } }, 'local');
    expect(store.getState().activeId).toBe(DEFAULT_PROFILE_ID);

    // Non-string: ignored.
    handler({ um_profile_active: { newValue: 42 } }, 'local');
    expect(store.getState().activeId).toBe(DEFAULT_PROFILE_ID);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// getBlockSource: until-schedule-ends
// ────────────────────────────────────────────────────────────────────────────

describe('getBlockSource until-schedule-ends', () => {
  function stubStorage(storage) {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key) =>
            typeof key === 'string' ? { [key]: storage[key] } : { ...storage },
          ),
        },
      },
    });
  }

  it('returns the schedule window end for until-schedule-ends mode', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 30, 10, 0, 0, 0)); // Monday 10:00 local

    stubStorage({
      um_profile_active_blocking: {
        id: 'work',
        sites: ['youtube.com'],
        mode: 'until-schedule-ends',
      },
      um_profile_schedules: [
        {
          id: 'work',
          order: 1,
          name: 'Work',
          schedule: { enabled: true, days: [1], start: '09:00', end: '17:00' },
          blocking: { sites: ['youtube.com'], mode: 'until-schedule-ends' },
        },
      ],
    });

    const result = await getBlockSource('https://www.youtube.com/watch?v=1');

    expect(result.source).toBe('profile');
    expect(result.profileId).toBe('work');
    expect(result.until).toBe(new Date(2026, 10, 30, 17, 0, 0, 0).getTime());
  });

  it('returns null until for while-active mode', async () => {
    stubStorage({
      um_profile_active_blocking: {
        id: 'work',
        sites: ['youtube.com'],
        mode: 'while-active',
      },
      um_profile_schedules: [
        {
          id: 'work',
          order: 1,
          name: 'Work',
          schedule: { enabled: true, days: [1], start: '09:00', end: '17:00' },
          blocking: { sites: ['youtube.com'], mode: 'while-active' },
        },
      ],
    });

    const result = await getBlockSource('youtube.com');

    expect(result).toEqual({ source: 'profile', profileId: 'work', until: null });
  });

  it('returns null until when the schedule mirror has no matching entry', async () => {
    stubStorage({
      um_profile_active_blocking: {
        id: 'work',
        sites: ['youtube.com'],
        mode: 'until-schedule-ends',
      },
      um_profile_schedules: [],
    });

    const result = await getBlockSource('youtube.com');

    expect(result).toEqual({ source: 'profile', profileId: 'work', until: null });
  });
});
