/**
 * Tests for `runsWithoutNewTab` in app/profiles/routines.js (added in R-05).
 *
 * The helper decides whether a routine's action can fire from the service
 * worker with the new-tab page closed: manual always runs in the page the user
 * is looking at, schedule and app fire from the SW but only for SW-capable
 * actions, and profile/location/battery are evaluated in the page.
 */
import { describe, it, expect } from 'vitest';
import { runsWithoutNewTab, SW_ROUTINE_ACTION_TYPES } from '../../../app/profiles/routines.js';

const trigger = (type) => ({ type });
const action = (type) => ({ type, params: {} });

describe('runsWithoutNewTab', () => {
  it('returns true for a manual trigger regardless of action', () => {
    expect(runsWithoutNewTab(trigger('manual'), action('setTheme'))).toBe(true);
    expect(runsWithoutNewTab(trigger('manual'), action('notify'))).toBe(true);
  });

  it('returns true for a schedule trigger with an SW-capable action', () => {
    expect(runsWithoutNewTab(trigger('schedule'), action('notify'))).toBe(true);
  });

  it('returns false for a schedule trigger with a page-only action', () => {
    expect(runsWithoutNewTab(trigger('schedule'), action('setTheme'))).toBe(false);
    expect(runsWithoutNewTab(trigger('schedule'), action('fetchJson'))).toBe(false);
  });

  it('returns false for a battery trigger', () => {
    expect(runsWithoutNewTab(trigger('battery'), action('notify'))).toBe(false);
  });

  it('returns true for an app trigger with an SW-capable action', () => {
    expect(runsWithoutNewTab(trigger('app'), action('notify'))).toBe(true);
  });

  it('returns false for a profile trigger', () => {
    expect(runsWithoutNewTab(trigger('profile'), action('notify'))).toBe(false);
  });

  it('treats exactly the SW action list as SW-capable', () => {
    expect(SW_ROUTINE_ACTION_TYPES).toEqual(['notify', 'activateProfile', 'openTab', 'openTabGroup', 'runFlow']);
    SW_ROUTINE_ACTION_TYPES.forEach((type) => {
      expect(runsWithoutNewTab(trigger('schedule'), action(type))).toBe(true);
    });
  });
});
