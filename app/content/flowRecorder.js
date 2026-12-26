/**
 * Flow recorder: injected on demand into one tab.
 *
 * Captures trusted user events and turns them into flow steps, then forwards
 * each step to the service worker (the source of truth for the draft). The
 * page script is disposable: every navigation kills it and the SW re-injects
 * and re-sends the draft count.
 *
 * Card fields and one-time codes are never read; they become a `handoff` step
 * and the bar shows a short notice. A password you type is captured and marked
 * `secret`; saving the flow moves it into a hidden, encrypted input so the
 * step itself keeps no value. Set `RECORD_PASSWORDS` to false to skip passwords.
 *
 * @since 5.4.0
 */

import { buildTarget, isVisible, stepLabel } from '../flows/selectors.js';
import { secretKind, handoffLabel } from '../flows/secrets.js';
import { mountBar, BAR_HOST_ID } from './flowBar.js';

// TEMP: record password fields as plain `type` steps instead of a handoff.
// Card numbers and one-time codes remain skipped. Set back to `false` (or
// delete this constant) to restore the "passwords are never captured" rule.
const RECORD_PASSWORDS = true;

const MARK = '__umRec';

const INTERACTIVE_SELECTOR = [
  'a',
  'button',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="option"]',
  '[role="treeitem"]',
  '[role="combobox"]',
  '[role="listbox"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="submit"]',
  'input[type="button"]',
  'label',
].join(',');

// Custom comboboxes (Select2, ng-select, Material, ARIA): an opener plus an
// option list rendered elsewhere on the page. Recorded as ONE `select` step.
const COMBO_OPENER = '.select2-selection, [role="combobox"], [aria-haspopup="listbox"], .ng-select-container, mat-select';
const COMBO_OPTION = '[role="option"], [role="treeitem"], .select2-results__option, .ng-option, mat-option';
const COMBO_WINDOW_MS = 600;

function cleanText(value, max = 120) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** True for a native select that a widget hides (Select2 keeps one for forms). */
function isHiddenSelect(el) {
  try {
    if (el.classList?.contains('select2-hidden-accessible')) return true;
    const rect = el.getBoundingClientRect();
    return rect.width <= 2 && rect.height <= 2;
  } catch {
    return false;
  }
}

const TEXT_INPUT_TYPES = new Set([
  'text', 'email', 'search', 'tel', 'url', 'number', 'date', 'datetime-local',
  'month', 'week', 'time', 'range', 'color', 'password', '',
]);

function isEditable(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea') return true;
  if (tag === 'input' && TEXT_INPUT_TYPES.has((el.getAttribute('type') || '').toLowerCase())) return true;
  return el.isContentEditable === true;
}

function isCheckable(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' && ['checkbox', 'radio'].includes((el.getAttribute('type') || '').toLowerCase());
}

function nearestInteractive(start) {
  let node = start;
  let depth = 0;
  while (node && node.nodeType === 1 && depth < 8) {
    try {
      if (node.matches(INTERACTIVE_SELECTOR)) return node;
    } catch {
      /* ignore exotic matches */
    }
    node = node.parentElement;
    depth += 1;
  }
  return null;
}

function pathOf(event) {
  try {
    return event.composedPath?.() ?? [];
  } catch {
    return [];
  }
}

/**
 * Create a recorder bound to injectable dependencies (tests use this).
 *
 * @param {object} deps
 * @param {Function} deps.send `chrome.runtime.sendMessage`
 * @param {Function} [deps.mount] bar factory
 * @param {Document} [deps.doc]
 * @param {Window} [deps.win]
 * @param {Function} [deps.now]
 * @param {Function} [deps.isTrusted] Test seam for synthetic events; defaults to browser trust.
 */
export function createRecorder(deps = {}) {
  const doc = deps.doc ?? document;
  const win = deps.win ?? window;
  const send = deps.send ?? (() => {});
  const mount = deps.mount ?? mountBar;
  const now = deps.now ?? (() => Date.now());
  const isTrusted = deps.isTrusted ?? ((event) => event.isTrusted !== false);

  let active = false;
  let paused = false;
  let startedAt = now();
  let stepCount = 0;
  let steps = [];
  let lastLabel = '';
  let pending = null;
  let lastLabelClick = null;
  let deferredCombo = null; // an opener click held back in case an option pick follows
  let comboPickedAt = 0;
  let enterForm = null; // the form Enter was just pressed in, until the key is let go
  const secretSeen = new WeakSet();

  const bar = mount({
    mode: 'record',
    onPause: () => {
      setPaused(true);
    },
    onResume: () => {
      setPaused(false);
    },
    onStop: () => {
      flush();
      bar.setSaving();
      send({ type: 'um_rec_stop', save: true });
    },
    onDiscard: () => {
      send({ type: 'um_rec_stop', save: false });
      stopLocal();
    },
    onReview: () => {
      send({ type: 'um_rec_review' });
    },
    onDone: () => {
      stopLocal();
    },
  });

  let tick = null;
  if (typeof win.setInterval === 'function') {
    tick = win.setInterval(() => {
      if (active && !paused) render();
    }, 1000);
  }

  function render() {
    bar.setRecording({
      paused,
      elapsedMs: now() - startedAt,
      stepCount,
      lastLabel,
    });
  }

  function setPaused(next) {
    paused = next;
    send({ type: 'um_rec_pause', paused });
    bar.setSteps(steps);
    render();
  }

  function emit(step, { replacesKey = false } = {}) {
    if (!step) return;
    const replaced = replacesKey && steps.at(-1)?.type === 'key';
    steps = [...(replaced ? steps.slice(0, -1) : steps), step];
    stepCount = steps.length;
    lastLabel = step.label;
    send({ type: 'um_flow_rec_step', step, ...(replacesKey ? { replacesKey: true } : {}) });
    bar.setSteps(steps);
    bar.announce(`Recorded: ${step.label}`);
    render();
  }

  /** Emit a held-back opener click as a plain click step. */
  function flushCombo() {
    if (!deferredCombo) return;
    const held = deferredCombo;
    deferredCombo = null;
    emit({
      type: 'click',
      origin: held.origin,
      label: stepLabel('click', held.target),
      target: held.target,
    });
  }

  /** Emit one `select` step for a custom combobox pick and swallow the click that follows. */
  function emitComboPick(held, text) {
    deferredCombo = null;
    comboPickedAt = now();
    emit({
      type: 'select',
      origin: held.origin,
      label: stepLabel('select', held.target, { value: text }),
      target: held.target,
      value: text,
    });
  }

  function flush() {
    flushCombo();
    if (!pending) return;
    const { el, value, secret } = pending;
    pending = null;
    if (!value) return;
    const target = buildTarget(el, doc);
    if (!target) return;
    emit({
      type: 'type',
      origin: originOf(el),
      label: stepLabel('type', target),
      target,
      value,
      // A recorded password is lifted into a hidden input when the flow is saved.
      ...(secret ? { secret: true } : {}),
    });
  }

  function originOf(el) {
    try {
      return new URL(el.ownerDocument?.location?.href ?? win.location.href).origin;
    } catch {
      return '';
    }
  }

  function handleClick(event) {
    if (!active || paused || !isTrusted(event)) return;
    const path = pathOf(event);
    if (bar.ownsPath(path) || path.includes(bar.host)) return;

    const raw = path[0] ?? event.target;
    // A click on the bar is ignored entirely.
    if (raw && (raw.id === BAR_HOST_ID || raw.closest?.(`#${BAR_HOST_ID}`))) return;

    const start = raw?.nodeType === 1 ? raw : raw?.parentElement;
    if (!start) return;

    // Labels fire a second synthetic click on their control. Record only one.
    if (start.tagName?.toLowerCase() === 'label') {
      if (isCheckable(start.control)) return; // the `change` step covers it
      lastLabelClick = { label: start, at: now() };
    } else if (lastLabelClick && now() - lastLabelClick.at < 50) {
      try {
        if (lastLabelClick.label.control === start) {
          lastLabelClick = null;
          return;
        }
      } catch {
        /* ignore */
      }
      lastLabelClick = null;
    }

    if (isCheckable(start)) return; // handled by `change`
    if (start.tagName?.toLowerCase() === 'select') return; // focus implied by next step
    if (isEditable(start)) return;

    // Custom combobox: hold the opener click. If an option pick follows, both
    // become one `select` step; anything else releases it as a plain click.
    const optionEl = start.closest?.(COMBO_OPTION) ?? null;
    if (optionEl) {
      if (now() - comboPickedAt < COMBO_WINDOW_MS) return; // `change` already recorded this pick
      if (deferredCombo) {
        const text = cleanText(optionEl.textContent);
        if (text) {
          emitComboPick(deferredCombo, text);
          return;
        }
      }
    } else {
      const openerEl = start.closest?.(COMBO_OPENER) ?? null;
      if (openerEl) {
        flush();
        const target = buildTarget(openerEl, doc);
        if (!target) return;
        deferredCombo = { target, origin: originOf(openerEl), at: now() };
        return;
      }
    }

    const el = nearestInteractive(start);
    if (!el) return;

    flush();
    const target = buildTarget(el, doc);
    if (!target) return;
    // Enter in a form makes the browser click its submit button. Playing the
    // key and the click would send the form twice, so the click stands for both.
    const forEnter = enterForm !== null && event.detail === 0 && el.form === enterForm;
    enterForm = null;
    // A submit button nobody can see can't be clicked on replay: keep the key.
    if (forEnter && !isVisible(el)) return;
    emit({
      type: 'click',
      origin: originOf(el),
      label: stepLabel('click', target),
      target,
    }, { replacesKey: forEnter });
  }

  function handleInput(event) {
    if (!active || paused || !isTrusted(event)) return;
    if (event.isComposing) return;
    const path = pathOf(event);
    if (bar.ownsPath(path)) return;

    const el = path[0] ?? event.target;
    if (!el || el.nodeType !== 1) return;
    const tag = el.tagName?.toLowerCase();
    if (!['input', 'textarea'].includes(tag) && el.isContentEditable !== true) return;
    if (tag === 'input') {
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (['file', 'hidden', 'submit', 'button', 'checkbox', 'radio'].includes(type)) return;
    }

    // Check secrets before the text-field allowlist so password/card/code
    // fields still become a handoff (password is recorded when the temp
    // RECORD_PASSWORDS flag is on).
    const kind = secretKind(el);
    if (kind && !(RECORD_PASSWORDS && kind === 'password')) {
      if (!secretSeen.has(el)) {
        secretSeen.add(el);
        flush();
        const target = buildTarget(el, doc);
        if (target) {
          emit({
            type: 'handoff',
            origin: originOf(el),
            label: handoffLabel(kind),
            target,
          });
        }
        const skipped = { password: 'Password', card: 'Card', code: 'Code' }[kind] ?? 'Private';
        bar.toast(`${skipped} field skipped. You will type it when the flow runs.`);
      }
      return; // never read el.value
    }

    flushCombo(); // an opener click must come before text typed into its search box
    if (pending && pending.el !== el) flush();
    pending = {
      el,
      value: el.isContentEditable ? (el.textContent ?? '') : el.value,
      secret: kind === 'password',
    };
  }

  function handleChange(event) {
    if (!active || paused || !isTrusted(event)) return;
    const path = pathOf(event);
    if (bar.ownsPath(path)) return;

    const el = path[0] ?? event.target;
    if (!el) return;
    const tag = el.tagName?.toLowerCase();

    if (tag === 'input' && (el.getAttribute('type') || '').toLowerCase() === 'file') {
      flush();
      const target = buildTarget(el, doc);
      if (target) {
        emit({
          type: 'handoff',
          origin: originOf(el),
          label: 'Choose the file',
          target,
        });
      }
      return; // never read the file value
    }

    if (isCheckable(el)) {
      flush();
      const target = buildTarget(el, doc);
      if (!target) return;
      emit({
        type: 'check',
        origin: originOf(el),
        label: stepLabel('check', target, { checked: el.checked }),
        target,
        checked: el.checked,
      });
      return;
    }

    if (tag === 'select') {
      if (now() - comboPickedAt < COMBO_WINDOW_MS) return; // already recorded as a combobox pick
      if (deferredCombo && isHiddenSelect(el)) {
        // Select2 changes its hidden native select before the option's click.
        const text = cleanText(el.selectedOptions?.[0]?.textContent);
        if (text) {
          emitComboPick(deferredCombo, text);
          return;
        }
      }
      flush();
      const target = buildTarget(el, doc);
      if (!target) return;
      emit({
        type: 'select',
        origin: originOf(el),
        label: stepLabel('select', target, { value: el.value }),
        target,
        value: el.value,
      });
      return;
    }

    // Text inputs and textareas flush their coalesced `type` step.
    if (pending && pending.el === el) flush();
  }

  function handleFocusOut(event) {
    if (!active) return;
    const path = pathOf(event);
    if (bar.ownsPath(path)) return;
    if (pending && pending.el === (path[0] ?? event.target)) flush();
  }

  function handleKeyUp(event) {
    if (event.key === 'Enter') enterForm = null;
  }

  function handleKeyDown(event) {
    enterForm = null;
    if (!active || paused || !isTrusted(event)) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    const path = pathOf(event);
    if (bar.ownsPath(path)) return;
    const el = path[0] ?? event.target;
    if (!isEditable(el) && !(el?.closest?.('input, textarea, [contenteditable="true"]'))) return;

    flush();
    const targetEl = el?.closest?.('input, textarea, [contenteditable="true"]') ?? el;
    const target = buildTarget(targetEl, doc);
    if (!target) return;
    emit({
      type: 'key',
      origin: originOf(targetEl),
      label: stepLabel('key', target, { key: event.key }),
      target,
      key: event.key,
    });
    if (event.key === 'Enter') enterForm = targetEl.form ?? null;
  }

  function handlePageHide() {
    flush();
  }

  function handleMessage(message) {
    if (!message || typeof message !== 'object') return;
    switch (message.type) {
      case 'um_rec_config': {
        active = message.active !== false;
        paused = message.paused === true;
        startedAt = Number.isFinite(message.startedAt) ? message.startedAt : startedAt;
        stepCount = Number.isInteger(message.stepCount) ? message.stepCount : 0;
        lastLabel = typeof message.lastLabel === 'string' ? message.lastLabel : '';
        steps = Array.isArray(message.steps) ? message.steps : [];
        bar.setSteps(steps);
        render();
        break;
      }
      case 'um_rec_toast':
        if (typeof message.message === 'string') bar.toast(message.message);
        break;
      case 'um_rec_saved':
        bar.setSaved({ name: message.name, stepCount: message.stepCount });
        teardown();
        break;
      case 'um_rec_stopped':
        bar.destroy();
        teardown();
        break;
      default:
        break;
    }
  }

  function teardown() {
    active = false;
    if (tick) win.clearInterval(tick);
    tick = null;
    win.removeEventListener('click', handleClick, true);
    win.removeEventListener('input', handleInput, true);
    win.removeEventListener('change', handleChange, true);
    win.removeEventListener('focusout', handleFocusOut, true);
    win.removeEventListener('keydown', handleKeyDown, true);
    win.removeEventListener('keyup', handleKeyUp, true);
    win.removeEventListener('pagehide', handlePageHide, true);
    try {
      chrome.runtime.onMessage.removeListener(handleMessage);
    } catch {
      /* not running as an extension */
    }
    try {
      delete win[MARK];
    } catch {
      win[MARK] = null;
    }
  }

  function stopLocal() {
    bar.destroy();
    teardown();
  }

  active = true;
  win.addEventListener('click', handleClick, true);
  win.addEventListener('input', handleInput, true);
  win.addEventListener('change', handleChange, true);
  win.addEventListener('focusout', handleFocusOut, true);
  win.addEventListener('keydown', handleKeyDown, true);
  win.addEventListener('keyup', handleKeyUp, true);
  win.addEventListener('pagehide', handlePageHide, true);

  try {
    if (chrome?.runtime?.onMessage) chrome.runtime.onMessage.addListener(handleMessage);
  } catch {
    /* not running as an extension */
  }

  render();

  const controller = {
    destroy: teardown,
    flush,
    get stepCount() {
      return stepCount;
    },
    get steps() {
      return steps;
    },
    handleMessage,
  };
  win[MARK] = controller;
  return controller;
}

/**
 * Install the recorder once per page. Exported so the SW-injected bundle can
 * call it; a plain import also installs it when running inside the extension.
 */
export function installRecorder() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (window[MARK]) return window[MARK];
  if (window.top !== window) return null;

  const send = (payload) => {
    try {
      chrome.runtime.sendMessage(payload, () => void chrome.runtime.lastError);
    } catch {
      /* context invalidated */
    }
  };

  const recorder = createRecorder({ send });
  send({ type: 'um_flow_rec_hello' });
  return recorder;
}

if (typeof window !== 'undefined' && typeof chrome !== 'undefined' && chrome?.runtime?.id) {
  installRecorder();
}
