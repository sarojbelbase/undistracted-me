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
  clearActiveRun: vi.fn(),
}));

vi.mock('../../../app/flows/flowsStorage.js', () => storage);

import {
  startFlowRun,
  stopFlowRun,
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
});
