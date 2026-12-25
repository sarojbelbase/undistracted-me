/**
 * Flow run loop, owned by the service worker.
 *
 * One run at a time. The run pointer lives in `chrome.storage.session` so the
 * watchdog can abort it after a service-worker restart. Failures are loud and
 * never retried; the tab is left open for inspection.
 *
 * @since 5.4.0
 */

import { ICON } from '../constants/notifications.js';
import playerScript from '../content/flowPlayer.js?script&iife';
import { MAX_RUN_MS, flattenSteps } from './schema.js';
import { resolveLeaf } from './inputs.js';
import {
  getFlow,
  getFlowMeta,
  getActiveRun,
  canRunFlowUnattended,
  markTested,
  recordRun,
  setActiveRun,
  clearActiveRun,
} from './flowsStorage.js';

const PLAYER_FILE = playerScript;
const KEEPALIVE_MS = 20_000;
const LOAD_TIMEOUT_MS = 30_000;
const SETTLE_MS = 300;
const HANDOFF_MS = 10 * 60_000;
// Why a run stopped, in the words of the Flows tab. The worker does not load the
// tab's copy file, so they are written here too.
const REASON_TEXT = {
  not_found: 'could not find it on the page',
  covered: 'something is covering it',
  disabled: 'it is turned off on the page',
  origin: 'the page moved to another site',
  input_site: 'its detail is for another site',
  input_missing: 'its detail was removed',
  bad_selector: "this step can't be read",
  blocked: 'the site ignored the click',
  missing: 'this flow is not on this device',
  busy: 'another flow is running',
  unattended: 'Run on its own is off',
  vault: "this flow can't be opened on this device",
  timeout: 'the page took too long',
  stopped: 'it was stopped',
};

/** @type {null | {flowId:string,name:string,runId:string,tabId:number,index:number,startedAt:number,waitedMs:number,source:string,waiting:boolean,openedByFlow:boolean,stop:boolean}} */
let active = null;
let keepalive = null;
let continueResolver = null;
let stopResolver = null;
let recovered = null;

function now() {
  return Date.now();
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function notify(id, title, message) {
  if (!chrome?.notifications?.create) return;
  try {
    await chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: ICON,
      title,
      message,
    });
  } catch {
    /* notifications unavailable */
  }
}

function startKeepalive() {
  if (keepalive) return;
  keepalive = setInterval(() => {
    chrome.runtime?.getPlatformInfo?.().catch(() => {});
  }, KEEPALIVE_MS);
}

function stopKeepalive() {
  if (keepalive) clearInterval(keepalive);
  keepalive = null;
}

async function waitForLoad(tabId, timeoutMs = LOAD_TIMEOUT_MS) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab?.status === 'complete') return true;
  } catch {
    return false;
  }
  return new Promise((resolve) => {
    let timer = null;
    const finish = (ok) => {
      try {
        chrome.tabs.onUpdated.removeListener(listener);
      } catch {
        /* ignore */
      }
      if (timer) clearTimeout(timer);
      resolve(ok);
    };
    const listener = (updatedId, info) => {
      if (updatedId === tabId && info.status === 'complete') finish(true);
    };
    chrome.tabs.onUpdated.addListener(listener);
    timer = setTimeout(() => finish(false), timeoutMs);
  });
}

function waitForContinue() {
  return new Promise((resolve) => {
    let timer = null;
    const done = (ok) => {
      // Left running, this timer would end the next handoff early.
      clearTimeout(timer);
      continueResolver = null;
      stopResolver = null;
      resolve(ok);
    };
    continueResolver = () => done(true);
    stopResolver = () => done(false);
    timer = setTimeout(() => done(false), HANDOFF_MS);
  });
}

/** The cap is on the run's own work: your turn has its own limit. */
function overTime(run) {
  return !run.waiting && now() - run.startedAt - run.waitedMs > MAX_RUN_MS;
}

/** Written where the next worker can find it, should this one stop. */
function savePointer(run) {
  return setActiveRun({
    runId: run.runId,
    flowId: run.flowId,
    name: run.name,
    source: run.source,
    tabId: run.tabId,
    i: run.index,
    startedAt: run.startedAt,
    waiting: run.waiting,
  });
}

async function injectPlayer(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [PLAYER_FILE],
    });
    return true;
  } catch {
    return false;
  }
}

/** Tell the in-page bar the run is over so its Stop button becomes a Close. */
async function notifyPlayerDone(tabId, ok) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'um_flow_done', ok });
  } catch {
    /* tab closed or player not injected */
  }
}

async function playStepInTab(tabId, step, opts) {
  const injected = await injectPlayer(tabId);
  if (!injected) return { ok: false, reason: 'not_found' };
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (s, o) => window.__umFlowPlay(s, o),
      args: [step, opts],
    });
    return result?.result ?? { ok: false, reason: 'not_found' };
  } catch {
    return { ok: false, reason: 'not_found' };
  }
}

function evalInTabRunner(condition, scope, waitMs) {
  return window.__umFlowEval(condition, scope, waitMs);
}

async function evalInTab(tabId, condition, scope, waitMs) {
  const injected = await injectPlayer(tabId);
  if (!injected) return false;
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: evalInTabRunner,
      args: [condition, scope, waitMs],
    });
    return Boolean(result?.result);
  } catch {
    return false;
  }
}

function loopInTabRunner(anchorTarget, scope, waitMs) {
  return window.__umFlowLoop(anchorTarget, scope, waitMs);
}

async function loopInTab(tabId, anchorTarget, scope, waitMs) {
  const injected = await injectPlayer(tabId);
  if (!injected) return { count: 0, container: null };
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: loopInTabRunner,
      args: [anchorTarget, scope, waitMs],
    });
    return result?.result ?? { count: 0, container: null };
  } catch {
    return { count: 0, container: null };
  }
}

async function stopRunInternal(reason, atStep) {
  if (!active) return { ok: false, reason: 'idle' };
  const run = active;
  active = null;
  stopKeepalive();
  stopResolver?.();
  return endFailedRun(run, reason, atStep);
}

/** Record and announce a run that did not finish. */
async function endFailedRun(run, reason, atStep) {
  await clearActiveRun();
  await recordRun({
    flowId: run.flowId,
    at: run.startedAt,
    ms: now() - run.startedAt,
    ok: false,
    failedAt: atStep ?? run.index,
    reason,
    source: run.source,
  });
  await notifyPlayerDone(run.tabId, false);
  await notify(
    `flow-run-${run.runId}`,
    `Flow stopped: ${run.name}`,
    `Stopped at step ${Math.max(1, atStep ?? run.index)}: ${REASON_TEXT[reason] ?? reason}. The tab is still open.`,
  );
  return { ok: false, reason };
}

async function finishOk(run) {
  active = null;
  stopKeepalive();
  await clearActiveRun();
  await recordRun({
    flowId: run.flowId,
    at: run.startedAt,
    ms: now() - run.startedAt,
    ok: true,
    source: run.source,
  });
  if (run.source === 'manual') {
    await markTested(run.flowId);
    await notifyPlayerDone(run.tabId, true);
  }
  if (run.source !== 'manual' && run.openedByFlow) {
    try {
      await chrome.tabs.remove(run.tabId);
    } catch {
      /* already closed */
    }
  }
  return { ok: true, flowId: run.flowId };
}

async function dropStaleRun() {
  const stale = await getActiveRun();
  if (stale) await endFailedRun({ ...stale, index: stale.i }, 'stopped');
}

/**
 * A run cannot outlive the worker that drives it, so a pointer found at start
 * belongs to a dead one. Looked for once, and before any new run writes its own.
 */
export function recoverFlowRun() {
  recovered ??= dropStaleRun().catch(() => {});
  return recovered;
}

/**
 * Start a flow run.
 *
 * @param {{flowId:string, source?:string, routineId?:string}} input
 */
export async function startFlowRun(input = {}) {
  const flowId = typeof input.flowId === 'string' ? input.flowId : '';
  if (!flowId) return { ok: false, reason: 'missing' };
  if (active) {
    if (input.source !== 'manual') {
      await notify(
        'flow-busy',
        'Flow skipped',
        'Another flow is already running. Try again when it finishes.',
      );
    }
    return { ok: false, reason: 'busy' };
  }

  const source = typeof input.source === 'string' ? input.source : 'manual';
  const run = {
    flowId,
    name: '',
    runId: `run_${now().toString(36)}`,
    tabId: null,
    index: 0,
    startedAt: now(),
    waitedMs: 0,
    source,
    waiting: false,
    openedByFlow: true,
    stop: false,
  };
  // Taken before the first await, so a second start finds it.
  active = run;
  let opened;
  try {
    await recoverFlowRun();
    opened = await openFlowTab(run);
  } finally {
    if (!opened?.payload && active === run) active = null;
  }
  if (!opened.payload) return opened;

  await savePointer(run);
  startKeepalive();

  // Keep the caller responsive: a routine tick must not await the whole run.
  executeRun(opened.payload, run).catch(async () => {
    if (active === run) await stopRunInternal('not_found', run.index);
  });
  return { ok: true, runId: run.runId, tabId: run.tabId };
}

/** Check that the flow may run and open its tab: `{ payload }`, or why not. */
async function openFlowTab(run) {
  const { flowId, source } = run;
  const meta = await getFlowMeta(flowId);
  if (!meta) {
    await recordRun({
      flowId,
      at: now(),
      ms: 0,
      ok: false,
      reason: 'missing',
      source,
    });
    return { ok: false, reason: 'missing' };
  }
  run.name = meta.name;

  if (source !== 'manual' && !(await canRunFlowUnattended(flowId))) {
    await notify(
      `flow-skipped-${flowId}`,
      'Flow did not run',
      `"${meta.name}" can't run on its own yet. Open Flows to finish setting it up.`,
    );
    await recordRun({
      flowId,
      at: now(),
      ms: 0,
      ok: false,
      reason: 'unattended',
      source,
    });
    return { ok: false, reason: 'unattended' };
  }

  let payload;
  try {
    ({ payload } = await getFlow(flowId));
  } catch {
    await recordRun({
      flowId,
      at: now(),
      ms: 0,
      ok: false,
      reason: 'vault',
      source,
    });
    return { ok: false, reason: 'vault' };
  }

  try {
    const tab = await chrome.tabs.create({
      url: payload.startUrl,
      active: meta.flags.visible !== false || source === 'manual',
    });
    run.tabId = tab.id;
  } catch {
    return { ok: false, reason: 'no_tab' };
  }
  return { payload };
}

async function executeRun(payload, run) {
  if (!(await waitForLoad(run.tabId))) {
    if (active === run) await stopRunInternal('timeout', 0);
    return;
  }

  const meta = await getFlowMeta(run.flowId);
  const waitMs = meta?.flags?.waitMs ?? 10_000;
  const total = flattenSteps(payload.steps).filter((s) => s.type !== 'if' && s.type !== 'each').length;
  let leafIndex = 0;
  const stack = [{ steps: payload.steps, cursor: 0, scope: [] }];

  while (stack.length > 0) {
    if (!active || active !== run) return;
    if (run.stop || overTime(run)) {
      await stopRunInternal(run.stop ? 'stopped' : 'timeout', leafIndex);
      return;
    }

    const frame = stack[stack.length - 1];
    if (frame.cursor >= frame.steps.length) {
      stack.pop();
      continue;
    }
    const step = frame.steps[frame.cursor];
    frame.cursor += 1;

    if (step.type === 'if') {
      const cond = await evalInTab(run.tabId, step.condition, frame.scope, waitMs);
      stack.push({ steps: cond ? step.then : step.else, cursor: 0, scope: frame.scope });
      continue;
    }

    if (step.type === 'each') {
      const info = await loopInTab(run.tabId, step.target, frame.scope, waitMs);
      if (info.count > 0) {
        for (let i = info.count - 1; i >= 0; i -= 1) {
          const childScope = info.container
            ? [...frame.scope, { selector: info.container, index: i }]
            : frame.scope;
          stack.push({ steps: step.body, cursor: 0, scope: childScope });
        }
      }
      continue;
    }

    // leaf
    leafIndex += 1;
    run.index = leafIndex;
    await savePointer(run);

    // A step bound to an input gets its saved value here, in memory, for this
    // one call. An input set to "ask" (or with nothing saved) becomes a handoff.
    const resolved = resolveLeaf(step, payload.inputs);
    if (resolved.mode === 'fail') {
      await stopRunInternal(resolved.reason, leafIndex);
      return;
    }
    const asHandoff = step.type === 'handoff' || resolved.mode === 'ask';
    const handoffLabel = resolved.mode === 'ask' ? resolved.label : step.label;
    const playable = resolved.mode === 'play' ? resolved.step : step;

    let result;
    if (step.type === 'goto') {
      try {
        await chrome.tabs.update(run.tabId, { url: step.url });
        result = { ok: await waitForLoad(run.tabId) };
        if (!result.ok) result.reason = 'timeout';
      } catch {
        result = { ok: false, reason: 'not_found' };
      }
    } else if (asHandoff) {
      run.waiting = true;
      await savePointer(run);
      try {
        await chrome.tabs.update(run.tabId, { active: true });
      } catch {
        /* tab gone */
      }
      if (!run.source || run.source !== 'manual') {
        await notify(
          `flow-handoff-${run.runId}`,
          `Your turn: ${run.name}`,
          handoffLabel || 'Finish this step in the tab, then press Continue.',
        );
      }
      const waitingSince = now();
      result = { ok: await waitForContinue() };
      run.waitedMs += now() - waitingSince;
      run.waiting = false;
      if (!result.ok) {
        if (active === run) await stopRunInternal('stopped', leafIndex);
        return;
      }
    } else {
      result = await playStepInTab(run.tabId, playable, {
        waitMs,
        name: run.name,
        index: leafIndex,
        total,
        scope: frame.scope,
      });
    }

    if (!result?.ok) {
      await stopRunInternal(result?.reason ?? 'not_found', leafIndex);
      return;
    }

    if (step.nav) {
      if (!(await waitForLoad(run.tabId))) {
        await stopRunInternal('timeout', leafIndex);
        return;
      }
    } else {
      await sleep(SETTLE_MS);
    }
  }

  if (active === run) await finishOk(run);
}

/** Resume a paused handoff. */
export function continueFlowRun() {
  if (!active || !active.waiting || !continueResolver) return { ok: false };
  continueResolver();
  return { ok: true };
}

/** Ask the current run to stop at the next step boundary. */
export async function stopFlowRun() {
  if (!active) return { ok: false };
  active.stop = true;
  if (stopResolver) {
    const resolve = stopResolver;
    stopResolver = null;
    resolve();
  } else if (active.waiting) {
    await stopRunInternal('stopped', active.index);
  }
  return { ok: true };
}

/** A tab that belonged to a run disappeared. */
export async function handleFlowTabRemoved(tabId) {
  if (!active || active.tabId !== tabId) return;
  await stopRunInternal('stopped', active.index);
}

/** Watchdog: abort a run that outlived the 5 minute cap. */
export async function checkFlowRunTimeout() {
  if (!active) return;
  if (overTime(active)) await stopRunInternal('timeout', active.index);
}

/** Current run state, for tests and the UI. */
export function getFlowRunState() {
  return active ? { ...active } : null;
}

/** Test seam. */
export function resetFlowRunForTests() {
  active = null;
  stopKeepalive();
  continueResolver = null;
  stopResolver = null;
  recovered = null;
}
