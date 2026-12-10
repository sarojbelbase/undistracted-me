/**
 * Flows data model: step and flow types, normalization and hard limits.
 *
 * Pure module: no DOM, no React, no storage, no chrome. It is shared by the
 * recorder, the player, the service worker and the settings page so every
 * layer agrees on what a valid step looks like.
 *
 * Normalization never repairs an invalid entry into content the user did not
 * author. An invalid step is dropped; an invalid field collapses to a neutral
 * default only when that default carries no new meaning (booleans, empty
 * optional values).
 *
 * @since 5.4.0
 */

import { sanitizeUrl } from '../utilities/sanitize.js';

// ─── Limits ───────────────────────────────────────────────────────────────────

/** Steps allowed in one flow. */
export const MAX_STEPS = 200;
/** Flows allowed on one device. */
export const MAX_FLOWS = 50;
/** Encrypted payload cap per flow, in bytes. */
export const MAX_FLOW_BYTES = 100_000;
/** Longest value a `type`/`select` step may store. */
export const MAX_VALUE_CHARS = 2_000;
/** Selector candidate cap per target. */
export const MAX_SELECTORS = 5;
/** Longest selector string kept. */
export const MAX_SELECTOR_CHARS = 500;
/** Longest human label kept. */
export const MAX_LABEL_CHARS = 80;
/** Longest recording session allowed. */
export const MAX_RECORD_MS = 30 * 60 * 1000;
/** Longest run allowed. */
export const MAX_RUN_MS = 5 * 60 * 1000;
/** Wait step bounds. */
export const MIN_WAIT_MS = 500;
export const MAX_WAIT_MS = 30_000;
/** Per-step element wait bounds, used by the editor. */
export const STEP_WAIT_OPTIONS = [5_000, 10_000, 30_000];
export const DEFAULT_STEP_WAIT_MS = 10_000;
/** Run history kept per device. */
export const MAX_RUN_HISTORY = 30;
/** Deepest nested `if`/`each` block depth allowed (0-based root leaves). */
export const MAX_NESTING = 8;
/** Inputs (named details such as a username) allowed per flow. */
export const MAX_INPUTS = 20;
/** Longest input label and hint kept. */
export const MAX_INPUT_LABEL = 40;
export const MAX_INPUT_HINT = 120;

/** Valid step types. */
export const STEP_TYPES = ['goto', 'click', 'type', 'select', 'check', 'key', 'wait', 'handoff', 'if', 'each'];

/** Valid key steps. */
export const STEP_KEYS = ['Enter', 'Escape'];

/** Condition kinds for `if` steps. */
export const CONDITION_KINDS = ['exists', 'absent', 'text', 'value', 'checked'];

/** Comparison operators for `text`/`value` conditions. */
export const CONDITION_OPS = ['equals', 'contains', 'not_equals', 'not_contains'];

/** Selector candidate kinds, in resolution order. */
export const SELECTOR_KINDS = ['tid', 'id', 'name', 'aria', 'ph', 'role', 'text', 'css'];

/** Shell pages that can never be recorded or replayed. */
const UNRECORDABLE_PROTOCOLS = new Set([
  'chrome:',
  'chrome-extension:',
  'edge:',
  'about:',
  'moz-extension:',
  'view-source:',
  'devtools:',
]);

// ─── Small helpers ────────────────────────────────────────────────────────────

const ID_RE = /^s_[a-z0-9]{1,40}$/;
const INPUT_ID_RE = /^in_[a-z0-9]{1,40}$/;

/** True for a plain object (not an array, not null). */
export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Collapse whitespace and trim, capped at `MAX_LABEL_CHARS`. */
export function cleanLabel(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_CHARS);
}

/** True when a page origin can be recorded. */
export function isRecordableUrl(value) {
  const safe = sanitizeUrl(value);
  if (!safe) return false;
  try {
    return !UNRECORDABLE_PROTOCOLS.has(new URL(safe).protocol);
  } catch {
    return false;
  }
}

/** Normalized origin (`https://example.com`) or `''` when unsafe. */
export function normalizeOrigin(value) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.origin;
  } catch {
    return '';
  }
}

/** A fresh step id. */
export function newStepId() {
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `s_${rand}`;
}

/** A fresh input id. */
export function newInputId() {
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `in_${rand}`;
}

/** A fresh flow id. */
export function newFlowId() {
  const rand = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  return `f_${Date.now().toString(36)}_${rand}`;
}

/** Approximate UTF-8 byte size of a JSON-serializable value. */
export function jsonByteSize(value) {
  const json = JSON.stringify(value);
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(json).length;
  return json.length;
}

// ─── Step normalization ───────────────────────────────────────────────────────

function normalizeSelector(raw) {
  if (!isPlainObject(raw)) return null;
  const k = SELECTOR_KINDS.includes(raw.k) ? raw.k : null;
  if (!k) return null;
  if (typeof raw.v !== 'string' || !raw.v || raw.v.length > MAX_SELECTOR_CHARS) return null;
  const out = { k, v: raw.v };
  if (Number.isInteger(raw.i) && raw.i >= 0 && raw.i < 10_000) out.i = raw.i;
  return out;
}

/** Normalize a target descriptor. Returns null when nothing resolves. */
export function normalizeTarget(raw) {
  if (!isPlainObject(raw)) return null;
  const sel = Array.isArray(raw.sel)
    ? raw.sel.map(normalizeSelector).filter(Boolean).slice(0, MAX_SELECTORS)
    : [];
  if (sel.length === 0) return null;
  const out = { sel };
  if (typeof raw.tag === 'string' && raw.tag) out.tag = raw.tag.slice(0, 40).toLowerCase();
  if (typeof raw.role === 'string' && raw.role) out.role = raw.role.slice(0, 40);
  if (typeof raw.name === 'string' && raw.name) out.name = cleanLabel(raw.name);
  if (typeof raw.text === 'string' && raw.text) out.text = cleanLabel(raw.text);
  return out;
}

/**
 * Normalize an `if` condition. Returns null when it cannot be represented.
 *
 * @param {unknown} raw Raw condition.
 * @returns {{kind:string,target:object,op?:string,value?:string,checked?:boolean}|null}
 */
export function normalizeCondition(raw) {
  if (!isPlainObject(raw)) return null;
  const kind = CONDITION_KINDS.includes(raw.kind) ? raw.kind : null;
  if (!kind) return null;
  const target = normalizeTarget(raw.target);
  if (!target) return null;
  if (kind === 'exists' || kind === 'absent') return { kind, target };
  if (kind === 'text' || kind === 'value') {
    if (!CONDITION_OPS.includes(raw.op)) return null;
    if (typeof raw.value !== 'string' || raw.value.length === 0 || raw.value.length > MAX_VALUE_CHARS) return null;
    return { kind, target, op: raw.op, value: raw.value };
  }
  // checked
  if (typeof raw.checked !== 'boolean') return null;
  return { kind, target, checked: raw.checked };
}

/**
 * Flatten a step tree into pre-order leaves and blocks (a block is emitted
 * before its children). Iterative to avoid recursion-depth bugs.
 *
 * @param {unknown} steps Raw or normalized step list.
 * @returns {object[]}
 */
export function flattenSteps(steps) {
  const out = [];
  const stack = [...(Array.isArray(steps) ? steps : [])].reverse();
  while (stack.length) {
    const step = stack.pop();
    if (!step) continue;
    out.push(step);
    if (step.type === 'if') {
      stack.push(...[...step.else].reverse(), ...[...step.then].reverse());
    } else if (step.type === 'each') {
      stack.push(...[...step.body].reverse());
    }
  }
  return out;
}

/**
 * Normalize one flow input: a named detail (username, password, DP number)
 * that steps can use instead of a typed-in value. `kind: 'secret'` inputs are
 * hidden in the editor after saving. `origin` locks the input to one site.
 * An empty value is dropped, so `value` present means "saved".
 *
 * @param {unknown} raw Raw input.
 * @returns {object|null}
 */
export function normalizeInput(raw) {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === 'string' && INPUT_ID_RE.test(raw.id) ? raw.id : newInputId();
  const label = cleanLabel(raw.label).slice(0, MAX_INPUT_LABEL);
  if (!label) return null;
  const hint =
    typeof raw.hint === 'string' ? raw.hint.replace(/\s+/g, ' ').trim().slice(0, MAX_INPUT_HINT) : '';
  const out = {
    id,
    label,
    hint,
    kind: raw.kind === 'secret' ? 'secret' : 'text',
    origin: normalizeOrigin(raw.origin),
    ask: raw.ask === true,
  };
  if (typeof raw.value === 'string' && raw.value.length > 0 && raw.value.length <= MAX_VALUE_CHARS) {
    out.value = raw.value;
  }
  return out;
}

/** Normalize an input list: unique ids, capped at `MAX_INPUTS`. */
export function normalizeInputs(list) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    if (out.length >= MAX_INPUTS) break;
    const input = normalizeInput(raw);
    if (!input || seen.has(input.id)) continue;
    seen.add(input.id);
    out.push(input);
  }
  return out;
}

/** Normalize a list of raw steps, stopping when the shared budget is spent. */
function normalizeStepList(list, opts, budget) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    if (budget.n <= 0) break;
    const step = normalizeStep(raw, opts, budget);
    if (step) out.push(step);
  }
  return out;
}

/** Normalize an `if` or `each` block, returning null when it has no usable body. */
function normalizeBlock(input, type, opts, budget) {
  const id = typeof input.id === 'string' && ID_RE.test(input.id) ? input.id : newStepId();
  const origin = normalizeOrigin(input.origin);
  const label = cleanLabel(input.label);
  const childOpts = {
    depth: opts.depth + 1,
    underEach: opts.underEach || type === 'each',
    inBlock: true,
    inputIds: opts.inputIds,
  };
  if (type === 'if') {
    const condition = normalizeCondition(input.condition);
    const then = normalizeStepList(input.then, childOpts, budget);
    const elseSteps = normalizeStepList(input.else, childOpts, budget);
    if (!condition || (then.length === 0 && elseSteps.length === 0)) return null;
    budget.n -= 1;
    return { id, type, origin, label, condition, then, else: elseSteps };
  }
  const target = normalizeTarget(input.target);
  const body = normalizeStepList(input.body, childOpts, budget);
  if (!target || body.length === 0) return null;
  budget.n -= 1;
  return { id, type, origin, label, target, body };
}

/**
 * Coerce an arbitrary value into a valid step, or `null` when it cannot be
 * represented faithfully. Invalid steps are dropped, never repaired.
 *
 * @param {unknown} input Raw step.
 * @param {{depth?:number,underEach?:boolean,inBlock?:boolean}} [opts] Tree context.
 * @param {{n:number}} [budget] Mutable flattened-step budget (default unlimited).
 * @returns {object|null}
 */
export function normalizeStep(input, opts = {}, budget = { n: Infinity }) {
  if (!isPlainObject(input)) return null;
  if (!STEP_TYPES.includes(input.type)) return null;

  const type = input.type;
  const depth = Number.isInteger(opts.depth) ? opts.depth : 0;
  const underEach = opts.underEach === true;
  const inBlock = opts.inBlock === true;

  // A loop body must never navigate: dropping the step keeps the scope valid.
  if (underEach && (type === 'goto' || input.nav === true)) return null;
  // Handoffs inside a block have no step editor to attach to: drop them.
  if (inBlock && type === 'handoff') return null;

  if (type === 'if' || type === 'each') {
    if (depth >= MAX_NESTING) return null;
    return normalizeBlock(input, type, { depth, underEach, inBlock, inputIds: opts.inputIds }, budget);
  }

  const id = typeof input.id === 'string' && ID_RE.test(input.id) ? input.id : newStepId();
  const origin = normalizeOrigin(input.origin);
  const label = cleanLabel(input.label);

  const step = { id, type, origin, label };
  if (input.optional === true) step.optional = true;
  if (input.nav === true) step.nav = true;

  if (type === 'goto') {
    const url = sanitizeUrl(input.url);
    if (!url) return null;
    step.url = url;
    budget.n -= 1;
    return step;
  }

  if (type === 'wait') {
    const ms = Number(input.ms);
    if (!Number.isFinite(ms)) return null;
    step.ms = Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, Math.round(ms)));
    budget.n -= 1;
    return step;
  }

  if (type === 'key') {
    if (!STEP_KEYS.includes(input.key)) return null;
    const target = normalizeTarget(input.target);
    if (target) step.target = target;
    step.key = input.key;
    budget.n -= 1;
    return step;
  }

  const target = normalizeTarget(input.target);

  if (type === 'handoff') {
    // A handoff never carries a value: the user types it at run time.
    if (target) step.target = target;
    budget.n -= 1;
    return step;
  }

  if (!target) return null;
  step.target = target;

  if (type === 'check') {
    if (typeof input.checked !== 'boolean') return null;
    step.checked = input.checked;
    budget.n -= 1;
    return step;
  }

  if (type === 'type' || type === 'select') {
    // A step bound to an input keeps no value of its own: the value lives in
    // the encrypted input. An unknown input id drops the step.
    const boundId = typeof input.input === 'string' && INPUT_ID_RE.test(input.input) ? input.input : '';
    if (boundId) {
      if (opts.inputIds instanceof Set && !opts.inputIds.has(boundId)) return null;
      step.input = boundId;
      budget.n -= 1;
      return step;
    }
    if (typeof input.value !== 'string') return null;
    if (input.value.length > MAX_VALUE_CHARS) return null;
    if (type === 'type' && input.value.length === 0) return null;
    step.value = input.value;
    // Marks a recorded password so saving can lift it into a hidden input.
    if (type === 'type' && input.secret === true) step.secret = true;
    budget.n -= 1;
    return step;
  }

  // click
  budget.n -= 1;
  return step;
}

// ─── Flow normalization ───────────────────────────────────────────────────────

/**
 * Normalize the decrypted flow payload.
 *
 * @param {unknown} input Raw payload: `{ v, startUrl, steps }`.
 * @returns {{v:1,startUrl:string,steps:object[]}|null}
 */
export function normalizeFlow(input) {
  if (!isPlainObject(input)) return null;
  const startUrl = sanitizeUrl(input.startUrl);
  if (!startUrl) return null;
  const rawSteps = Array.isArray(input.steps) ? input.steps : [];
  const inputs = normalizeInputs(input.inputs);
  const inputIds = new Set(inputs.map((i) => i.id));
  const steps = normalizeStepList(
    rawSteps,
    { depth: 0, underEach: false, inBlock: false, inputIds },
    { n: MAX_STEPS },
  );
  if (steps.length === 0) return null;
  return { v: 1, startUrl, steps, inputs };
}

/**
 * Normalize the plaintext flow metadata stored beside the ciphertext.
 *
 * @param {unknown} input Raw metadata.
 * @param {string} [id] Fallback id when the record omits one.
 * @returns {object|null}
 */
export function normalizeMeta(input, id = '') {
  if (!isPlainObject(input)) return null;
  const flowId = typeof input.id === 'string' && input.id ? input.id : id;
  if (!flowId) return null;
  const name = typeof input.name === 'string' && input.name.trim()
    ? cleanLabel(input.name) || 'Untitled flow'
    : 'Untitled flow';
  const flags = isPlainObject(input.flags) ? input.flags : {};
  return {
    id: flowId,
    name,
    createdAt: Number.isFinite(input.createdAt) ? input.createdAt : Date.now(),
    updatedAt: Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now(),
    stepCount: Number.isInteger(input.stepCount) ? Math.min(MAX_STEPS, Math.max(0, input.stepCount)) : 0,
    inputCount: Number.isInteger(input.inputCount) ? Math.min(MAX_INPUTS, Math.max(0, input.inputCount)) : 0,
    // Plaintext booleans only: no input names or values ever sit beside the ciphertext.
    inputsReady: input.inputsReady !== false,
    needsYou: input.needsYou === true,
    flags: {
      visible: flags.visible !== false,
      allowUnattended: flags.allowUnattended === true,
      waitMs: STEP_WAIT_OPTIONS.includes(flags.waitMs) ? flags.waitMs : DEFAULT_STEP_WAIT_MS,
      testedAt: Number.isFinite(flags.testedAt) ? flags.testedAt : null,
    },
    enc: isPlainObject(input.enc) ? input.enc : null,
  };
}

/**
 * Normalize one run result. Never stores step values or page URLs.
 *
 * @param {unknown} input Raw run result.
 * @returns {object|null}
 */
export function normalizeRunResult(input) {
  if (!isPlainObject(input)) return null;
  if (typeof input.id !== 'string' || !input.id) return null;
  if (typeof input.flowId !== 'string' || !input.flowId) return null;
  const ok = input.ok === true;
  const out = {
    id: input.id,
    flowId: input.flowId,
    at: Number.isFinite(input.at) ? input.at : Date.now(),
    ms: Number.isFinite(input.ms) ? Math.max(0, Math.round(input.ms)) : 0,
    ok,
    source: typeof input.source === 'string' ? input.source.slice(0, 40) : 'manual',
  };
  if (Number.isInteger(input.failedAt) && input.failedAt >= 0) out.failedAt = input.failedAt;
  if (!ok && typeof input.reason === 'string') out.reason = input.reason.slice(0, 80);
  return out;
}

/** True when an unattended source is allowed to run this flow. */
export function canRunUnattended(flags) {
  return Boolean(flags?.allowUnattended && flags?.testedAt);
}

/**
 * Why a flow cannot run on its own yet, most useful fix first.
 * Codes: `untested`, `missing_details`, `needs_you`.
 *
 * @param {{flags?:object,inputsReady?:boolean,needsYou?:boolean}} meta Flow metadata.
 * @returns {string[]}
 */
export function unattendedBlockers(meta) {
  const out = [];
  if (meta?.inputsReady === false) out.push('missing_details');
  if (meta?.needsYou === true) out.push('needs_you');
  if (!meta?.flags?.testedAt) out.push('untested');
  return out;
}
