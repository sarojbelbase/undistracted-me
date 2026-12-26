/**
 * Flow player: injected on demand into the tab a run drives.
 *
 * `window.__umFlowPlay(step, opts)` performs one recorded step and returns
 * `{ ok, skipped?, reason? }`. The runner awaits it through
 * `chrome.scripting.executeScript`. It tells the runner right before it acts,
 * because a page that leaves then can't answer, and it never acts after Stop.
 *
 * Safety rails:
 *  - every DOM step is refused unless `location.origin` matches `step.origin`
 *  - selector strings only reach `querySelector`/`querySelectorAll` in try/catch
 *  - no `eval`, no `Function`, no `innerHTML` from step data
 *
 * @since 5.4.0
 */

import { probeTarget, probeScopedTarget, enumerateAnchor, isVisible } from '../flows/selectors.js';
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
 * element resolves in a few milliseconds instead of the full interval, and no
 * page can make it look more than once per interval.
 */
function waitForTarget(target, waitMs, scope, signal) {
  return new Promise((resolve) => {
    const deadline = Date.now() + Math.max(0, waitMs);
    let done = false;
    let observer = null;
    let interval = null;
    let timer = null;
    let lastTry = 0;

    const onAbort = () => finish({ el: null, reason: 'stopped' });
    const finish = (result) => {
      if (done) return;
      done = true;
      signal?.removeEventListener('abort', onAbort);
      if (observer) observer.disconnect();
      if (interval) clearInterval(interval);
      if (timer) clearTimeout(timer);
      resolve(result);
    };

    const attempt = () => {
      lastTry = Date.now();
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

    if (signal?.aborted) {
      onAbort();
      return;
    }
    if (attempt()) return;
    signal?.addEventListener('abort', onAbort);

    // Look now if the last look is old enough, or else once when it is.
    const wake = () => {
      if (done || timer) return;
      const wait = lastTry + POLL_MS - Date.now();
      if (wait <= 0) attempt();
      else timer = setTimeout(() => { timer = null; attempt(); }, wait);
    };

    try {
      observer = new MutationObserver(wake);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden', 'disabled', 'aria-disabled'],
      });
    } catch {
      observer = null;
    }

    interval = setInterval(wake, POLL_MS);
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

// ─── Custom comboboxes (Select2, ng-select, Material, ARIA) ──────────────────
//
// A native <select> takes a value. A custom combobox is a button-like opener
// plus a popup list rendered somewhere else on the page, so it has to be
// driven like a person would: open it, find the option by its text, click it,
// then check the opener now shows that text.

const OPENER_SELECTOR = [
  '.select2-selection',
  '[role="combobox"]',
  '[aria-haspopup="listbox"]',
  '.ng-select-container',
  'mat-select',
].join(',');

const OPTION_SELECTOR = [
  '[role="option"]',
  '[role="treeitem"]',
  '.select2-results__option',
  '.ng-option',
  'mat-option',
].join(',');

const SEARCH_SELECTOR = [
  '.select2-search__field',
  'input[role="combobox"]',
  'input[type="search"]',
  'input[aria-autocomplete]',
].join(',');

function norm(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** True for a native select that a widget hides (Select2 keeps one for forms). */
function isHiddenNativeSelect(el) {
  if (el?.tagName?.toLowerCase() !== 'select') return false;
  if (el.classList?.contains('select2-hidden-accessible')) return true;
  try {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 2 && rect.height <= 2) return true;
    const style = getComputedStyle(el);
    return style.display === 'none' || style.visibility === 'hidden';
  } catch {
    return false;
  }
}

/** The visible opener that belongs to a hidden native select. */
function openerFor(el) {
  const scopes = [el.nextElementSibling, el.parentElement, el.parentElement?.parentElement];
  for (const scope of scopes) {
    if (!scope) continue;
    const found = scope.matches?.(OPENER_SELECTOR) ? scope : scope.querySelector?.(OPENER_SELECTOR);
    if (found && isVisible(found)) return found;
  }
  return null;
}

/** Option text for a native select value (falls back to the value itself). */
function optionTextFor(select, value) {
  const options = Array.from(select.options ?? []);
  const byValue = options.find((o) => o.value === value);
  if (byValue) return byValue.textContent ?? value;
  const byText = options.find((o) => norm(o.textContent) === norm(value));
  return byText ? byText.textContent : value;
}

function visibleOptions() {
  return Array.from(document.querySelectorAll(OPTION_SELECTOR)).filter((o) => isVisible(o));
}

/** Exact text match first, then "contains" (so "11200" finds "ACME (11200)"). */
function findOption(wanted) {
  const want = norm(wanted);
  if (!want) return null;
  const options = visibleOptions();
  return (
    options.find((o) => norm(o.textContent) === want) ??
    options.find((o) => norm(o.textContent).includes(want)) ??
    null
  );
}

function findSearchField() {
  const fields = Array.from(document.querySelectorAll(SEARCH_SELECTOR)).filter((f) => isVisible(f));
  return fields[fields.length - 1] ?? null;
}

async function pollFor(fn, waitMs) {
  const deadline = Date.now() + Math.max(0, waitMs);
  for (;;) {
    const value = fn();
    if (value) return value;
    if (Date.now() >= deadline) return null;
    await sleep(POLL_MS);
  }
}

/** Native <select>: pick by value, then by visible text. */
function selectNative(el, value) {
  if (selectOption(el, value)) return true;
  const want = norm(value);
  const match = Array.from(el.options ?? []).find((o) => norm(o.textContent) === want);
  return match ? selectOption(el, match.value) : false;
}

/**
 * Choose an option in a native or custom select.
 *
 * @returns {Promise<{ok:boolean,reason?:string}>}
 */
async function chooseOption(el, step, { waitMs, settleMs, go, signal }) {
  const hiddenNative = isHiddenNativeSelect(el);
  const isNative = el.tagName?.toLowerCase() === 'select';
  if (isNative && !hiddenNative) {
    if (!(await go())) return STOPPED;
    // Answered at once: a page that leaves on a pick takes a later answer with it.
    return selectNative(el, step.value ?? '') ? { ok: true } : { ok: false, reason: 'blocked' };
  }

  const opener = hiddenNative ? openerFor(el) : el;
  const wanted = hiddenNative ? optionTextFor(el, step.value ?? '') : step.value ?? '';
  if (!opener) {
    // No visible widget to drive: fall back to the native control.
    if (!(await go())) return STOPPED;
    return selectNative(el, step.value ?? '') ? { ok: true } : { ok: false, reason: 'blocked' };
  }

  const shows = () => norm(opener.textContent).includes(norm(wanted));
  if (shows()) return { ok: true }; // already chosen
  if (!(await go())) return STOPPED;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal?.aborted) return STOPPED;
    clickElement(opener);
    let option = await pollFor(() => findOption(wanted), Math.min(waitMs, 1500));
    if (!option) {
      // Long lists filter as you type: type the text, then look again.
      const search = findSearchField();
      if (search && !signal?.aborted) {
        typeInto(search, wanted);
        option = await pollFor(() => findOption(wanted), Math.max(500, Math.min(waitMs, 4000)));
      }
    }
    if (signal?.aborted) return STOPPED;
    if (!option) {
      if (attempt === 1) return { ok: false, reason: 'not_found' };
      continue;
    }
    clickElement(option);
    await sleep(settleMs);
    if (await pollFor(shows, 600)) return { ok: true };
  }
  return { ok: false, reason: 'blocked' };
}

function dispatchKey(el, key) {
  const base = { key, bubbles: true, cancelable: true, composed: true };
  const down = new KeyboardEvent('keydown', base);
  const accepted = el.dispatchEvent(down);
  el.dispatchEvent(new KeyboardEvent('keypress', base));
  el.dispatchEvent(new KeyboardEvent('keyup', base));
  return { accepted, defaultPrevented: down.defaultPrevented };
}

const STOPPED = Object.freeze({ ok: false, reason: 'stopped' });

/**
 * Perform one step.
 *
 * @param {object} step
 * @param {{waitMs?:number,name?:string,index?:number,total?:number,bar?:object|null,
 *   signal?:AbortSignal,acting?:()=>Promise<boolean>}} [opts] `signal` aborts
 *   when the run ends early. `acting` is asked right before the page is touched.
 */
export async function playStep(step, opts = {}) {
  if (!step || typeof step !== 'object') return { ok: false, reason: 'bad_selector' };

  const waitMs = Number.isFinite(opts.waitMs) ? opts.waitMs : 10_000;
  const settleMs = Number.isFinite(opts.settleMs) ? opts.settleMs : SETTLE_MS;
  const bar = opts.bar ?? null;
  const { signal, acting } = opts;
  /** True when the step may still act. */
  const go = async () => (!acting || (await acting())) && !signal?.aborted;
  if (signal?.aborted) return STOPPED;

  // Nothing is typed or picked on a page the step does not name.
  const writes = step.type === 'type' || step.type === 'select';
  if ((writes || step.origin) && window.location.origin !== step.origin) {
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

  const found = await waitForTarget(step.target, step.type === 'wait' ? 0 : waitMs, opts.scope, signal);
  if (signal?.aborted) return STOPPED;
  if (!found.el) {
    if (step.optional) return { ok: true, skipped: true };
    return { ok: false, reason: found.reason === 'covered' || found.reason === 'disabled' ? found.reason : 'not_found' };
  }

  const el = found.el;

  switch (step.type) {
    case 'click':
      if (!(await go())) return STOPPED;
      clickElement(el);
      await sleep(settleMs);
      return { ok: true };

    case 'type':
      if (!(await go())) return STOPPED;
      // No pause here, for the same reason: the runner waits after every step.
      typeInto(el, step.value ?? '');
      return { ok: true };

    case 'select':
      return chooseOption(el, step, { waitMs, settleMs, go, signal });

    case 'check': {
      if (el.checked !== Boolean(step.checked)) {
        if (!(await go())) return STOPPED;
        clickElement(el);
      }
      await sleep(settleMs);
      if (el.checked !== Boolean(step.checked)) return { ok: false, reason: 'blocked' };
      return { ok: true };
    }

    case 'key': {
      if (!(await go())) return STOPPED;
      const { accepted, defaultPrevented } = dispatchKey(el, step.key ?? 'Enter');
      const form = el.form;
      if (
        step.key === 'Enter' &&
        el.tagName === 'INPUT' && // Enter in a text area is a new line, not a send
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

  // Set off when the run ends early: nothing on this page acts after that.
  const abort = new AbortController();
  const acting = async () => (await sendToSW({ type: 'um_flow_acting' }))?.ok === true;

  const bar = mountBar({
    mode: 'run',
    onStop: () => sendToSW({ type: 'um_flow_stop' }),
    onContinue: () => sendToSW({ type: 'um_flow_continue' }),
    onDone: () => bar.destroy(),
  });

  try {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.type === 'um_flow_done') {
        if (!message.ok) abort.abort();
        bar.setFailure({ text: message.ok ? 'Finished' : 'Stopped' });
      }
    });
  } catch {
    /* not running as an extension */
  }

  // A step that throws still answers, so no answer only ever means the page left.
  const player = (step, opts = {}) => playStep(step, { ...opts, bar, signal: abort.signal, acting })
    .catch(() => ({ ok: false, reason: 'blocked' }));
  player.bar = bar;
  window[MARK] = player;
  window.__umFlowEval = (condition, scope, waitMs) => evaluateCondition(condition, scope, waitMs);
  window.__umFlowLoop = (anchorTarget, scope, waitMs) => loopInfo(anchorTarget, scope, waitMs);
  return player;
}

/** Send to the worker. Resolves to its answer, or to undefined when there is none. */
function sendToSW(payload) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(payload, (response) => {
        void chrome.runtime.lastError;
        resolve(response);
      });
    } catch {
      resolve(undefined); // context invalidated
    }
  });
}

if (typeof window !== 'undefined' && typeof chrome !== 'undefined' && chrome?.runtime?.id) {
  installPlayer();
}
