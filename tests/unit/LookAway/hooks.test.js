/**
 * Unit tests for useLookAwayScheduler and clearLookAwayDue.
 *
 * Strategy:
 *  - Tests that exercise the Chrome extension paths mock `global.chrome`.
 *  - Tests for the "dev mode" fallback (`setInterval`) leave `global.chrome` absent.
 *  - Fake timers make setInterval / setTimeout deterministic.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useLookAwayScheduler,
  clearLookAwayDue,
} from '../../../app/components/LookAway/hooks.js';

// ─── Test double builder ──────────────────────────────────────────────────────

/**
 * Build a minimal chrome mock. Individual tests can provide overrides for
 * specific sub-objects (`runtime`, `local`, `onChanged`) so they can capture
 * handlers or control resolved values.
 */
const buildChrome = ({
  sendMessage = vi.fn().mockResolvedValue(undefined),
  localGet = vi.fn(),
  localSet = vi.fn(),
  localRemove = vi.fn(),
  onChangedAddListener = vi.fn(),
  onChangedRemoveListener = vi.fn(),
} = {}) => ({
  runtime: {
    id: 'test-extension-id',
    sendMessage,
  },
  storage: {
    local: {
      get: localGet,
      set: localSet,
      remove: localRemove,
    },
    onChanged: {
      addListener: onChangedAddListener,
      removeListener: onChangedRemoveListener,
    },
  },
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

const advanceTick = (ms = 1000) => act(() => { vi.advanceTimersByTime(ms); });

// ═════════════════════════════════════════════════════════════════════════════
// useLookAwayScheduler: dev fallback (no Chrome API)
// ═════════════════════════════════════════════════════════════════════════════

describe('useLookAwayScheduler – dev fallback (no Chrome API)', () => {
  let onTrigger;

  beforeEach(() => {
    onTrigger = vi.fn();
    vi.useFakeTimers();
    delete global.chrome; // ensure no extension context
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete global.chrome;
  });

  it('fires onTrigger after intervalMins × 60 000 ms', () => {
    const { unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled: true, intervalMins: 1, onTrigger })
    );
    expect(onTrigger).not.toHaveBeenCalled();
    advanceTick(60_000);
    expect(onTrigger).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('fires repeatedly at each full interval', () => {
    const { unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled: true, intervalMins: 1, onTrigger })
    );
    advanceTick(60_000);
    expect(onTrigger).toHaveBeenCalledTimes(1);
    advanceTick(60_000);
    expect(onTrigger).toHaveBeenCalledTimes(2);
    advanceTick(60_000);
    expect(onTrigger).toHaveBeenCalledTimes(3);
    unmount();
  });

  it('does NOT fire when enabled=false', () => {
    const { unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled: false, intervalMins: 1, onTrigger })
    );
    advanceTick(60_000);
    expect(onTrigger).not.toHaveBeenCalled();
    unmount();
  });

  it('clears the interval on unmount', () => {
    const clearSpy = vi.spyOn(global, 'clearInterval');
    const { unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled: true, intervalMins: 1, onTrigger })
    );
    unmount();
    expect(clearSpy).toHaveBeenCalled();
  });

  it('stops firing after unmount', () => {
    const { unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled: true, intervalMins: 1, onTrigger })
    );
    unmount();
    advanceTick(60_000);
    expect(onTrigger).not.toHaveBeenCalled();
  });

  it('restarts interval when intervalMins changes', () => {
    let intervalMins = 1;
    const { rerender, unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled: true, intervalMins, onTrigger })
    );

    // Advance 30s: old timer (1 min) hasn't fired yet
    advanceTick(30_000);
    // Switch to 2-minute interval
    intervalMins = 2;
    rerender();
    // Old 1-min timer was cleared; new 2-min timer started from NOW (t=30s)
    // So next trigger is at t = 30s + 120s = 150s
    advanceTick(60_000); // t = 90s: not yet
    expect(onTrigger).not.toHaveBeenCalled();
    advanceTick(60_000); // t = 150s: fires!
    expect(onTrigger).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('stops the interval when enabled switches from true to false', () => {
    let enabled = true;
    const { rerender, unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled, intervalMins: 1, onTrigger })
    );
    enabled = false;
    rerender();
    advanceTick(60_000);
    expect(onTrigger).not.toHaveBeenCalled();
    unmount();
  });

  it('resumes when enabled switches from false to true', () => {
    let enabled = false;
    const { rerender, unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled, intervalMins: 1, onTrigger })
    );
    enabled = true;
    rerender();
    advanceTick(60_000);
    expect(onTrigger).toHaveBeenCalledTimes(1);
    unmount();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// useLookAwayScheduler: Chrome extension paths
// ═════════════════════════════════════════════════════════════════════════════

describe('useLookAwayScheduler – Chrome API paths', () => {
  let onTrigger;

  beforeEach(() => {
    onTrigger = vi.fn();
    vi.useFakeTimers();
    // Set a safe default chrome so that hook cleanup functions (which reference
    // `chrome` directly without re-checking hasChromeApi()) don't throw when
    // React's effect cleanup runs between our afterEach and RTL's cleanup.
    // Each test can override global.chrome with a more specific mock.
    global.chrome = buildChrome({ localGet: vi.fn((_, cb) => cb({})) });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    // NOTE: do NOT `delete global.chrome` here.
    // RTL's hookup cleanup runs effect teardown functions (which call chrome.storage…)
    // after this hook's afterEach. Deleting chrome first causes a ReferenceError.
    // global.chrome is overwritten by the next test's beforeEach, and removed in afterAll.
  });

  afterAll(() => {
    delete global.chrome;
  });

  // ── Service-worker SYNC ──────────────────────────────────────────────────

  it('sends LOOKAWAY_SYNC to service worker on mount', () => {
    const mock = buildChrome({ localGet: vi.fn((_, cb) => cb({})) });
    global.chrome = mock;
    renderHook(() =>
      useLookAwayScheduler({ enabled: true, intervalMins: 20, onTrigger })
    );
    expect(mock.runtime.sendMessage).toHaveBeenCalledWith({
      type: 'LOOKAWAY_SYNC',
      enabled: true,
      intervalMins: 20,
      notify: true,
    });
  });

  it('re-sends LOOKAWAY_SYNC when intervalMins changes', () => {
    const mock = buildChrome({ localGet: vi.fn((_, cb) => cb({})) });
    global.chrome = mock;
    let intervalMins = 20;
    const { rerender } = renderHook(() =>
      useLookAwayScheduler({ enabled: true, intervalMins, onTrigger })
    );
    intervalMins = 30;
    rerender();
    expect(mock.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ intervalMins: 30 })
    );
  });

  it('re-sends LOOKAWAY_SYNC when enabled changes', () => {
    const mock = buildChrome({ localGet: vi.fn((_, cb) => cb({})) });
    global.chrome = mock;
    let enabled = true;
    const { rerender } = renderHook(() =>
      useLookAwayScheduler({ enabled, intervalMins: 20, onTrigger })
    );
    enabled = false;
    rerender();
    expect(mock.runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false })
    );
  });

  it('does NOT start dev setInterval when chrome API is available', () => {
    const setIntervalSpy = vi.spyOn(global, 'setInterval');
    const mock = buildChrome({ localGet: vi.fn((_, cb) => cb({})) });
    global.chrome = mock;
    const { unmount } = renderHook(() =>
      useLookAwayScheduler({ enabled: true, intervalMins: 1, onTrigger })
    );
    advanceTick(60_000);
    expect(onTrigger).not.toHaveBeenCalled();
    unmount();
  });

  // ── storage.onChanged listener ────────────────────────────────────────────

  it('leaves a due break to the other pages: a new tab never shows one', () => {
    const add = vi.fn();
    const get = vi.fn((_, cb) => cb({ lookaway_due: Date.now() }));
    global.chrome = buildChrome({ localGet: get, onChangedAddListener: add });
    renderHook(() => useLookAwayScheduler({ enabled: true, intervalMins: 20, onTrigger }));
    expect(add).not.toHaveBeenCalled();
    expect(onTrigger).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// clearLookAwayDue
// ═════════════════════════════════════════════════════════════════════════════

describe('clearLookAwayDue', () => {
  afterEach(() => {
    delete global.chrome;
    vi.restoreAllMocks();
  });

  it('clears the due flag and the shared start time when chrome API is present', () => {
    const mock = buildChrome();
    global.chrome = mock;
    clearLookAwayDue();
    expect(mock.storage.local.remove).toHaveBeenCalledWith(['lookaway_due', 'lookaway_shown_at']);
  });

  it('does not throw when chrome is undefined', () => {
    delete global.chrome;
    expect(() => clearLookAwayDue()).not.toThrow();
  });

  it('does not throw when chrome.storage is missing', () => {
    global.chrome = { runtime: { id: 'x' } };
    expect(() => clearLookAwayDue()).not.toThrow();
  });

  it('does not throw when chrome.storage.local is missing', () => {
    global.chrome = { runtime: { id: 'x' }, storage: {} };
    expect(() => clearLookAwayDue()).not.toThrow();
  });

  it('calls remove exactly once per invocation', () => {
    const mock = buildChrome();
    global.chrome = mock;
    clearLookAwayDue();
    clearLookAwayDue();
    expect(mock.storage.local.remove).toHaveBeenCalledTimes(2);
  });
});
