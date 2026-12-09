/**
 * Flow player: injected on demand into the tab a run drives.
 *
 * `window.__umFlowPlay(step, opts)` performs one recorded step and returns
 * `{ ok, skipped?, reason? }`. The runner awaits it through
 * `chrome.scripting.executeScript`.
 *
 * Safety rails:
 *  - every DOM step is refused unless `location.origin` matches `step.origin`
 *  - selector strings only reach `querySelector`/`querySelectorAll` in try/catch
 *  - no `eval`, no `Function`, no `innerHTML` from step data
 *
 * @since 5.4.0
 */

import { probeTarget, probeScopedTarget, enumerateAnchor } from '../flows/selectors.js';
import { mountBar } from './flowBar.js';

const MARK = '__umFlowPlay';
const POLL_MS = 100;
const SETTLE_MS = 120;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** True when every non-text candidate is a syntactically invalid selector. */
function hasBadSelector(target) {
  const candidates = Array.isArray(target?.sel) ? target.sel : [];
  if (candidates.length === 0) return true;
  let valid = 0;
  for (const candidate of candidates) {
    if (candidate.k === 'text') {
      valid += 1;
      continue;
    }
    try {
      document.querySelector(candidate.v);
      valid += 1;
    } catch {
      /* invalid selector */
    }
  }
  return valid === 0;
}

/**
 * Probe a target, scoped to a repeating container when one is present.
 */
function probeAt(target, scope, doc) {
  if (Array.isArray(scope) && scope.length) return probeScopedTarget(target, scope, doc);
  return probeTarget(target, doc);
}

/**
 * Poll for a usable target. A MutationObserver wakes the poll early so a slow
 * element resolves in a few milliseconds instead of the full interval.
 */
function waitForTarget(target, waitMs, scope) {
  return new Promise((resolve) => {
    const deadline = Date.now() + Math.max(0, waitMs);
    let done = false;
    let observer = null;
    let interval = null;

    const finish = (result) => {
      if (done) return;
      done = true;
      if (observer) observer.disconnect();
      if (interval) clearInterval(interval);
      resolve(result);
    };

    const attempt = () => {
      const probe = probeAt(target, scope, document);
      if (probe.el) {
        finish({ el: probe.el, reason: null });
        return true;
      }
      if (Date.now() >= deadline) {
        finish({ el: null, reason: probe.reason });
        return true;
      }
      return false;
    };

    if (attempt()) return;

    try {
      observer = new MutationObserver(() => {
        attempt();
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden', 'disabled', 'aria-disabled'],
      });
    } catch {
      observer = null;
    }

    interval = setInterval(() => {
      if (!attempt() && Date.now() >= deadline) {
        const probe = probeAt(target, scope, document);
        finish({ el: null, reason: probe.reason });
      }
    }, POLL_MS);
  });
}

function dispatchMouse(el, type) {
  try {
    if (typeof PointerEvent === 'function' && type.startsWith('pointer')) {
      el.dispatchEvent(new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        buttons: type === 'pointerdown' ? 1 : 0,
      }));
      return;
    }
  } catch {
    /* fall through to MouseEvent */
  }
  el.dispatchEvent(new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    button: 0,
    buttons: type === 'mousedown' ? 1 : 0,
  }));
}

function clickElement(el) {
  try {
    el.scrollIntoView?.({ block: 'center', inline: 'center' });
  } catch {
    /* jsdom has no layout */
  }
  try {
    el.focus?.({ preventScroll: true });
  } catch {
    /* focus can throw on detached nodes */
  }
  dispatchMouse(el, 'pointerdown');
  dispatchMouse(el, 'mousedown');
  dispatchMouse(el, 'pointerup');
  dispatchMouse(el, 'mouseup');
  dispatchMouse(el, 'click');
}

function setNativeValue(el, value) {
  const proto = el.tagName?.toLowerCase() === 'textarea'
    ? HTMLTextAreaElement.prototype
    : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) descriptor.set.call(el, value);
  else el.value = value;
}

function fireInput(el) {
  el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

function fireChange(el) {
  el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
}

function typeInto(el, value) {
  try {
    el.focus?.({ preventScroll: true });
  } catch {
    /* ignore */
  }
  if (el.isContentEditable === true || (el.getAttribute?.('contenteditable') ?? '').toLowerCase() === 'true' || el.getAttribute?.('contenteditable') === '') {
    try {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, value);
    } catch {
      el.textContent = value;
    }
    fireInput(el);
    fireChange(el);
    return;
  }
  setNativeValue(el, value);
  fireInput(el);
  fireChange(el);
}

function selectOption(el, value) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (descriptor?.set) descriptor.set.call(el, value);
  else el.value = value;
  fireInput(el);
  fireChange(el);
  return el.value === value;
}

function dispatchKey(el, key) {
  const base = { key, bubbles: true, cancelable: true, composed: true };
  const down = new KeyboardEvent('keydown', base);
  const accepted = el.dispatchEvent(down);
  el.dispatchEvent(new KeyboardEvent('keypress', base));
  el.dispatchEvent(new KeyboardEvent('keyup', base));
  return { accepted, defaultPrevented: down.defaultPrevented };
}

/**
 * Perform one step.
 *
 * @param {object} step
 * @param {{waitMs?:number,name?:string,index?:number,total?:number,bar?:object|null}} [opts]
 */
export async function playStep(step, opts = {}) {
  if (!step || typeof step !== 'object') return { ok: false, reason: 'bad_selector' };

  const waitMs = Number.isFinite(opts.waitMs) ? opts.waitMs : 10_000;
  const settleMs = Number.isFinite(opts.settleMs) ? opts.settleMs : SETTLE_MS;
  const bar = opts.bar ?? null;

  if (step.origin && window.location.origin !== step.origin) {
    return { ok: false, reason: 'origin' };
  }

  bar?.setRunning({ name: opts.name ?? '', index: opts.index ?? 0, total: opts.total ?? 0 });

  if (!step.target) {
    // goto, wait and bare handoff steps are driven by the runner/bar.
    if (step.type === 'handoff') {
      bar?.setHandoff({ label: step.label || 'Your turn' });
      return { ok: true, handoff: true };
    }
    return { ok: true };
  }

  if (hasBadSelector(step.target)) return { ok: false, reason: 'bad_selector' };

  const found = await waitForTarget(step.target, step.type === 'wait' ? 0 : waitMs, opts.scope);
  if (!found.el) {
    if (step.optional) return { ok: true, skipped: true };
    return { ok: false, reason: found.reason === 'covered' || found.reason === 'disabled' ? found.reason : 'not_found' };
  }

  const el = found.el;

  switch (step.type) {
    case 'click':
      clickElement(el);
      await sleep(settleMs);
      return { ok: true };

    case 'type':
      typeInto(el, step.value ?? '');
      await sleep(settleMs);
      return { ok: true };

    case 'select': {
      const applied = selectOption(el, step.value ?? '');
      await sleep(settleMs);
      return applied ? { ok: true } : { ok: false, reason: 'blocked' };
    }

    case 'check': {
      if (el.checked !== Boolean(step.checked)) clickElement(el);
      await sleep(settleMs);
      if (el.checked !== Boolean(step.checked)) return { ok: false, reason: 'blocked' };
      return { ok: true };
    }

    case 'key': {
      const { accepted, defaultPrevented } = dispatchKey(el, step.key ?? 'Enter');
      const form = el.form;
      if (
        step.key === 'Enter' &&
        form &&
        accepted &&
        !defaultPrevented &&
        typeof form.requestSubmit === 'function'
      ) {
        try {
          form.requestSubmit();
        } catch {
          /* form validation refused the submit */
        }
      }
      await sleep(settleMs);
      return { ok: true };
    }

    case 'handoff':
      bar?.setHandoff({ label: step.label || 'Your turn' });
      return { ok: true, handoff: true };

    case 'wait':
      await sleep(Math.max(0, step.ms ?? 1000));
      return { ok: true };

    default:
      return { ok: false, reason: 'bad_selector' };
  }
}

/** Whitespace-collapsed visible text of an element. */
function elementText(el) {
  try {
    return String(el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}

/** Case-insensitive comparison of a captured string against a condition. */
function matchesText(actual, op, value) {
  const a = String(actual ?? '').toLowerCase();
  const v = String(value ?? '').toLowerCase();
  switch (op) {
    case 'equals':
      return a === v;
    case 'contains':
      return a.includes(v);
    case 'not_equals':
      return a !== v;
    case 'not_contains':
      return !a.includes(v);
    default:
      return false;
  }
}

/**
 * Evaluate an `if` condition against the live page.
 *
 * @param {object|null} condition `{ kind, target, op?, value?, checked? }`
 * @param {Array<{selector:string,index:number}>} [scope] outermost-first
 * @param {number} [waitMs]
 * @returns {Promise<boolean>}
 */
export async function evaluateCondition(condition, scope = [], waitMs = 10_000) {
  if (!condition || typeof condition !== 'object') return false;

  // `absent` is a single-shot check: true only when nothing usable is there now.
  if (condition.kind === 'absent') {
    const probe = probeAt(condition.target, scope, document);
    return !probe.el;
  }

  const { el } = await waitForTarget(condition.target, waitMs, scope);
  if (!el) return false;

  switch (condition.kind) {
    case 'exists':
      return true;
    case 'text':
      return matchesText(elementText(el), condition.op, condition.value);
    case 'value': {
      const type = el.type;
      const actual =
        type === 'checkbox' || type === 'radio' ? String(el.checked) : String(el.value ?? '');
      return matchesText(actual, condition.op, condition.value);
    }
    case 'checked':
      return el.checked === Boolean(condition.checked);
    default:
      return false;
  }
}

/**
 * Enumerate a loop anchor, polling until at least one match appears.
 *
 * @param {object|null} anchorTarget
 * @param {Array<{selector:string,index:number}>} [scope] outermost-first
 * @param {number} [waitMs]
 * @returns {Promise<{count:number,container:string|null}>}
 */
export async function loopInfo(anchorTarget, scope = [], waitMs = 10_000) {
  const deadline = Date.now() + Math.max(0, waitMs);
  let result = enumerateAnchor(anchorTarget, scope, document);
  while (result.count === 0 && Date.now() < deadline) {
    await sleep(POLL_MS);
    result = enumerateAnchor(anchorTarget, scope, document);
  }
  return result;
}

/** Expose the player on `window` once per page. */
export function installPlayer() {
  if (typeof window === 'undefined') return null;
  if (window[MARK]) return window[MARK];

  const bar = mountBar({
    mode: 'run',
    onStop: () => sendToSW({ type: 'um_flow_stop' }),
    onContinue: () => sendToSW({ type: 'um_flow_continue' }),
    onDone: () => bar.destroy(),
  });

  try {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.type === 'um_flow_done') {
        bar.setFailure({ text: message.ok ? 'Finished' : 'Stopped' });
      }
    });
  } catch {
    /* not running as an extension */
  }

  const player = (step, opts = {}) => playStep(step, { ...opts, bar });
  player.bar = bar;
  window[MARK] = player;
  window.__umFlowEval = (condition, scope, waitMs) => evaluateCondition(condition, scope, waitMs);
  window.__umFlowLoop = (anchorTarget, scope, waitMs) => loopInfo(anchorTarget, scope, waitMs);
  return player;
}

function sendToSW(payload) {
  try {
    chrome.runtime.sendMessage(payload, () => void chrome.runtime.lastError);
  } catch {
    /* context invalidated */
  }
}

if (typeof window !== 'undefined' && typeof chrome !== 'undefined' && chrome?.runtime?.id) {
  installPlayer();
}
