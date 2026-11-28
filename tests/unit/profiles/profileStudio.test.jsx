/**
 * Tests for `draftFromProfile` in app/components/ProfileStudio/ProfileStudio.jsx.
 *
 * Verifies the Studio builds an independent, editable draft: editable fields
 * are copied, identity fields (which only the store may set) are omitted, and
 * nested structures are deep-copied so editing the draft never mutates the
 * source `ProfileDef`.
 */
import { describe, it, expect } from 'vitest';
import { draftFromProfile } from '../../../app/components/ProfileStudio/ProfileStudio.jsx';
import { createPresetProfile, createDefaultProfile } from '../../../app/profiles/defaults.js';

describe('draftFromProfile', () => {
  it('copies the editable fields onto the draft', () => {
    const draft = draftFromProfile(createPresetProfile('work'));

    expect(draft.name).toBe('Work');
    expect(draft.color).toBe('Cocoa');
    expect(draft.icon).toBe('briefcase');
    expect(draft.tintCanvas).toBe(false);
    expect(draft.blocking).toEqual({
      sites: ['youtube.com', 'reddit.com', 'x.com', 'facebook.com'],
      mode: 'while-active',
    });
    expect(draft.allowAiSwitch).toBe(true);
  });

  it('omits identity fields that only the store may set', () => {
    const draft = draftFromProfile(createPresetProfile('work'));

    expect(draft.id).toBeUndefined();
    expect(draft.order).toBeUndefined();
    expect(draft.isDefault).toBeUndefined();
    expect(draft.updatedAt).toBeUndefined();
  });

  it('deep-copies nested structures so the source profile is never mutated', () => {
    const profile = createPresetProfile('quiet');
    const draft = draftFromProfile(profile);

    draft.blocking.sites.push('instagram.com');
    draft.focus.panels.pomodoro = true;
    draft.schedule.days.push(1);
    draft.widgets.layouts.lg = { x: 0, y: 0, w: 1, h: 1 };

    expect(profile.blocking.sites).toEqual([]);
    expect(profile.focus.panels.pomodoro).toBe(false);
    expect(profile.schedule.days).toEqual([]);
    expect(profile.widgets.layouts).toEqual({});
  });

  it('treats the Default profile (no overrides) like any other profile', () => {
    const draft = draftFromProfile(createDefaultProfile());

    expect(draft.name).toBe('Default');
    expect(draft.blocking).toEqual({ sites: [], mode: 'while-active' });
    expect(draft.quiet).toBeUndefined();
  });
});
