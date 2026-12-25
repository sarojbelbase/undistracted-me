/**
 * The blocked page must show the block that is really running: otherwise it
 * "redirects" into the same rule over and over.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { createChromeMock } from '../bg/chromeMock';

const NOW = new Date(2026, 11, 21, 10, 0, 0).getTime();
const HOUR = 60 * 60_000;

const daily = { domain: 'twitter.com', dailyLimitMinutes: 45, dailyAnchor: NOW - HOUR };
const running = (minutes) => ({ infinite: false, blockedUntil: NOW + minutes * 60_000, totalDurationMs: minutes * 60_000 });

const stored = () => JSON.parse(localStorage.getItem('blocked_sites') ?? '[]');

const realWait = () => new Promise((resolve) => setTimeout(resolve, 20));

/** Open the page for `domain`. `list` is the page's own copy, `mirror` the worker's. */
async function open(domain, { list = [], mirror = list, wait = realWait } = {}) {
  localStorage.setItem('blocked_sites', JSON.stringify(list));
  vi.stubGlobal('chrome', createChromeMock({ local: { blocked_sites: mirror } }).chrome);
  window.history.replaceState({}, '', `/entries/blocked.html?d=${domain}`);
  vi.resetModules();
  const { default: BlockedPage } = await import('../../../app/blocked/BlockedPage.jsx');
  render(<BlockedPage />);
  await act(wait);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network is off in tests'))));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('blocked page', () => {
  it('counts down a timed block on a site that also has a daily limit', async () => {
    await open('twitter.com', { list: [{ ...daily, ...running(30) }] });

    expect(screen.getByText('30:00')).toBeInTheDocument();
    expect(screen.queryByText('Redirecting now')).not.toBeInTheDocument();
    expect(stored()[0]).toMatchObject({ dailyLimitMinutes: 45 });
  });

  it('keeps the daily limit when the block on top of it runs out', async () => {
    await open('twitter.com', { list: [{ ...daily, ...running(1) }] });

    vi.setSystemTime(NOW + 61_000);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });

    expect(screen.getByText('Redirecting now')).toBeInTheDocument();
    expect(stored()).toEqual([daily]);
  });

  it.each([
    ['a timed block ends', { list: [{ domain: 'twitter.com', ...running(1) }] }],
    ['the site is not blocked', {}],
  ])('goes to the site five seconds after %s', async (_name, lists) => {
    // Faked before the page mounts, so its five seconds can be run through.
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    await open('twitter.com', { ...lists, wait: () => vi.advanceTimersByTimeAsync(20) });
    const location = { href: '', reload: vi.fn() };
    vi.stubGlobal('location', location);
    vi.setSystemTime(NOW + 61_000);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });

    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(location.href).toBe('https://twitter.com');
  });

  it('counts down a block made while no page was open', async () => {
    await open('news.example', { mirror: [{ domain: 'news.example', ...running(15) }] });

    expect(screen.getByText('15:00')).toBeInTheDocument();
    expect(screen.queryByText('Redirecting now')).not.toBeInTheDocument();
  });

  it('stays put for a forever block made while no page was open', async () => {
    await open('news.example', { mirror: [{ domain: 'news.example', infinite: true, blockedUntil: null }] });

    expect(screen.queryByText('Redirecting now')).not.toBeInTheDocument();
    expect(screen.queryByText('00:00')).not.toBeInTheDocument();
    expect(screen.getByText('is blocked for now')).toBeInTheDocument();
  });
});

describe('who blocked it', () => {
  it('says a daily limit did once the allowance is used up', async () => {
    const usage = { 'twitter.com': { anchorTs: NOW - HOUR, usedMs: 45 * 60_000 } };
    localStorage.setItem('blocked_sites', JSON.stringify([daily]));
    vi.stubGlobal('chrome', createChromeMock({ local: { blocked_sites: [daily], um_daily_usage: usage } }).chrome);
    window.history.replaceState({}, '', '/entries/blocked.html?d=twitter.com');
    vi.resetModules();
    const { default: BlockedPage } = await import('../../../app/blocked/BlockedPage.jsx');
    render(<BlockedPage />);
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(screen.getByText('Daily limit reached')).toBeInTheDocument();
    expect(screen.queryByText(/switch/i)).not.toBeInTheDocument();
  });
});
