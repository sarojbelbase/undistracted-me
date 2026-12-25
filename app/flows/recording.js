/**
 * Flow recording session, owned by the service worker.
 *
 * The page script is disposable: navigation kills it, so the draft lives in
 * `chrome.storage.session` and the SW re-injects the recorder after each load.
 * The worker is disposable too: a live recording is restored from that draft.
 * Steps are capped by `schema.js`; nothing secret is ever captured here.
 *
 * @since 5.4.0
 */

import recorderScript from '../content/flowRecorder.js?script&iife';
import { MAX_RECORD_MS, MAX_STEPS, isRecordableUrl, normalizeStep } from './schema.js';
import {
  saveFlow,
  saveDraft,
  getDraft,
  clearDraft,
  requestOpenFlow,
} from './flowsStorage.js';

const IDLE_STOP_MS = 10 * 60 * 1000;
const NAV_WINDOW_MS = 1500;
const RECORDER_FILE = recorderScript;
const BADGE_COLOR = '#e5484d';

/** @type {null | {tabId:number,name:string,startUrl:string,steps:object[],startedAt:number,lastStepAt:number,paused:boolean,lastUrl:string}} */
let session = null;

/** The read of the draft, made once per worker lifetime. */
let restoring = null;

/** Flow id of the most recent successful save, used by the Review action. */
let lastSavedFlowId = null;

function now() {
  return Date.now();
}

function newId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

/** Canonical comparison so `example.com` and `example.com/` count as one page. */
function sameUrl(a, b) {
  try {
    return new URL(a).href === new URL(b).href;
  } catch {
    return a === b;
  }
}

/** Human label for a goto step, distinguishing pages that share one host. */
function gotoLabel(url) {
  try {
    const u = new URL(url);
    const path = u.pathname === '/' ? '' : u.pathname;
    return `Open ${u.host}${path}${u.hash}`.slice(0, 80);
  } catch {
    return 'Open a page';
  }
}

function gotoStep(url) {
  return {
    id: newId('s'),
    type: 'goto',
    origin: originOf(url),
    label: gotoLabel(url),
    url,
  };
}

function draftOf(value) {
  return {
    name: value.name,
    startUrl: value.startUrl,
    steps: value.steps,
    startedAt: value.startedAt,
    tabId: value.tabId,
    paused: value.paused,
    lastUrl: value.lastUrl,
    lastStepAt: value.lastStepAt,
  };
}

async function persistDraft() {
  if (!session) return;
  await saveDraft(draftOf(session));
}

/** Keep the steps of a recording that ended, for Save or Discard later. */
async function keepDraft(value) {
  await saveDraft(draftOf({ ...value, tabId: null }));
}

function recorderConfig() {
  return {
    type: 'um_rec_config',
    active: true,
    paused: session?.paused === true,
    startedAt: session?.startedAt ?? now(),
    stepCount: session?.steps?.length ?? 0,
    // A recorded password never goes back into a page: the bar needs labels only.
    steps: (session?.steps ?? []).map(({ value, ...step }) => (step.secret ? step : { ...step, value })),
    lastLabel: session?.steps?.at(-1)?.label ?? '',
  };
}

async function inject(tabId, immediate = false) {
  if (!chrome?.scripting?.executeScript) return false;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [RECORDER_FILE],
      injectImmediately: immediate,
    });
    return true;
  } catch {
    return false;
  }
}

async function sendToTab(tabId, message) {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    /* tab may be gone or not ready */
  }
}

async function setBadge(tabId, on) {
  try {
    await chrome.action.setBadgeText({ tabId, text: on ? 'REC' : '' });
    if (on) await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_COLOR });
  } catch {
    /* tab closed */
  }
}

function supportedUrl(url) {
  return isRecordableUrl(url) && !/^(chrome|about|edge|moz-extension|view-source):/i.test(url);
}

async function resolveTab(message, sender) {
  if (Number.isInteger(message?.tabId)) {
    const tab = await chrome.tabs.get(message.tabId).catch(() => null);
    return tab ?? null;
  }
  if (message?.url) {
    const url = String(message.url);
    if (!supportedUrl(url)) return null;
    return chrome.tabs.create({ url, active: true });
  }
  if (sender?.tab?.id) return sender.tab;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ?? null;
}

async function start(message = {}, sender = {}) {
  await ensureSession();
  if (session) {
    const sameTab = session.tabId === sender?.tab?.id;
    if (!sameTab) return { ok: false, reason: 'busy' };
    await inject(session.tabId);
    return { ok: true, tabId: session.tabId, resumed: true };
  }

  const tab = await resolveTab(message, sender);
  if (!tab?.id) return { ok: false, reason: 'no_tab' };
  // A tab just created by `tabs.create` still reports `about:blank` until its
  // first navigation commits, so prefer the explicitly requested URL when one
  // was given. Recording from the current tab has no requested URL and falls
  // back to the tab's live URL.
  const requestedUrl = typeof message?.url === 'string' ? message.url : '';
  const startUrl = requestedUrl && supportedUrl(requestedUrl)
    ? requestedUrl
    : (tab.url ?? '');
  if (!supportedUrl(startUrl)) return { ok: false, reason: 'unsupported' };

  const name = typeof message.name === 'string' && message.name.trim()
    ? message.name.trim().slice(0, 80)
    : 'Untitled flow';

  session = {
    tabId: tab.id,
    name,
    startUrl,
    steps: [gotoStep(startUrl)],
    startedAt: now(),
    lastStepAt: now(),
    paused: false,
    lastUrl: startUrl,
  };

  await persistDraft();
  await setBadge(tab.id, true);
  await inject(tab.id, true);
  await sendToTab(tab.id, recorderConfig());
  return { ok: true, tabId: tab.id, name };
}

/** Pick up a recording that a service worker restart interrupted. */
async function ensureSession() {
  restoring ??= Promise.resolve(getDraft()).then((draft) => {
    // A draft without a tab belongs to a recording that already ended.
    if (session || !Number.isInteger(draft?.tabId)) return;
    session = {
      tabId: draft.tabId,
      name: draft.name || 'Untitled flow',
      startUrl: draft.startUrl,
      steps: draft.steps,
      startedAt: draft.startedAt,
      lastStepAt: draft.lastStepAt ?? now(),
      paused: draft.paused === true,
      lastUrl: draft.lastUrl || draft.startUrl,
    };
  }).catch(() => {});
  await restoring;
  return session;
}

async function handleStep(message, sender) {
  const tabId = sender?.tab?.id;
  if (!Number.isInteger(tabId)) return { ok: false };
  if (!(await ensureSession()) || session.tabId !== tabId) return { ok: false };

  if (now() - session.lastStepAt > IDLE_STOP_MS) {
    await stop({ discard: true });
    return { ok: false, reason: 'idle' };
  }
  const step = normalizeStep(message.step);
  if (!step) return { ok: false, reason: 'invalid' };

  // The browser's own click for an Enter press takes the place of the key.
  if (message.replacesKey === true && session.steps.at(-1)?.type === 'key') session.steps.pop();
  if (session.steps.length >= MAX_STEPS) {
    await sendToTab(tabId, {
      type: 'um_rec_toast',
      message: 'This flow reached 200 steps. Stop and save it, then start another.',
    });
    return { ok: false, reason: 'limit' };
  }

  // The page that sent it, not where its tab is by now.
  if (step.type !== 'goto') step.origin = originOf(sender.url ?? sender.tab.url ?? session.startUrl);
  session.steps.push(step);
  session.lastStepAt = now();
  await persistDraft();
  return { ok: true };
}

async function handleHello(_message, sender) {
  const tabId = sender?.tab?.id;
  await ensureSession();
  if (!Number.isInteger(tabId) || !session || session.tabId !== tabId) return { ok: false };
  await inject(tabId);
  await sendToTab(tabId, recorderConfig());
  return { ok: true };
}

async function handleTabUpdated(tabId, changeInfo, tab) {
  await ensureSession();
  if (!session || session.tabId !== tabId) return;
  const url = changeInfo.url ?? tab?.url;
  if (!url) return;

  if (changeInfo.status === 'loading' && session.lastUrl && !sameUrl(url, session.lastUrl)) {
    const previous = session.steps[session.steps.length - 1];
    if (previous && (previous.type === 'click' || previous.type === 'key')
      && now() - session.lastStepAt <= NAV_WINDOW_MS) {
      previous.nav = true;
    }
    session.lastUrl = url;
    session.lastStepAt = now();
    if (supportedUrl(url)) session.steps.push(gotoStep(url));
    await persistDraft();
  }

  if (changeInfo.status === 'complete') {
    await inject(tabId);
    await sendToTab(tabId, recorderConfig());
  } else if (changeInfo.status === 'loading') {
    await inject(tabId, true);
  }
}

async function handleTabRemoved(tabId) {
  await ensureSession();
  if (!session || session.tabId !== tabId) return;
  const ended = session;
  session = null;
  // The Flows tab offers Save or Discard.
  await keepDraft(ended);
  await setBadge(tabId, false);
}

async function handleTabCreated(tab) {
  await ensureSession();
  if (!session) return;
  if (tab?.openerTabId === session.tabId) {
    await sendToTab(session.tabId, {
      type: 'um_rec_toast',
      message: 'That opened a new tab. Flows record one tab.',
    });
  }
}

async function pause(paused) {
  await ensureSession();
  if (!session) return { ok: false };
  session.paused = paused === true;
  await persistDraft();
  await sendToTab(session.tabId, { ...recorderConfig(), paused: session.paused });
  return { ok: true, paused: session.paused };
}

/**
 * Stop and save, or discard. A flow with no captured steps is discarded.
 *
 * @param {{discard?:boolean}} [options]
 */
async function stop(options = {}) {
  await ensureSession();
  if (!session) return { ok: false, reason: 'idle' };
  const current = session;
  session = null;
  await setBadge(current.tabId, false);

  const captured = current.steps.filter((step) => step.type !== 'goto');
  if (options.discard === true || captured.length === 0) {
    await clearDraft();
    await sendToTab(current.tabId, { type: 'um_rec_stopped' });
    return { ok: true, discarded: true };
  }

  try {
    const meta = await saveFlow({
      name: current.name,
      startUrl: current.startUrl,
      steps: current.steps,
      flags: { visible: true },
    });
    lastSavedFlowId = meta.id;
    await clearDraft();
    await requestOpenFlow(meta.id);
    await sendToTab(current.tabId, {
      type: 'um_rec_saved',
      name: meta.name,
      stepCount: meta.stepCount,
    });
    return { ok: true, flowId: meta.id, stepCount: meta.stepCount };
  } catch (error) {
    // Keep the draft so the user can retry from the Flows tab.
    await keepDraft(current);
    await sendToTab(current.tabId, {
      type: 'um_rec_toast',
      message: error?.code === 'limit'
        ? 'You have reached 50 flows. Delete one before saving another.'
        : 'Could not save this flow. Your recording is still here.',
    });
    return { ok: false, reason: error?.code ?? 'save_failed' };
  }
}

/**
 * Open the dashboard at the Flows editor so the user can review the flow that
 * was just saved. Re-asserts the open request (a Flows tab may have already
 * consumed it) and navigates an existing dashboard tab or opens a new one.
 */
async function reviewFlow() {
  if (!lastSavedFlowId) return { ok: false };
  await requestOpenFlow(lastSavedFlowId);
  const base = chrome.runtime.getURL('entries/index.html');
  const targetUrl = `${base}?open=flows`;
  try {
    const tabs = await chrome.tabs.query({});
    const existing = tabs.find(
      (tab) => typeof tab?.url === 'string' && tab.url.startsWith(base),
    );
    if (existing && Number.isInteger(existing.id)) {
      await chrome.tabs.update(existing.id, { url: targetUrl, active: true });
      if (Number.isInteger(existing.windowId)) {
        await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
      }
    } else {
      await chrome.tabs.create({ url: targetUrl, active: true });
    }
  } catch {
    /* opening the dashboard is best-effort */
  }
  return { ok: true };
}

/** Handle recorder messages coming from a content script. */
export async function handleFlowRecorderMessage(message, sender) {
  if (!message || typeof message !== 'object') return { ok: false };
  switch (message.type) {
    case 'um_flow_rec_hello':
      return handleHello(message, sender);
    case 'um_flow_rec_step':
      return handleStep(message, sender);
    case 'um_rec_pause':
      return pause(message.paused);
    case 'um_rec_stop':
      return stop({ discard: message.save !== true });
    case 'um_rec_review':
      return reviewFlow();
    default:
      return { ok: false };
  }
}

/** Start recording. */
export async function startFlowRecording(message, sender) {
  return start(message, sender);
}

/** Pause or resume the active recording. */
export async function setFlowRecordingPaused(paused) {
  return pause(paused);
}

/** Stop the active recording (save by default). */
export async function stopFlowRecording(options = {}) {
  return stop(options);
}

/** Current in-memory recording, for tests and diagnostics. */
export function getFlowRecordingState() {
  return session
    ? { ...session, steps: session.steps.map((step) => ({ ...step })) }
    : null;
}

/** Hook tab lifecycle events into the recording session. */
export function installFlowRecordingListeners() {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    handleTabUpdated(tabId, changeInfo, tab).catch(() => {});
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    handleTabRemoved(tabId).catch(() => {});
  });
  chrome.tabs.onCreated.addListener((tab) => {
    handleTabCreated(tab).catch(() => {});
  });
}

/** Auto-stop stale recordings; call from the minute alarm. */
export async function checkFlowRecordingTimeout() {
  await ensureSession();
  if (!session) return;
  if (now() - session.startedAt >= MAX_RECORD_MS || now() - session.lastStepAt >= IDLE_STOP_MS) {
    await stop({ discard: false });
  }
}

/** Test seam: clear module state without touching storage. */
export function resetFlowRecordingForTests() {
  session = null;
  restoring = null;
  lastSavedFlowId = null;
}
