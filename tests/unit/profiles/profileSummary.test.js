/**
 * Tests for app/components/ProfileSwitcher/profileSummary.js (T2).
 *
 * Pure functions, no React, no DOM, no storage, so they are tested directly.
 */
import { describe, it, expect } from 'vitest';
import { summarizeProfile, describeStatus } from '../../../app/components/ProfileSwitcher/profileSummary';

describe('summarizeProfile', () => {
  it('describes the default profile without listing overrides', () => {
    expect(summarizeProfile({ isDefault: true })).toBe('Your usual setup');
  });

  it('leads with blocked sites and keeps at most two facts', () => {
    const work = {
      blocking: { sites: ['a.com', 'b.com', 'c.com', 'd.com'] },
      focus: { panels: { pomodoro: true } },
      lookAway: { mode: 'on' },
    };
    expect(summarizeProfile(work)).toBe('4 sites blocked, pomodoro on');
  });

  it('uses the singular for one site', () => {
    expect(summarizeProfile({ blocking: { sites: ['a.com'] } })).toBe('1 site blocked');
  });

  it('falls back to hidden panels, then to a neutral line', () => {
    expect(summarizeProfile({ focus: { panels: { stock: false, spotify: false } } })).toBe(
      'Hides 2 panels',
    );
    expect(summarizeProfile({})).toBe('Nothing blocked');
  });
});

describe('describeStatus', () => {
  it('puts strict mode ahead of everything else', () => {
    const p = { strict: { enabled: true }, schedule: { enabled: true, start: '09:00', end: '17:00' } };
    expect(describeStatus(p)).toBe('Strict mode is on. Switching is locked.');
  });

  it('shows the schedule window when one is set', () => {
    const p = { schedule: { enabled: true, start: '09:00', end: '17:00' } };
    expect(describeStatus(p)).toBe('Scheduled 09:00 to 17:00');
  });

  it('otherwise reuses the summary', () => {
    expect(describeStatus({ blocking: { sites: ['a.com'] } })).toBe('1 site blocked');
  });
});
