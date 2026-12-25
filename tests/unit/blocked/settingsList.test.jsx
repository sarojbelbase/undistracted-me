/**
 * Settings > Blocked sites must show a running block, not the daily limit
 * underneath it.
 */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { act, render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { BlockedSites } from '../../../app/components/settings/BlockedSites';
import { useSettingsStore } from '../../../app/store';
import { getBlockedSites } from '../../../app/utilities/siteBlocker';

const daily = { domain: 'twitter.com', dailyLimitMinutes: 45, dailyAnchor: Date.now() };
const show = (entry) => {
  localStorage.setItem('blocked_sites', JSON.stringify([entry]));
  render(<BlockedSites />);
};
/** The service worker's usage mirror, as the list reads it. */
const usageMirror = (usedMs) => {
  const record = { [daily.domain]: { anchorTs: daily.dailyAnchor, usedMs } };
  globalThis.chrome = { storage: { local: { get: () => Promise.resolve({ um_daily_usage: record }) } } };
};

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete globalThis.chrome;
  act(() => useSettingsStore.getState().setStrictBlocking(false));
});

describe('settings blocked list', () => {
  it('shows the daily allowance of a site that is only limited', () => {
    show(daily);
    expect(screen.getByText('45m a day')).toBeInTheDocument();
  });

  it('shows how much of the daily allowance is used', async () => {
    usageMirror(12 * 60_000);
    show(daily);
    expect(await screen.findByText('12m of 45m used')).toBeInTheDocument();
    expect(screen.getByText('33m left')).toBeInTheDocument();
  });

  it('says when a site that used up its allowance opens again', async () => {
    usageMirror(45 * 60_000);
    show(daily);
    const reset = new Date(daily.dailyAnchor + 24 * 60 * 60_000)
      .toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    expect(await screen.findByText(`Opens again at ${reset}`)).toBeInTheDocument();
  });

  it('shows the end of a block running on top of a daily limit', () => {
    const now = Date.now();
    show({ ...daily, infinite: false, totalDurationMs: 10 * 60_000, blockedUntil: now + 10 * 60_000 });
    expect(screen.getByText(/^Until /)).toBeInTheDocument();
    expect(screen.queryByText('45m a day')).toBeNull();
  });
});

const forever = { domain: 'reddit.com', infinite: true, blockedUntil: null };
const press = (name, within_ = screen) => fireEvent.click(within_.getByRole('button', { name }));
const settle = (run) => act(async () => { run(); });
const domains = () => getBlockedSites().map((s) => s.domain);

describe('adding a site', () => {
  it('asks which sites, then how long, and blocks them all', async () => {
    render(<BlockedSites />);
    press('Add site');
    const dialog = within(screen.getByRole('dialog', { name: 'Block a site' }));
    expect(dialog.getByRole('button', { name: 'Next: How long' }).disabled).toBe(true);
    fireEvent.change(dialog.getByRole('textbox', { name: 'Address' }), { target: { value: 'https://www.a.com/x' } });
    press('TikTok', dialog);
    press('Next: How long', dialog);
    fireEvent.click(await dialog.findByRole('radio', { name: 'Forever' }));
    await settle(() => press('Block', dialog));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(domains()).toEqual(['a.com', 'tiktok.com']);
    expect(getBlockedSites().every((s) => s.infinite)).toBe(true);
    expect(screen.getAllByText('Until you remove it')).toHaveLength(2);
  });

  it('says what is wrong with an address when it is finished', () => {
    render(<BlockedSites />);
    press('Add site');
    const address = screen.getByRole('textbox', { name: 'Address' });
    fireEvent.change(address, { target: { value: 'localhost' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Next: How long' }).disabled).toBe(true);
    fireEvent.change(address, { target: { value: 'localhost ' } });
    expect(screen.getByRole('alert').textContent).toContain('localhost');
  });
});

describe('changing and removing', () => {
  it('opens with the rule the site has and saves another', async () => {
    show(forever);
    press('Change reddit.com');
    const dialog = within(screen.getByRole('dialog', { name: 'Change reddit.com' }));
    expect(dialog.getByRole('radio', { name: 'Forever' })).toBeChecked();
    fireEvent.click(dialog.getByRole('radio', { name: 'Daily limit' }));
    fireEvent.click(dialog.getByRole('radio', { name: '1 hour' }));
    await settle(() => press('Save', dialog));
    expect(screen.getByText('1h a day')).toBeInTheDocument();
  });

  it('does not start the 24 hours over when nothing was changed', async () => {
    show({ ...daily, dailyAnchor: 5 });
    press('Change twitter.com');
    expect(screen.getByRole('radio', { name: '45m' })).toBeChecked();
    await settle(() => press('Save'));
    expect(getBlockedSites()[0].dailyAnchor).toBe(5);
  });

  it('removes at once and hands the focus on', async () => {
    show(forever);
    await settle(() => press('Unblock reddit.com'));
    expect(domains()).toEqual([]);
    expect(screen.getByRole('button', { name: 'Add site' })).toHaveFocus();
  });

  it('offers neither while the list is locked, but more sites can be added', () => {
    act(() => useSettingsStore.getState().setStrictBlocking(true));
    show(forever);
    // Both are still there, behind a lock that says why.
    for (const button of screen.getAllByRole('button', { name: /^(Change|Unblock)(?!.*locked)/ })) {
      expect(button.closest('[inert]')).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: /reddit\.com: locked\. You locked the list/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add site' })).toBeInTheDocument();
  });
});
