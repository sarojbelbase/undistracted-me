import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// The `?script&iife` import is a CRXJS build-time transform that returns the
// emitted content-script file name. Vitest (no CRXJS plugin) must not load the
// real content script, so stub it to a plain path string.
vi.mock('../../../app/content/flowRecorder.js?script&iife', () => ({
  default: 'app/content/flowRecorder.js',
}));

// Keep the service worker's recording logic isolated from real vault crypto.
vi.mock('../../../app/flows/flowsStorage.js', () => ({
  saveFlow: vi.fn(async (flow) => ({ id: 'flow_1', name: flow.name, stepCount: flow.steps.length })),
  saveDraft: vi.fn(async () => {}),
  getDraft: vi.fn(async () => null),
  clearDraft: vi.fn(async () => {}),
  requestOpenFlow: vi.fn(async () => {}),
}));

import {
  startFlowRecording,
  stopFlowRecording,
  getFlowRecordingState,
  resetFlowRecordingForTests,
  handleFlowRecorderMessage,
  installFlowRecordingListeners,
} from '../../../app/flows/recording.js';
import { getDraft, saveDraft } from '../../../app/flows/flowsStorage.js';

const TABS = {
  created: [],
  messages: [],
  executed: [],
};

function installChromeMock(overrides = {}) {
  const chrome = {
    scripting: {
      executeScript: vi.fn(async () => {
        TABS.executed.push(...arguments);
      }),
    },
    tabs: {
      create: vi.fn(async ({ url }) => {
        // Chrome returns the tab before navigation commits: `.url` is still
        // `about:blank` at this instant. This is the exact behavior that
        // previously broke recording.
        const tab = { id: 42, url: 'about:blank', pendingUrl: url };
        TABS.created.push(tab);
        return tab;
      }),
      get: vi.fn(async () => null),
      query: vi.fn(async () => []),
      update: vi.fn(async () => {}),
      sendMessage: vi.fn(async (tabId, msg) => {
        TABS.messages.push([tabId, msg]);
      }),
    },
    windows: {
      update: vi.fn(async () => {}),
    },
    runtime: {
      getURL: vi.fn((path) => `chrome-extension://testid/${path}`),
    },
    action: {
      setBadgeText: vi.fn(async () => {}),
      setBadgeBackgroundColor: vi.fn(async () => {}),
    },
    ...overrides,
  };
  globalThis.chrome = chrome;
  return chrome;
}

beforeEach(() => {
  TABS.created.length = 0;
  TABS.messages.length = 0;
  TABS.executed.length = 0;
});

afterEach(() => {
  resetFlowRecordingForTests();
  delete globalThis.chrome;
});

describe('startFlowRecording', () => {
  it('uses the requested URL, not the about:blank tab URL, when opening a new tab', async () => {
    const chrome = installChromeMock();
    const result = await startFlowRecording(
      { url: 'https://example.com', name: 'Repro' },
      {},
    );

    expect(result.ok).toBe(true);
    expect(result.tabId).toBe(42);
    expect(chrome.tabs.create).toHaveBeenCalledWith({ url: 'https://example.com', active: true });
    // Regression: the session must record the requested page, not about:blank.
    expect(getFlowRecordingState().startUrl).toBe('https://example.com');
    expect(getFlowRecordingState().steps[0].url).toBe('https://example.com');
  });

  it('falls back to the sender tab URL when no URL is requested', async () => {
    installChromeMock();
    const result = await startFlowRecording(
      { name: 'Current tab' },
      { tab: { id: 7, url: 'https://example.com/guide' } },
    );

    expect(result.ok).toBe(true);
    expect(getFlowRecordingState().startUrl).toBe('https://example.com/guide');
  });

  it('resolves the active tab when neither URL nor sender tab is given', async () => {
    installChromeMock({
      tabs: {
        create: vi.fn(async () => ({ id: 1 })),
        get: vi.fn(async () => null),
        query: vi.fn(async () => [{ id: 9, url: 'https://example.com/home' }]),
        sendMessage: vi.fn(async () => {}),
      },
    });
    const result = await startFlowRecording({ name: 'Active tab' }, {});

    expect(result.ok).toBe(true);
    expect(getFlowRecordingState().startUrl).toBe('https://example.com/home');
  });

  it('rejects an unsupported requested URL before creating any tab', async () => {
    const chrome = installChromeMock();
    const result = await startFlowRecording({ url: 'chrome://settings', name: 'Nope' }, {});

    expect(result.ok).toBe(false);
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });

  it('discards a recording that captured no steps', async () => {
    installChromeMock();
    await startFlowRecording({ url: 'https://example.com', name: 'Empty' }, {});
    const result = await stopFlowRecording({});

    expect(result.ok).toBe(true);
    expect(result.discarded).toBe(true);
    expect(getFlowRecordingState()).toBeNull();
  });
});

describe('flow review', () => {
  /** Record one click then stop-and-save, so `lastSavedFlowId` is set. */
  async function recordAndSave() {
    await startFlowRecording({ url: 'https://example.com', name: 'Review me' }, {});
    await handleFlowRecorderMessage(
      {
        type: 'um_flow_rec_step',
        step: { type: 'click', target: { sel: [{ k: 'css', v: '#go' }] }, label: 'Go' },
      },
      { tab: { id: 42, url: 'https://example.com' } },
    );
    return stopFlowRecording({});
  }

  it('opens a dashboard tab at the flows editor when none is open', async () => {
    const chrome = installChromeMock();
    const saved = await recordAndSave();
    expect(saved.ok).toBe(true);

    const result = await handleFlowRecorderMessage({ type: 'um_rec_review' }, {});

    expect(result.ok).toBe(true);
    expect(chrome.runtime.getURL).toHaveBeenCalledWith('entries/index.html');
    expect(chrome.tabs.create).toHaveBeenCalledWith({
      url: 'chrome-extension://testid/entries/index.html?open=flows',
      active: true,
    });
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });

  it('navigates an existing dashboard tab and focuses its window', async () => {
    const chrome = installChromeMock({
      tabs: {
        create: vi.fn(async ({ url }) => {
          const tab = { id: 42, url: 'about:blank', pendingUrl: url };
          TABS.created.push(tab);
          return tab;
        }),
        get: vi.fn(async () => null),
        query: vi.fn(async () => [
          { id: 7, windowId: 3, url: 'chrome-extension://testid/entries/index.html' },
        ]),
        update: vi.fn(async () => {}),
        sendMessage: vi.fn(async () => {}),
      },
    });
    await recordAndSave();
    // `recordAndSave` opened the recording tab via `tabs.create`; isolate the
    // review call so the assertion below only sees review-time navigation.
    chrome.tabs.create.mockClear();

    const result = await handleFlowRecorderMessage({ type: 'um_rec_review' }, {});

    expect(result.ok).toBe(true);
    expect(chrome.tabs.update).toHaveBeenCalledWith(7, {
      url: 'chrome-extension://testid/entries/index.html?open=flows',
      active: true,
    });
    expect(chrome.windows.update).toHaveBeenCalledWith(3, { focused: true });
    expect(chrome.tabs.create).not.toHaveBeenCalled();
  });

  it('does nothing when no flow was saved', async () => {
    const chrome = installChromeMock();

    const result = await handleFlowRecorderMessage({ type: 'um_rec_review' }, {});

    expect(result.ok).toBe(false);
    expect(chrome.tabs.create).not.toHaveBeenCalled();
    expect(chrome.tabs.update).not.toHaveBeenCalled();
  });
});

describe('a service worker restart', () => {
  const live = {
    name: 'Live',
    startUrl: 'https://example.com',
    steps: [{ type: 'goto', url: 'https://example.com' }],
    startedAt: Date.now(),
    tabId: 42,
    paused: false,
    lastUrl: 'https://example.com',
    lastStepAt: Date.now(),
  };

  /** A worker that just woke: no session in memory, its listeners registered. */
  function wake(draft) {
    getDraft.mockResolvedValueOnce(draft);
    const listeners = {};
    const event = (name) => ({ addListener: (fn) => { listeners[name] = fn; } });
    const chrome = installChromeMock();
    Object.assign(chrome.tabs, { onUpdated: event('updated'), onRemoved: event('removed'), onCreated: event('created') });
    installFlowRecordingListeners();
    return { chrome, listeners };
  }

  it('puts the recorder back after the next page load', async () => {
    const { chrome, listeners } = wake(live);
    listeners.updated(42, { status: 'loading', url: 'https://example.com/next' }, {});

    await vi.waitFor(() => expect(chrome.scripting.executeScript).toHaveBeenCalled());
    expect(getFlowRecordingState().steps.at(-1).url).toBe('https://example.com/next');
    expect(saveDraft).toHaveBeenLastCalledWith(expect.objectContaining({ tabId: 42 }));
  });

  it('keeps the steps of a closed tab but does not revive it', async () => {
    const { listeners } = wake(live);
    listeners.removed(42);
    await vi.waitFor(() => expect(saveDraft).toHaveBeenLastCalledWith(expect.objectContaining({ tabId: null })));

    resetFlowRecordingForTests();
    wake({ ...live, tabId: null });
    const reply = await handleFlowRecorderMessage({ type: 'um_flow_rec_hello' }, { tab: { id: 42 } });
    expect(reply.ok).toBe(false);
  });
});

describe('the click a browser makes for Enter', () => {
  it('takes the place of the key step', async () => {
    installChromeMock();
    await startFlowRecording({ url: 'https://example.com', name: 'Enter' }, {});
    const sender = { tab: { id: 42 }, url: 'https://example.com/' };
    const target = { sel: [{ k: 'name', v: 'input[name="q"]' }], tag: 'input' };
    await handleFlowRecorderMessage({ type: 'um_flow_rec_step', step: { type: 'key', key: 'Enter', target } }, sender);
    await handleFlowRecorderMessage({ type: 'um_flow_rec_step', step: { type: 'click', target }, replacesKey: true }, sender);

    expect(getFlowRecordingState().steps.map((s) => s.type)).toEqual(['goto', 'click']);
  });
});
