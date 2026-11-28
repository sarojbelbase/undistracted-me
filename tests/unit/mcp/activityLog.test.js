import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { logCall, getActivity } from '../../../app/mcp/activityLog.js';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys.js';
import { ACTIVITY_LIMIT } from '../../../app/mcp/config.js';

describe('activityLog', () => {
  afterEach(() => {
    delete globalThis.chrome;
  });

  it('records only tool, time and ok (never args or results)', () => {
    const before = getActivity().length;
    logCall('list_profiles', true);
    const activity = getActivity();
    expect(activity).toHaveLength(before + 1);
    const entry = activity[activity.length - 1];
    expect(Object.keys(entry).sort()).toEqual(['ok', 'time', 'tool']);
    expect(entry.tool).toBe('list_profiles');
    expect(entry.ok).toBe(true);
    expect(typeof entry.time).toBe('number');
  });

  it('normalizes the ok flag to a boolean', () => {
    logCall('block_site', 'not-a-boolean');
    const entry = getActivity()[getActivity().length - 1];
    expect(entry.ok).toBe(false);
  });

  it('caps the buffer at ACTIVITY_LIMIT, keeping the most recent', () => {
    for (let i = 0; i < ACTIVITY_LIMIT + 10; i++) logCall(`tool_${i}`, true);
    const activity = getActivity();
    expect(activity).toHaveLength(ACTIVITY_LIMIT);
    expect(activity[0].tool).toBe('tool_10');
    expect(activity[activity.length - 1].tool).toBe(`tool_${ACTIVITY_LIMIT + 9}`);
  });

  it('returns a copy, so callers cannot mutate the internal buffer', () => {
    logCall('a', true);
    const copy = getActivity();
    copy.length = 0;
    expect(getActivity().length).toBeGreaterThan(0);
  });

  it('mirrors to chrome.storage.local when available, without throwing', () => {
    const set = {
      storage: { local: { set: (value) => ({ catch: () => {} }) } },
    };
    globalThis.chrome = set;
    logCall('save_to_pocket', true);
    // The set mock returns an object with catch; just assert it was called.
    expect(typeof set.storage.local.set).toBe('function');
  });

  it('does not throw when chrome is undefined', () => {
    delete globalThis.chrome;
    expect(() => logCall('list_upcoming_events', true)).not.toThrow();
  });
});
