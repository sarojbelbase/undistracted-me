/**
 * Unit tests for app/profiles/applier.js.
 *
 * The store, event bus, chrome helper and telemetry are all mocked so the
 * applier's switch order, idempotence, undo and never-throw guarantees are
 * tested in isolation, with no extension or network APIs.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ─── Module mocks (hoisted before imports by Vitest) ─────────────────────────

const mocks = vi.hoisted(() => {
  const state = {
    activeId: 'default',
    profiles: [
      { id: 'default', name: 'Default' },
      { id: 'work', name: 'Work' },
    ],
    setActiveId: vi.fn(),
  };
  // Mirror the real store: setting the active id updates the state so a
  // subsequent read (and therefore undo) sees the switch.
  state.setActiveId = vi.fn((id) => {
    state.activeId = id;
  });
  return {
    state,
    emit: vi.fn(),
    sendToServiceWorker: vi.fn(),
    track: vi.fn(),
  };
});

vi.mock('../../../app/profiles/useProfilesStore', () => ({
  useProfilesStore: { getState: () => mocks.state, setState: vi.fn() },
}));

vi.mock('../../../app/profiles/events', () => ({
  PROFILE_EVENTS: { CHANGED: 'profile-changed' },
  emit: mocks.emit,
}));

vi.mock('../../../app/utilities/chrome', () => ({
  sendToServiceWorker: mocks.sendToServiceWorker,
}));

vi.mock('../../../app/utilities/telemetry', () => ({
  track: mocks.track,
  TELEMETRY_EVENTS: { PROFILE_SWITCHED: 'profile_switched' },
}));

// Load the applier fresh per test so its module-level undo buffer (`lastSwitch`)
// is null at the start of every test, isolating tests from each other.
let applier;
beforeEach(async () => {
  mocks.state.activeId = 'default';
  mocks.state.profiles = [
    { id: 'default', name: 'Default' },
    { id: 'work', name: 'Work' },
  ];
  vi.clearAllMocks();
  vi.resetModules();
  applier = await import('../../../app/profiles/applier.js');
});

// ═════════════════════════════════════════════════════════════════════════════
// Idempotence
// ═════════════════════════════════════════════════════════════════════════════

describe('applyProfile: idempotence', () => {
  it('applying the already-active id is a no-op', () => {
    const result = applier.applyProfile('default');

    expect(result).toEqual({ ok: true, id: 'default', previousId: 'default' });
    expect(mocks.state.setActiveId).not.toHaveBeenCalled();
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.sendToServiceWorker).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Happy path
// ═════════════════════════════════════════════════════════════════════════════

describe('applyProfile: happy path', () => {
  it('switches the active id and performs every side effect once, in order', () => {
    const result = applier.applyProfile('work');

    expect(result).toEqual({ ok: true, id: 'work', previousId: 'default' });
    expect(mocks.state.setActiveId).toHaveBeenCalledTimes(1);
    expect(mocks.state.setActiveId).toHaveBeenCalledWith('work');
    expect(mocks.state.activeId).toBe('work');

    expect(mocks.sendToServiceWorker).toHaveBeenCalledTimes(1);
    expect(mocks.sendToServiceWorker).toHaveBeenCalledWith({
      type: 'PROFILE_ACTIVATED',
      id: 'work',
      source: 'manual',
      previousId: 'default',
    });

    expect(mocks.emit).toHaveBeenCalledTimes(1);
    expect(mocks.emit).toHaveBeenCalledWith('profile-changed', {
      id: 'work',
      source: 'manual',
      previousId: 'default',
    });

    expect(mocks.track).toHaveBeenCalledTimes(1);
    expect(mocks.track).toHaveBeenCalledWith('profile_switched', { source: 'manual' });
  });

  it('passes the source through to the SW message, event and telemetry', () => {
    applier.applyProfile('work', { source: applier.APPLY_SOURCES.SCHEDULE });

    expect(mocks.sendToServiceWorker).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'schedule' }),
    );
    expect(mocks.emit).toHaveBeenCalledWith(
      'profile-changed',
      expect.objectContaining({ source: 'schedule' }),
    );
    expect(mocks.track).toHaveBeenCalledWith('profile_switched', { source: 'schedule' });
  });

  it('telemetry payload carries only the source, never PII', () => {
    applier.applyProfile('work', { source: applier.APPLY_SOURCES.MCP });

    const [, payload] = mocks.track.mock.calls[0];
    expect(Object.keys(payload)).toEqual(['source']);
    expect(JSON.stringify(payload)).not.toMatch(/work|default|profile|name|color/i);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Undo
// ═════════════════════════════════════════════════════════════════════════════

describe('undoLastApply', () => {
  it('restores the previous id after a real switch', () => {
    applier.applyProfile('work');
    const result = applier.undoLastApply();

    expect(result).toEqual({ ok: true, id: 'default', previousId: 'work' });
    expect(mocks.state.activeId).toBe('default');
    expect(mocks.state.setActiveId).toHaveBeenLastCalledWith('default');
    // Undo is itself a restore: it notifies, emits and tracks.
    expect(mocks.track).toHaveBeenLastCalledWith('profile_switched', { source: 'restore' });
  });

  it('is one-shot: a second undo has nothing to undo', () => {
    applier.applyProfile('work');
    applier.undoLastApply();
    const second = applier.undoLastApply();

    expect(second.ok).toBe(false);
    expect(second.error).toBe('Nothing to undo');
  });

  it('returns ok:false when no switch ever happened', () => {
    const result = applier.undoLastApply();

    expect(result).toEqual({ ok: false, error: 'Nothing to undo', id: null, previousId: null });
    expect(mocks.state.setActiveId).not.toHaveBeenCalled();
  });

  it('does not re-arm the undo buffer when the original apply was a no-op', () => {
    applier.applyProfile('default'); // idempotent no-op, never arms the buffer
    const result = applier.undoLastApply();

    expect(result.ok).toBe(false);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Error paths (never throws)
// ═════════════════════════════════════════════════════════════════════════════

describe('applyProfile: error paths', () => {
  it('returns ok:false for an unknown id without touching the store or side effects', () => {
    const result = applier.applyProfile('ghost');

    expect(result.ok).toBe(false);
    expect(result.error).toContain('ghost');
    expect(result.id).toBe('ghost');
    expect(result.previousId).toBe('default');
    expect(mocks.state.setActiveId).not.toHaveBeenCalled();
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.sendToServiceWorker).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('swallows a store throw and reports it in the result', () => {
    mocks.state.setActiveId.mockImplementationOnce(() => {
      throw new Error('store boom');
    });

    const result = applier.applyProfile('work');

    expect(result).toEqual({ ok: false, error: 'store boom', id: 'work', previousId: 'default' });
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.sendToServiceWorker).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('swallows a service-worker throw and reports it in the result', () => {
    mocks.sendToServiceWorker.mockImplementationOnce(() => {
      throw new Error('sw boom');
    });

    const result = applier.applyProfile('work');

    expect(result).toEqual({ ok: false, error: 'sw boom', id: 'work', previousId: 'default' });
    expect(mocks.state.setActiveId).toHaveBeenCalledWith('work');
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('swallows an emit throw and reports it in the result', () => {
    mocks.emit.mockImplementationOnce(() => {
      throw new Error('emit boom');
    });

    const result = applier.applyProfile('work');

    expect(result).toEqual({ ok: false, error: 'emit boom', id: 'work', previousId: 'default' });
    expect(mocks.track).not.toHaveBeenCalled();
  });

  it('swallows a telemetry throw and reports it in the result', () => {
    mocks.track.mockImplementationOnce(() => {
      throw new Error('track boom');
    });

    const result = applier.applyProfile('work');

    expect(result).toEqual({ ok: false, error: 'track boom', id: 'work', previousId: 'default' });
    // The switch and the notifications still completed before telemetry failed.
    expect(mocks.state.setActiveId).toHaveBeenCalledWith('work');
    expect(mocks.sendToServiceWorker).toHaveBeenCalledTimes(1);
    expect(mocks.emit).toHaveBeenCalledTimes(1);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Blocking mirror
// ═════════════════════════════════════════════════════════════════════════════

describe('applyProfile: blocking mirror', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mirrors the active profile blocking config to chrome.storage.local', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      { id: 'work', name: 'Work', blocking: { sites: ['youtube.com', 'reddit.com'], mode: 'while-active' } },
    ];

    const result = applier.applyProfile('work');

    expect(result.ok).toBe(true);
    // Both the blocking config and the quiet flag are mirrored.
    expect(set).toHaveBeenCalledTimes(2);
    expect(set).toHaveBeenCalledWith({
      um_profile_active_blocking: {
        id: 'work',
        sites: ['youtube.com', 'reddit.com'],
        mode: 'while-active',
      },
    });
  });

  it('defaults sites to [] and mode to while-active when blocking is absent', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      { id: 'work', name: 'Work' },
    ];

    applier.applyProfile('work');

    expect(set).toHaveBeenCalledWith({
      um_profile_active_blocking: { id: 'work', sites: [], mode: 'while-active' },
    });
  });

  it('does not fail the activation when chrome is unavailable', () => {
    // chrome is undefined in this jsdom test env by default.
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      { id: 'work', name: 'Work', blocking: { sites: ['youtube.com'], mode: 'while-active' } },
    ];

    const result = applier.applyProfile('work');

    expect(result.ok).toBe(true);
    expect(mocks.sendToServiceWorker).toHaveBeenCalledTimes(1);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Quiet mirror
// ═════════════════════════════════════════════════════════════════════════════

describe('applyProfile: quiet mirror', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mirrors quiet=true for a quiet profile', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      { id: 'quiet', name: 'Quiet', quiet: true },
    ];

    const result = applier.applyProfile('quiet');

    expect(result.ok).toBe(true);
    expect(set).toHaveBeenCalledWith({ um_profile_active_quiet: true });
  });

  it('mirrors quiet=false for a non-quiet profile', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      { id: 'work', name: 'Work' },
    ];

    applier.applyProfile('work');

    expect(set).toHaveBeenCalledWith({ um_profile_active_quiet: false });
  });

  it('does not fail the activation when chrome is unavailable', () => {
    // chrome is undefined in this jsdom test env by default.
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      { id: 'quiet', name: 'Quiet', quiet: true },
    ];

    const result = applier.applyProfile('quiet');

    expect(result.ok).toBe(true);
    expect(mocks.sendToServiceWorker).toHaveBeenCalledTimes(1);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Manual hold (P3-02b)
// ═════════════════════════════════════════════════════════════════════════════

describe('applyProfile: manual hold', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('writes a hold until the next schedule boundary on a manual switch', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      {
        id: 'work',
        name: 'Work',
        schedule: { enabled: true, days: [1], start: '09:00', end: '17:00' },
      },
    ];

    const result = applier.applyProfile('work');

    expect(result.ok).toBe(true);
    const holdCall = set.mock.calls.find((c) => c[0] && 'um_profile_hold' in c[0]);
    expect(holdCall).toBeTruthy();
    const { untilTs } = holdCall[0].um_profile_hold;
    expect(typeof untilTs).toBe('number');
    expect(untilTs).toBeGreaterThan(Date.now());
  });

  it('does not write a hold when no profile has an enabled schedule', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      { id: 'work', name: 'Work' },
    ];

    applier.applyProfile('work');

    expect(set.mock.calls.some((c) => c[0] && 'um_profile_hold' in c[0])).toBe(false);
  });

  it('does not write a hold on a restore (undo)', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      {
        id: 'work',
        name: 'Work',
        schedule: { enabled: true, days: [1], start: '09:00', end: '17:00' },
      },
    ];

    applier.applyProfile('work'); // manual: arms a hold
    set.mockClear();
    applier.undoLastApply(); // restore: must NOT write a hold

    expect(set.mock.calls.some((c) => c[0] && 'um_profile_hold' in c[0])).toBe(false);
  });

  it('does not write a hold for a schedule-sourced switch', () => {
    const set = vi.fn();
    vi.stubGlobal('chrome', { storage: { local: { set } } });
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      {
        id: 'work',
        name: 'Work',
        schedule: { enabled: true, days: [1], start: '09:00', end: '17:00' },
      },
    ];

    applier.applyProfile('work', { source: applier.APPLY_SOURCES.SCHEDULE });

    expect(set.mock.calls.some((c) => c[0] && 'um_profile_hold' in c[0])).toBe(false);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Strict mode (P3-04)
// ═════════════════════════════════════════════════════════════════════════════

describe('applyProfile: strict mode', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('refuses to switch away from a strict active profile with no side effects', () => {
    mocks.state.profiles = [
      { id: 'default', name: 'Default', strict: { enabled: true } },
      { id: 'work', name: 'Work' },
    ];

    const result = applier.applyProfile('work');

    expect(result).toEqual({ ok: false, id: 'work', previousId: 'default', error: 'strict' });
    expect(mocks.state.setActiveId).not.toHaveBeenCalled();
    expect(mocks.emit).not.toHaveBeenCalled();
    expect(mocks.sendToServiceWorker).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
    expect(mocks.state.activeId).toBe('default');
  });

  it('refuses across every switch source (manual, schedule, mcp)', () => {
    mocks.state.profiles = [
      { id: 'default', name: 'Default', strict: { enabled: true } },
      { id: 'work', name: 'Work' },
    ];

    const manual = applier.applyProfile('work', { source: applier.APPLY_SOURCES.MANUAL });
    const schedule = applier.applyProfile('work', { source: applier.APPLY_SOURCES.SCHEDULE });
    const mcp = applier.applyProfile('work', { source: applier.APPLY_SOURCES.MCP });

    expect(manual.error).toBe('strict');
    expect(schedule.error).toBe('strict');
    expect(mcp.error).toBe('strict');
    expect(mocks.state.setActiveId).not.toHaveBeenCalled();
  });

  it('still allows re-applying the strict active id itself (idempotent no-op)', () => {
    mocks.state.profiles = [
      { id: 'default', name: 'Default', strict: { enabled: true } },
      { id: 'work', name: 'Work' },
    ];

    const result = applier.applyProfile('default');

    expect(result).toEqual({ ok: true, id: 'default', previousId: 'default' });
    expect(mocks.state.setActiveId).not.toHaveBeenCalled();
    expect(mocks.emit).not.toHaveBeenCalled();
  });

  it('allows switching away once strict is disabled', () => {
    mocks.state.profiles = [
      { id: 'default', name: 'Default', strict: { enabled: false } },
      { id: 'work', name: 'Work' },
    ];

    const result = applier.applyProfile('work');

    expect(result).toEqual({ ok: true, id: 'work', previousId: 'default' });
    expect(mocks.state.setActiveId).toHaveBeenCalledWith('work');
  });

  it('allows switching INTO a strict profile from a non-strict one', () => {
    mocks.state.profiles = [
      { id: 'default', name: 'Default' },
      { id: 'work', name: 'Work', strict: { enabled: true } },
    ];

    const result = applier.applyProfile('work');

    expect(result).toEqual({ ok: true, id: 'work', previousId: 'default' });
    expect(mocks.state.setActiveId).toHaveBeenCalledWith('work');
    expect(mocks.state.activeId).toBe('work');
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Editing the profile in use
// ═════════════════════════════════════════════════════════════════════════════

describe('refreshActiveProfile: an edit to the profile in use', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const work = (sites, strict = false) => ({
    id: 'work',
    name: 'Work',
    blocking: { sites, mode: 'while-active' },
    strict: { enabled: strict },
  });

  const stubStorage = (live) => {
    const set = vi.fn(async () => {});
    const get = vi.fn(async () => (live ? { um_profile_active_blocking: live } : {}));
    vi.stubGlobal('chrome', { storage: { local: { set, get } } });
    return set;
  };

  const edit = async (before, after) => {
    mocks.state.activeId = 'work';
    mocks.state.profiles = [{ id: 'default', name: 'Default' }, after];
    await applier.refreshActiveProfile(before);
  };

  const written = (set) =>
    set.mock.calls.map(([items]) => items.um_profile_active_blocking).find(Boolean);

  it('writes the new list and tells the worker', async () => {
    const set = stubStorage();
    await edit(work(['a.com']), work(['b.com']));

    expect(written(set).sites).toEqual(['b.com']);
    expect(mocks.sendToServiceWorker).toHaveBeenCalledWith({ type: 'PROFILE_ACTIVATED', id: 'work' });
  });

  it('only adds sites under strict mode, over several edits', async () => {
    // A first edit removed a.com from the profile: it is still blocked.
    const set = stubStorage({ id: 'work', sites: ['a.com'] });
    await edit(work([], true), work(['b.com'], true));

    expect(written(set).sites).toEqual(['a.com', 'b.com']);
  });

  it('keeps removed sites when the same save turns strict mode off', async () => {
    const set = stubStorage({ id: 'work', sites: ['a.com'] });
    await edit(work(['a.com'], true), work([], false));

    expect(written(set).sites).toEqual(['a.com']);
  });

  it('removes a site when the same save turns strict mode on', async () => {
    const set = stubStorage({ id: 'work', sites: ['a.com', 'b.com'] });
    await edit(work(['a.com', 'b.com']), work(['b.com'], true));

    expect(written(set).sites).toEqual(['b.com']);
  });

  it('writes nothing for a profile that is not in use', async () => {
    const set = stubStorage();
    mocks.state.activeId = 'default';
    await applier.refreshActiveProfile(work(['a.com']));

    expect(set).not.toHaveBeenCalled();
    expect(mocks.sendToServiceWorker).not.toHaveBeenCalled();
  });
});
