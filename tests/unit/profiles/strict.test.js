/**
 * Unit tests for app/profiles/strict.js.
 *
 * The pure helpers (`isProfileStrict`, `isActiveProfileStrict`) are exercised
 * directly. `getActiveProfileStrictFromStorage` is tested with a stubbed
 * chrome.storage.local so the guarded chrome access and the mirror matching are
 * covered without any extension API.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isProfileStrict,
  isActiveProfileStrict,
  getActiveProfileStrictFromStorage,
} from '../../../app/profiles/strict.js';

describe('isProfileStrict', () => {
  it('returns true only for strict.enabled === true', () => {
    expect(isProfileStrict({ strict: { enabled: true } })).toBe(true);
  });

  it('returns false for strict.enabled === false', () => {
    expect(isProfileStrict({ strict: { enabled: false } })).toBe(false);
  });

  it('returns false when strict is missing or malformed', () => {
    expect(isProfileStrict(undefined)).toBe(false);
    expect(isProfileStrict(null)).toBe(false);
    expect(isProfileStrict({})).toBe(false);
    expect(isProfileStrict({ strict: {} })).toBe(false);
    expect(isProfileStrict({ strict: { enabled: undefined } })).toBe(false);
    expect(isProfileStrict({ strict: { enabled: 'true' } })).toBe(false);
  });
});

describe('isActiveProfileStrict', () => {
  const profiles = [
    { id: 'default', name: 'Default', strict: { enabled: false } },
    { id: 'work', name: 'Work', strict: { enabled: true } },
  ];

  it('matches the active id to a strict profile', () => {
    expect(isActiveProfileStrict('work', profiles)).toBe(true);
  });

  it('returns false when the active profile is not strict', () => {
    expect(isActiveProfileStrict('default', profiles)).toBe(false);
  });

  it('returns false when the active id is missing from the list', () => {
    expect(isActiveProfileStrict('ghost', profiles)).toBe(false);
  });

  it('returns false for an empty or undefined list', () => {
    expect(isActiveProfileStrict('work', [])).toBe(false);
    expect(isActiveProfileStrict('work', undefined)).toBe(false);
    expect(isActiveProfileStrict(undefined, profiles)).toBe(false);
  });
});

describe('getActiveProfileStrictFromStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubStorage(local) {
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (keys) =>
            Array.isArray(keys)
              ? Object.fromEntries(keys.map((k) => [k, local[k]]))
              : { [keys]: local[keys] },
          ),
        },
      },
    });
  }

  it('returns true when the active mirror is strict', async () => {
    stubStorage({
      um_profile_active: 'work',
      um_profile_schedules: [
        { id: 'default', strict: { enabled: false } },
        { id: 'work', strict: { enabled: true } },
      ],
    });

    await expect(getActiveProfileStrictFromStorage()).resolves.toBe(true);
  });

  it('returns false when the active mirror is not strict', async () => {
    stubStorage({
      um_profile_active: 'default',
      um_profile_schedules: [
        { id: 'default', strict: { enabled: false } },
        { id: 'work', strict: { enabled: true } },
      ],
    });

    await expect(getActiveProfileStrictFromStorage()).resolves.toBe(false);
  });

  it('returns false when the active id has no mirror entry', async () => {
    stubStorage({
      um_profile_active: 'ghost',
      um_profile_schedules: [{ id: 'work', strict: { enabled: true } }],
    });

    await expect(getActiveProfileStrictFromStorage()).resolves.toBe(false);
  });

  it('returns false when chrome is unavailable', async () => {
    // chrome is undefined in this jsdom test env by default.
    await expect(getActiveProfileStrictFromStorage()).resolves.toBe(false);
  });
});
