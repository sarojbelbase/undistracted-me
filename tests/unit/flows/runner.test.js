import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../../app/content/flowPlayer.js?script&iife', () => ({
  default: 'app/content/flowPlayer.js',
}));

const storage = vi.hoisted(() => ({
  getFlow: vi.fn(),
  getFlowMeta: vi.fn(),
  canRunFlowUnattended: vi.fn(),
  markTested: vi.fn(),
  recordRun: vi.fn(),
  setActiveRun: vi.fn(),
  getActiveRun: vi.fn(),
  clearActiveRun: vi.fn(),
}));

vi.mock('../../../app/flows/flowsStorage.js', () => storage);

import {
  startFlowRun,
  stopFlowRun,
  continueFlowRun,
  checkFlowRunTimeout,
  recoverFlowRun,
  getFlowRunState,
  resetFlowRunForTests,
} from '../../../app/flows/runner.js';

const META = { name: 'Login', flags: { visible: true, allowUnattended: false, waitMs: 10_000 } };

function gotoStep(url) {
  return { id: 's_goto', type: 'goto', origin: url, url };
}

function installChromeMock() {
  const tabs = {
    create: vi.fn(async ({ url }) => ({ id: 42, url })),
    get: vi.fn(async () => ({ id: 42, status: 'complete' })),
    update: vi.fn(async () => ({})),
    remove: vi.fn(async () => {}),
    sendMessage: vi.fn(async () => {}),
    onUpdated: { addListener: vi.fn(), removeListener: vi.fn() },
  };
  const executeScript = vi.fn(async ({ func, args }) => {
    if (typeof func === 'function') return [{ result: func(...args) }];
    return [{ result: { ok: true } }];
  });
  globalThis.chrome = {
    notifications: { create: vi.fn(async () => {}) },
    runtime: { getPlatformInfo: vi.fn(async () => ({})) },
    tabs,
    scripting: { executeScript },
  };
  return { tabs, executeScript };
}

async function waitFor(cond, timeoutMs = 2000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

beforeEach(() => {
  resetFlowRunForTests();
  storage.getFlow.mockReset();
  storage.getFlowMeta.mockReset();
  storage.canRunFlowUnattended.mockReset();
  storage.markTested.mockReset();
  storage.recordRun.mockReset();
  storage.setActiveRun.mockReset();
  storage.getActiveRun.mockReset();
  storage.clearActiveRun.mockReset();
  storage.getFlowMeta.mockResolvedValue(META);
  storage.getFlow.mockResolvedValue({
    payload: { startUrl: 'https://example.com', steps: [gotoStep('https://example.com')] },
  });
});

afterEach(() => {
  resetFlowRunForTests();
  vi.useRealTimers();
  delete globalThis.chrome;
});

describe('runner', () => {
  it('tells the in-page bar the run finished', async () => {
    const { tabs } = installChromeMock();
    await startFlowRun({ flowId: 'f_1', source: 'manual' });
    await waitFor(() => getFlowRunState() === null);
    expect(tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'um_flow_done', ok: true });
  });

  it('tells the in-page bar the run stopped at a handoff', async () => {
    const { tabs } = installChromeMock();
    storage.getFlow.mockResolvedValue({
      payload: {
        startUrl: 'https://example.com',
        steps: [
          gotoStep('https://example.com'),
          { id: 's_hand', type: 'handoff', origin: 'https://example.com', label: 'Enter your password' },
        ],
      },
    });
    vi.useFakeTimers();
    await startFlowRun({ flowId: 'f_1', source: 'manual' });
    await vi.advanceTimersByTimeAsync(300); // settle sleep after the goto
    await vi.advanceTimersByTimeAsync(0); // reach the handoff
    expect(getFlowRunState()?.waiting).toBe(true);

    await stopFlowRun();
    await vi.advanceTimersByTimeAsync(0);

    expect(getFlowRunState()).toBeNull();
    expect(tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'um_flow_done', ok: false });
  });

  describe('waiting for you', () => {
    const hand = (id) => ({ id, type: 'handoff', origin: 'https://example.com', label: 'Your turn' });
    const MINUTE = 60_000;

    async function startAtHandoff(steps) {
      storage.getFlow.mockResolvedValue({ payload: { startUrl: 'https://example.com', steps } });
      vi.useFakeTimers();
      await startFlowRun({ flowId: 'f_1', source: 'manual' });
      await vi.advanceTimersByTimeAsync(0);
    }

    it('gives each handoff its own ten minutes', async () => {
      installChromeMock();
      await startAtHandoff([hand('a'), hand('b')]);

      await vi.advanceTimersByTimeAsync(2 * MINUTE);
      expect(continueFlowRun()).toEqual({ ok: true });
      await vi.advanceTimersByTimeAsync(9 * MINUTE); // past the first one's limit

      expect(getFlowRunState()?.waiting).toBe(true);
      expect(continueFlowRun()).toEqual({ ok: true });
      await vi.advanceTimersByTimeAsync(1000);
      expect(storage.recordRun).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));
    });

    it('does not count your time against the five minute limit', async () => {
      installChromeMock();
      await startAtHandoff([hand('a'), gotoStep('https://example.com')]);

      await vi.advanceTimersByTimeAsync(8 * MINUTE);
      await checkFlowRunTimeout();
      expect(getFlowRunState()?.waiting).toBe(true);

      continueFlowRun();
      await vi.advanceTimersByTimeAsync(1000);
      expect(storage.recordRun).toHaveBeenCalledTimes(1);
      expect(storage.recordRun).toHaveBeenCalledWith(expect.objectContaining({ ok: true }));
    });

    it('gives up after ten minutes', async () => {
      installChromeMock();
      await startAtHandoff([hand('a')]);

      await vi.advanceTimersByTimeAsync(10 * MINUTE);

      expect(getFlowRunState()).toBeNull();
      expect(storage.recordRun).toHaveBeenCalledWith(expect.objectContaining({ ok: false, reason: 'stopped' }));
    });
  });

  it('opens one tab when two starts arrive at once', async () => {
    const { tabs } = installChromeMock();

    const results = await Promise.all([
      startFlowRun({ flowId: 'f_1', source: 'manual' }),
      startFlowRun({ flowId: 'f_2', source: 'manual' }),
    ]);

    expect(results.map((r) => r.ok)).toEqual([true, false]);
    expect(tabs.create).toHaveBeenCalledTimes(1);
    await waitFor(() => getFlowRunState() === null);
  });

  it('is free again after a start that failed', async () => {
    installChromeMock();
    storage.getFlowMeta.mockResolvedValueOnce(null);
    expect(await startFlowRun({ flowId: 'gone', source: 'manual' })).toEqual({ ok: false, reason: 'missing' });
    storage.getFlow.mockRejectedValueOnce(new Error('vault'));
    expect(await startFlowRun({ flowId: 'f_1', source: 'manual' })).toEqual({ ok: false, reason: 'vault' });

    expect((await startFlowRun({ flowId: 'f_1', source: 'manual' })).ok).toBe(true);
    await waitFor(() => getFlowRunState() === null);
  });

  it('closes a run that died with the last worker', async () => {
    const { tabs } = installChromeMock();
    storage.getActiveRun.mockResolvedValue({
      runId: 'run_old', flowId: 'f_1', name: 'Login', source: 'routine', tabId: 7, i: 2, startedAt: Date.now() - 1000,
    });

    await recoverFlowRun();

    expect(storage.clearActiveRun).toHaveBeenCalled();
    expect(storage.recordRun).toHaveBeenCalledWith(
      expect.objectContaining({ flowId: 'f_1', ok: false, reason: 'stopped', failedAt: 2, source: 'routine' }),
    );
    expect(tabs.sendMessage).toHaveBeenCalledWith(7, { type: 'um_flow_done', ok: false });
  });

  it('returns ok:false when nothing is running', async () => {
    expect(await stopFlowRun()).toEqual({ ok: false });
  });

  it('runs the then branch of an if when the condition holds', async () => {
    const { tabs } = installChromeMock();
    storage.getFlow.mockResolvedValue({
      payload: {
        startUrl: 'https://example.com',
        steps: [
          gotoStep('https://example.com'),
          {
            id: 's_if',
            type: 'if',
            origin: '',
            label: 'If',
            condition: { kind: 'exists', target: { sel: [{ k: 'id', v: '#go' }], tag: 'button' } },
            then: [
              { id: 's_click', type: 'click', origin: 'https://example.com', target: { sel: [{ k: 'id', v: '#go' }] } },
            ],
            else: [],
          },
        ],
      },
    });
    chrome.scripting.executeScript.mockImplementation(async ({ func }) => {
      if (func?.name === 'evalInTabRunner') return [{ result: true }];
      return [{ result: { ok: true } }];
    });
    await startFlowRun({ flowId: 'f_1', source: 'manual' });
    await waitFor(() => getFlowRunState() === null);
    expect(tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'um_flow_done', ok: true });
  });

  it('runs an each body once per match with a scoped index', async () => {
    const { tabs } = installChromeMock();
    storage.getFlow.mockResolvedValue({
      payload: {
        startUrl: 'https://example.com',
        steps: [
          gotoStep('https://example.com'),
          {
            id: 's_each',
            type: 'each',
            origin: '',
            label: 'Each',
            target: { sel: [{ k: 'text', v: 'Apply', i: 0 }], tag: 'button' },
            body: [
              { id: 's_click', type: 'click', origin: 'https://example.com', target: { sel: [{ k: 'id', v: '#go' }] } },
            ],
          },
        ],
      },
    });
    const scopes = [];
    chrome.scripting.executeScript.mockImplementation(async ({ func, args }) => {
      if (func?.name === 'loopInTabRunner') return [{ result: { count: 2, container: '#list > li' } }];
      if (func?.name === 'evalInTabRunner') return [{ result: true }];
      if (args?.[0]?.type === 'click') scopes.push(args[1]?.scope);
      return [{ result: { ok: true } }];
    });
    await startFlowRun({ flowId: 'f_1', source: 'manual' });
    await waitFor(() => getFlowRunState() === null);
    expect(tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'um_flow_done', ok: true });
    expect(scopes).toEqual([
      [{ selector: '#list > li', index: 0 }],
      [{ selector: '#list > li', index: 1 }],
    ]);
  });

  describe('flow inputs', () => {
    const ORIGIN = 'https://example.com';
    const typeStep = (extra = {}) => ({
      id: 's_pw',
      type: 'type',
      origin: ORIGIN,
      input: 'in_pw',
      target: { sel: [{ k: 'id', v: '#pw' }], tag: 'input' },
      ...extra,
    });
    const input = (extra = {}) => ({
      id: 'in_pw',
      label: 'Password',
      kind: 'secret',
      origin: ORIGIN,
      ask: false,
      value: 'hunter2',
      ...extra,
    });
    const load = (steps, inputs) =>
      storage.getFlow.mockResolvedValue({
        payload: { startUrl: ORIGIN, steps: [gotoStep(ORIGIN), ...steps], inputs },
      });
    const played = () => {
      const out = [];
      chrome.scripting.executeScript.mockImplementation(async ({ args }) => {
        if (args?.[0]?.type === 'type') out.push(args[0]);
        return [{ result: { ok: true } }];
      });
      return out;
    };

    it('fills a bound step with the saved value in memory only', async () => {
      installChromeMock();
      load([typeStep()], [input()]);
      const steps = played();
      await startFlowRun({ flowId: 'f_1', source: 'manual' });
      await waitFor(() => getFlowRunState() === null);
      expect(steps).toHaveLength(1);
      expect(steps[0].value).toBe('hunter2');
      expect(steps[0]).not.toHaveProperty('input');
    });

    it('waits for you instead of typing when the detail is set to ask', async () => {
      installChromeMock();
      load([typeStep()], [input({ ask: true, value: undefined })]);
      const steps = played();
      // A stale "run on its own" flag must not let a run type for you; the
      // handoff notification only goes out for runs you are not watching.
      storage.canRunFlowUnattended.mockResolvedValue(true);
      vi.useFakeTimers();
      await startFlowRun({ flowId: 'f_1', source: 'routine' });
      await vi.advanceTimersByTimeAsync(300);
      await vi.advanceTimersByTimeAsync(0);
      expect(getFlowRunState()?.waiting).toBe(true);
      expect(steps).toHaveLength(0);
      expect(chrome.notifications.create).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ message: 'Enter Password' }),
      );
    });

    it('stops without typing when the detail is locked to a different site', async () => {
      const { tabs } = installChromeMock();
      load([typeStep()], [input({ origin: 'https://other.example' })]);
      const steps = played();
      await startFlowRun({ flowId: 'f_1', source: 'manual' });
      await waitFor(() => getFlowRunState() === null);
      expect(steps).toHaveLength(0);
      // The goto is step 1, the blocked type is step 2: failedAt counts from 1.
      expect(storage.recordRun).toHaveBeenCalledWith(
        expect.objectContaining({ ok: false, reason: 'input_site', failedAt: 2 }),
      );
      expect(tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'um_flow_done', ok: false });
    });

    it('tells you when a run on its own is skipped', async () => {
      installChromeMock();
      storage.canRunFlowUnattended.mockResolvedValue(false);
      const result = await startFlowRun({ flowId: 'f_1', source: 'routine' });
      expect(result).toEqual({ ok: false, reason: 'unattended' });
      expect(chrome.notifications.create).toHaveBeenCalledWith(
        'flow-skipped-f_1',
        expect.objectContaining({ title: 'Flow did not run' }),
      );
    });
  });
});
