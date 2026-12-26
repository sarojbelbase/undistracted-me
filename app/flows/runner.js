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
const MOVE_POLL_MS = 100;
/** A page that moved and has been quiet this long has arrived where it was going. */
const MOVE_QUIET_MS = 1500;
/** Steps after which an address change is the page's own doing. */
const MOVES_PAGE = new Set(['click', 'key', 'select', 'check']);
/** Steps that are done once begun, so a page that leaves then has had them. */
const DONE_ONCE_BEGUN = new Set(['click', 'key', 'check']);
const HANDOFF_MS = 10 * 60_000;
// Why a run stopped, in the words of the Flows tab. The worker does not load the
// tab's copy file, so they are written here too.
const REASON_TEXT = {
  not_found: 'could not find it on the page',
  covered: 'something is covering it',
  disabled: 'it is turned off on the page',
  origin: 'the page moved to another site',
  elsewhere: 'the page went somewhere else',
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

/** @type {null | {flowId:string,name:string,runId:string,tabId:number,index:number,startedAt:number,waitedMs:number,source:string,waiting:boolean,openedByFlow:boolean,acted:boolean}} */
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

async function playStepInTab(run, step, opts) {
  const injected = await injectPlayer(run.tabId);
  // Stop may have landed while the player was going in.
  if (!injected || active !== run) return { ok: false, reason: 'not_found' };
  run.acted = false;
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: run.tabId },
      func: (s, o) => window.__umFlowPlay(s, o),
      args: [step, opts],
    });
    if (result?.result) return result.result;
  } catch {
    /* the page left before the step could answer */
  }
  // That is the step's own doing only if it had started to act. Typing or
  // picking from a list may have been cut short, so those do not count.
  return run.acted && DONE_ONCE_BEGUN.has(step.type) ? { ok: true } : { ok: false, reason: 'not_found' };
}

/** The player is about to touch the page. `ok: false` tells it not to. */
export function markFlowActing(tabId) {
  if (!active || active.tabId !== tabId) return { ok: false };
  active.acted = true;
  return { ok: true };
}

async function tabUrl(tabId) {
  try {
    return (await chrome.tabs.get(tabId))?.url ?? '';
  } catch {
    return '';
  }
}

/** Where an address points, without what changes from visit to visit. */
function placeOf(url) {
  try {
    const { origin, pathname } = new URL(url);
    return origin + pathname;
  } catch {
    return url;
  }
}

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

/**
 * The page moved and came to rest somewhere other than recorded. Steps that
 * follow check the page themselves. After the last move none may, and a refused
 * sign-in comes back to where it started or ends up on another site.
 */
function cameToRest(seen, start, url, last) {
  if (!last) return { ok: true };
  const strayed = placeOf(seen) === placeOf(start) || originOf(seen) !== originOf(url);
  return strayed ? { ok: false, reason: 'elsewhere' } : { ok: true };
}

/**
 * The address changed while recording because the page moved itself. Wait for it
 * to do that again: loading the recorded address could cut off a form on its way,
 * bring back an old id or lose what the page holds.
 *
 * @param {{start:string,from:string,chained:boolean}} moving `start` is where the
 *   step that moved the page was, `from` where the last address change left it.
 * @returns {Promise<{ok:boolean,matched?:boolean,reason?:string}|null>} null when
 *   the page never moved, so the recorded address should be loaded.
 */
async function followPage(run, { start, from, chained }, url, waitMs, last) {
  const began = now();
  let seen = from;
  let quietSince = began;
  let moved = false;
  while (active === run) {
    let tab;
    try {
      tab = await chrome.tabs.get(run.tabId);
    } catch {
      return { ok: false, reason: 'not_found' };
    }
    if (tab.url !== seen) {
      seen = tab.url;
      moved = true;
      quietSince = now();
    }
    if (tab.status !== 'complete') quietSince = now();
    // In a chain the page may have got there before this first looked.
    else if ((moved || chained) && placeOf(seen) === placeOf(url)) return { ok: true, matched: true };
    else if (moved && now() - quietSince >= MOVE_QUIET_MS) return cameToRest(seen, start, url, last);
    else if (!moved && now() - began >= waitMs) return null;
    if (now() - began >= waitMs + LOAD_TIMEOUT_MS) return { ok: false, reason: 'timeout' };
    await sleep(MOVE_POLL_MS);
  }
  return { ok: false, reason: 'stopped' };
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
  // Freed before anything is awaited, so the next run can start at once.
  active = null;
  stopKeepalive();
  stopResolver?.();
  return endFailedRun(run, reason, atStep);
}

/** Record and announce a run that did not finish. */
async function endFailedRun(run, reason, atStep) {
  // First of all: a step still waiting in the tab must not act after this.
  const told = notifyPlayerDone(run.tabId, false);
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
  await told;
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
    acted: false,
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
  if (active !== run) return { ok: false, reason: 'stopped' };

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
  // Set after a step that can move the page, while its address changes may still come.
  let moving = null;
  const stack = [{ steps: payload.steps, cursor: 0, scope: [] }];

  while (stack.length > 0) {
    if (!active || active !== run) return;
    if (overTime(run)) {
      await stopRunInternal('timeout', leafIndex);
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
    if (active !== run) return;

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
    let after = null; // what a goto that comes next follows
    if (step.type === 'goto') {
      const last = frame.steps[frame.cursor]?.type !== 'goto';
      result = moving ? await followPage(run, moving, step.url, waitMs, last) : null;
      // A chain of moves belongs to the same step. Where the page is as recorded,
      // the next address needs a move of its own. Where it is not, the page may
      // already be past both.
      if (result?.ok) {
        const from = result.matched ? await tabUrl(run.tabId) : moving.from;
        after = { start: moving.start, from, chained: true };
      }
      if (active !== run) return;
      if (!result) {
        try {
          await chrome.tabs.update(run.tabId, { url: step.url });
          result = { ok: await waitForLoad(run.tabId) };
          if (!result.ok) result.reason = 'timeout';
          // A site can send the load elsewhere, as after a refused sign-in.
          else if (moving) {
            const seen = await tabUrl(run.tabId);
            if (placeOf(seen) !== placeOf(step.url)) result = cameToRest(seen, moving.start, step.url, last);
          }
        } catch {
          result = { ok: false, reason: 'not_found' };
        }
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
      // Stopped before there was a wait to end.
      if (active !== run) return;
      const waitingSince = now();
      result = { ok: await waitForContinue() };
      run.waitedMs += now() - waitingSince;
      run.waiting = false;
      if (!result.ok) {
        if (active === run) await stopRunInternal('stopped', leafIndex);
        return;
      }
    } else {
      if (MOVES_PAGE.has(step.type)) {
        const url = await tabUrl(run.tabId);
        after = { start: url, from: url, chained: false };
      }
      if (active !== run) return;
      result = await playStepInTab(run, playable, {
        waitMs,
        name: run.name,
        index: leafIndex,
        total,
        scope: frame.scope,
      });
      if (result?.skipped) after = null;
    }
    // A run that was stopped meanwhile has nothing more to say about the next one.
    if (active !== run) return;
    // Waiting does nothing to the page, so it keeps what came before.
    if (step.type !== 'wait') moving = after;

    if (!result?.ok) {
      await stopRunInternal(result?.reason ?? 'not_found', leafIndex);
      return;
    }

    if (step.nav) {
      const loaded = await waitForLoad(run.tabId);
      if (active !== run) return;
      if (!loaded) {
        await stopRunInternal('timeout', leafIndex);
        return;
      }
    } else {
      await sleep(SETTLE_MS);
      // A form posted back to the same address is not marked as a navigation,
      // yet the next step belongs to the page that is on its way.
      if (MOVES_PAGE.has(step.type)) await waitForLoad(run.tabId);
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

/** End the current run now. */
export async function stopFlowRun() {
  if (!active) return { ok: false };
  await stopRunInternal('stopped', active.index);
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
