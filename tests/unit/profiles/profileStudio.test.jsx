/**
 * Tests for `draftFromProfile` in app/components/ProfileStudio/ProfileStudio.jsx.
 *
 * Verifies the Studio builds an independent, editable draft: editable fields
 * are copied, identity fields (which only the store may set) are omitted, and
 * nested structures are deep-copied so editing the draft never mutates the
 * source `ProfileDef`.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ProfileStudio, draftFromProfile } from '../../../app/components/ProfileStudio/ProfileStudio.jsx';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore.js';
import { createPresetProfile, createDefaultProfile } from '../../../app/profiles/defaults.js';

describe('draftFromProfile', () => {
  it('copies the editable fields onto the draft', () => {
    const draft = draftFromProfile(createPresetProfile('work'));

    expect(draft.name).toBe('Work');
    expect(draft.color).toBe('Cocoa');
    expect(draft.icon).toBe('briefcase');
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

describe('Strict mode in the editor', () => {
  const strictSwitch = async ({ active }) => {
    const work = { ...createPresetProfile('work'), strict: { enabled: true } };
    useProfilesStore.setState({ profiles: [createDefaultProfile(), work], activeId: active ? work.id : 'default' });
    render(<ProfileStudio profile={work} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('tab', { name: /more/i }));
    return screen.getByRole('switch', { name: 'Strict mode' });
  };

  afterEach(cleanup);

  it('cannot be turned off there for the profile in use', async () => {
    expect((await strictSwitch({ active: true })).disabled).toBe(true);
  });

  it('can be changed for any other profile', async () => {
    expect((await strictSwitch({ active: false })).disabled).toBe(false);
  });
});

describe('leaving the editor', () => {
  const open = () => {
    const work = createPresetProfile('work');
    useProfilesStore.setState({ profiles: [createDefaultProfile(), work], activeId: 'default' });
    const onClose = vi.fn();
    render(<ProfileStudio profile={work} onClose={onClose} />);
    return { onClose, work };
  };
  const cancel = () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  const savedSites = (id) => useProfilesStore.getState().profiles.find((p) => p.id === id).blocking.sites;
  const typeSite = () => {
    fireEvent.click(screen.getByRole('tab', { name: /blocked sites/i }));
    fireEvent.change(screen.getByPlaceholderText(/\./), { target: { value: 'news.example.com' } });
  };

  afterEach(cleanup);

  it('closes at once when nothing was changed', () => {
    const { onClose } = open();
    cancel();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks before dropping a change', () => {
    const { onClose } = open();
    typeSite();
    cancel();
    expect(screen.getByRole('alertdialog', { name: 'Discard your changes?' })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('saves a site that was typed but not added', () => {
    const { work } = open();
    typeSite();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(savedSites(work.id)).toContain('news.example.com');
  });
});
