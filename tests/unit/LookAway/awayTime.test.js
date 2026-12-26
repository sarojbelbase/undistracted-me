/**
 * A break is dropped when it fell due while the page was away, not because the
 * page was once away.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { useLookAwayScheduler } from '../../../app/components/LookAway/hooks.js';

const NOW = new Date(2026, 11, 25, 10, 0, 0).getTime();
const minutes = (m) => NOW + m * 60_000;

let visibility = 'visible';
let store;

const goTo = (state, minute) => {
  vi.setSystemTime(minutes(minute));
  visibility = state;
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
};

const mount = () => {
  const onTrigger = vi.fn();
  renderHook(() => useLookAwayScheduler({ enabled: true, intervalMins: 20, onTrigger }));
  return onTrigger;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  visibility = 'visible';
  store = {};
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  vi.stubGlobal('chrome', {
    runtime: { id: 'test-ext', sendMessage: vi.fn(() => Promise.resolve()) },
    storage: {
      local: {
        get: (_keys, cb) => cb({ ...store }),
        set: vi.fn(),
        remove: vi.fn(),
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
    },
  });
});

afterEach(() => {
  cleanup();
  delete document.visibilityState;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a break after being away', () => {
  it('shows one that falls due well after you came back', () => {
    const onTrigger = mount();
    goTo('hidden', 0);
    goTo('visible', 15);

    store = { lookaway_due: minutes(30) };
    vi.setSystemTime(minutes(30));
    act(() => { window.dispatchEvent(new Event('focus')); });

    expect(onTrigger).toHaveBeenCalledTimes(1);
  });

  it('drops one that fell due while you were gone', () => {
    const onTrigger = mount();
    goTo('hidden', 0);
    store = { lookaway_due: minutes(15) };

    goTo('visible', 20);

    expect(onTrigger).not.toHaveBeenCalled();
    expect(chrome.storage.local.remove).toHaveBeenCalledWith('lookaway_due');
  });
});
