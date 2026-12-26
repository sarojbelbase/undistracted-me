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
  markFlowActing,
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

describe('runner: stopping and pages that move themselves', () => {
  const ORIGIN = 'https://example.com';
  const target = { sel: [{ k: 'id', v: '#go' }], tag: 'button' };
  const click = { id: 's_click', type: 'click', origin: ORIGIN, target };
  const go = (path) => ({ id: `s_${path}`, type: 'goto', origin: ORIGIN, url: `${ORIGIN}/${path}` });
  const load = (...steps) => storage.getFlow.mockResolvedValue({ payload: { startUrl: ORIGIN, steps } });

  /** A chrome whose tab is wherever `tab.url` says, with `play` standing in for the player. */
  function chromeWith(play) {
    const mock = installChromeMock();
    const tab = { id: 42, status: 'complete', url: `${ORIGIN}/form` };
    mock.tabs.get.mockImplementation(async () => ({ ...tab }));
    mock.tabs.update.mockImplementation(async (_id, { url }) => Object.assign(tab, { url }));
    mock.executeScript.mockImplementation(async ({ func, args }) => (func ? play(args[0], tab) : []));
    return { ...mock, tab };
  }

  const finished = () => storage.recordRun.mock.calls.map(([run]) => (run.ok ? 'ok' : run.reason));
  const start = () => startFlowRun({ flowId: 'f_1', source: 'manual' });

  async function runToEnd() {
    vi.useFakeTimers();
    await start();
    await vi.advanceTimersByTimeAsync(20_000);
  }

  it('frees the slot on Stop and ignores what the stopped step says later', async () => {
    let answer;
    const { tabs } = chromeWith(() => new Promise((resolve) => { answer = resolve; }));
    load(click);
    await start();
    await waitFor(() => Boolean(answer));
    const late = answer;

    await stopFlowRun();
    expect(getFlowRunState()).toBeNull();
    expect(tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'um_flow_done', ok: false });

    answer = null;
    expect((await start()).ok).toBe(true);
    await waitFor(() => Boolean(answer));
    late([{ result: { ok: false, reason: 'not_found' } }]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(getFlowRunState()).not.toBeNull(); // the old answer did not end the new run

    answer([{ result: { ok: true } }]);
    await waitFor(() => getFlowRunState() === null);
    expect(finished()).toEqual(['stopped', 'ok']);
  });

  it('waits for the page to move after a click and loads nothing', async () => {
    const { tabs } = chromeWith((_step, tab) => {
      setTimeout(() => { tab.url = `${ORIGIN}/session?t=new`; }, 2000);
      return [{ result: { ok: true } }];
    });
    load(click, go('session?t=old'));
    await runToEnd();
    expect(tabs.update).not.toHaveBeenCalled();
    expect(finished()).toEqual(['ok']);
  });

  it('loads an address typed after the page had arrived', async () => {
    const { tabs } = chromeWith((_step, tab) => {
      tab.url = `${ORIGIN}/auth`;
      return [{ result: { ok: true } }];
    });
    load(click, go('auth'), go('reports'));
    await runToEnd();
    expect(tabs.update).toHaveBeenCalledWith(42, { url: `${ORIGIN}/reports` });
  });

  it('does not call it done when the last move comes back to where it started', async () => {
    chromeWith((_step, tab) => {
      tab.url = `${ORIGIN}/form?error=1`;
      return [{ result: { ok: true } }];
    });
    load(click, go('home'));
    await runToEnd();
    expect(finished()).toEqual(['elsewhere']);
  });

  it('does not call it done when loading the last address is sent back', async () => {
    const { tabs, tab } = chromeWith(() => [{ result: { ok: true } }]);
    // A refused sign-in that stays put, then a site that turns the load away.
    tabs.update.mockImplementation(async () => Object.assign(tab, { url: `${ORIGIN}/form` }));
    load(click, go('account'));
    await runToEnd();
    expect(finished()).toEqual(['elsewhere']);
  });

  it('does not call typing done when its answer is lost', async () => {
    const acting = [];
    chromeWith(() => {
      acting.push(markFlowActing(42));
      throw new Error('The frame was removed.');
    });
    load({ id: 's_type', type: 'type', origin: ORIGIN, target, value: 'hi' });
    await runToEnd();
    expect(acting).toEqual([{ ok: true }]);
    expect(finished()).toEqual(['not_found']);
  });

  it('accepts where the page settled when it went somewhere else', async () => {
    const { tabs } = chromeWith((_step, tab) => {
      tab.url = `${ORIGIN}/elsewhere`;
      return [{ result: { ok: true } }];
    });
    load(click, go('auth'), go('home'));
    await runToEnd();
    expect(tabs.update).not.toHaveBeenCalled();
    expect(finished()).toEqual(['ok']);
  });

  it('lets a page that is still coming in arrive before the next step', async () => {
    const played = [];
    const { tabs, tab } = chromeWith((step) => {
      played.push(step.id);
      tab.status = 'loading';
      return [{ result: { ok: true } }];
    });
    load(click, { ...click, id: 's_next' });
    vi.useFakeTimers();
    await start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(played).toEqual(['s_click']);

    for (const [listener] of tabs.onUpdated.addListener.mock.calls) listener(42, { status: 'complete' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(played).toEqual(['s_click', 's_next']);
  });

  it('loads the recorded address when the page never moved', async () => {
    const { tabs } = chromeWith(() => [{ result: { ok: true } }]);
    load(click, go('next'));
    await runToEnd();
    expect(tabs.update).toHaveBeenCalledWith(42, { url: `${ORIGIN}/next` });
    expect(finished()).toEqual(['ok']);
  });

  it('loads an address that no click came before', async () => {
    const { tabs } = chromeWith(() => [{ result: { ok: true } }]);
    load({ ...click, type: 'type', value: 'a' }, go('next'));
    vi.useFakeTimers();
    await start();
    await vi.advanceTimersByTimeAsync(1000);
    expect(tabs.update).toHaveBeenCalledWith(42, { url: `${ORIGIN}/next` });
  });

  it('counts a page that left while acting as done', async () => {
    chromeWith(() => {
      markFlowActing(42);
      throw new Error('Frame with ID 0 was removed.');
    });
    load(click);
    await runToEnd();
    expect(finished()).toEqual(['ok']);
  });

  it('does not count a page that left while the step was still looking', async () => {
    chromeWith(() => [{ result: null }]);
    load(click);
    await runToEnd();
    expect(finished()).toEqual(['not_found']);
  });
});
