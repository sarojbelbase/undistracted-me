/** The page a website frames to show the break. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import BreakPage from '../../../app/lookaway/BreakPage.jsx';
import { BREAK_READY, BREAK_FOG_MS } from '../../../app/constants/notch';

let store;

const tick = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const mount = async () => {
  render(<BreakPage />);
  await act(async () => {});
};

beforeEach(() => {
  vi.useFakeTimers();
  store = { lookaway_due: Date.now() - 1000, lookaway_shown_at: Date.now() - 20_000 };
  globalThis.chrome = {
    runtime: { id: 'test' },
    storage: { local: {
      get: vi.fn((_keys, cb) => cb(store)),
      set: vi.fn(() => Promise.resolve()),
      remove: vi.fn(() => Promise.resolve()),
    } },
  };
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete globalThis.chrome;
  localStorage.clear();
});

describe('break page', () => {
  it('shows the Look Away screen on the shared minute and says it is ready', async () => {
    const post = vi.spyOn(window.parent, 'postMessage');
    await mount();
    expect(screen.getByRole('dialog', { name: 'Look away break' })).toBeInTheDocument();
    expect(screen.getByText('00:40')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith({ type: BREAK_READY }, '*');
  });

  it('comes in through fog when the minute has not started yet', async () => {
    store.lookaway_shown_at = Date.now() + BREAK_FOG_MS;
    await mount();
    expect(document.querySelector('.la-fog')).not.toBeNull();
    expect(screen.getByText('01:00')).toBeInTheDocument();
  });

  it('follows the light or dark of the app', async () => {
    store.um_notch_theme = { dark: false };
    await mount();
    expect(screen.getByRole('dialog').style.background).toBe('rgb(245, 245, 247)');
  });

  it('shows nothing when no break is owed and does not say it is ready', async () => {
    store = {};
    const post = vi.spyOn(window.parent, 'postMessage');
    await mount();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it('clears the break everywhere on Skip', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: /skip/i }));
    tick(500);
    expect(chrome.storage.local.remove).toHaveBeenCalledWith(['lookaway_due', 'lookaway_shown_at']);
  });

  it('snoozes for the picked minutes', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Snooze for 10 minutes' }));
    tick(500);
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ lookaway_snooze_until: Date.now() + 10 * 60_000 });
  });
});
