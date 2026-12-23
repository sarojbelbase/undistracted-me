/**
 * Settings > Blocked sites must show a running block, not the daily limit
 * underneath it.
 */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { BlockedSites } from '../../../app/components/settings/BlockedSites';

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
