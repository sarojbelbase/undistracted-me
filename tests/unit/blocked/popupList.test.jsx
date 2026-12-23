/**
 * The popup's blocked list must show a running block, not the daily limit
 * underneath it.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { BlockedSitesSection } from '../../../app/components/Popup/BlockedSitesSection';

const daily = { domain: 'twitter.com', dailyLimitMinutes: 45, dailyAnchor: Date.now() };
const show = (entry) => {
  localStorage.setItem('blocked_sites', JSON.stringify([entry]));
  render(<BlockedSitesSection />);
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('popup blocked list', () => {
  it('shows the daily allowance of a site that is only limited', () => {
    show(daily);
    expect(screen.getByText('45m/day')).toBeInTheDocument();
  });

  it('shows the time left of a block on top of a daily limit', () => {
    show({ ...daily, infinite: false, blockedUntil: Date.now() + 10 * 60_000 });
    expect(screen.getByText('10m')).toBeInTheDocument();
  });
});
