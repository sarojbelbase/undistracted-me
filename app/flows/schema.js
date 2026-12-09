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

/** Valid step types. */
export const STEP_TYPES = ['goto', 'click', 'type', 'select', 'check', 'key', 'wait', 'handoff'];

/** Valid key steps. */
export const STEP_KEYS = ['Enter', 'Escape'];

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
 * Coerce an arbitrary value into a valid step, or `null` when it cannot be
 * represented faithfully. Invalid steps are dropped, never repaired.
 *
 * @param {unknown} input Raw step.
 * @returns {object|null}
 */
export function normalizeStep(input) {
  if (!isPlainObject(input)) return null;
  if (!STEP_TYPES.includes(input.type)) return null;

  const type = input.type;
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
    return step;
  }

  if (type === 'wait') {
    const ms = Number(input.ms);
    if (!Number.isFinite(ms)) return null;
    step.ms = Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, Math.round(ms)));
    return step;
  }

  if (type === 'key') {
    if (!STEP_KEYS.includes(input.key)) return null;
    const target = normalizeTarget(input.target);
    if (target) step.target = target;
    step.key = input.key;
    return step;
  }

  const target = normalizeTarget(input.target);

  if (type === 'handoff') {
    // A handoff never carries a value: the user types it at run time.
    if (target) step.target = target;
    return step;
  }

  if (!target) return null;
  step.target = target;

  if (type === 'check') {
    if (typeof input.checked !== 'boolean') return null;
    step.checked = input.checked;
    return step;
  }

  if (type === 'type' || type === 'select') {
    if (typeof input.value !== 'string') return null;
    if (input.value.length > MAX_VALUE_CHARS) return null;
    if (type === 'type' && input.value.length === 0) return null;
    step.value = input.value;
    return step;
  }

  // click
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
  const steps = rawSteps.map(normalizeStep).filter(Boolean).slice(0, MAX_STEPS);
  if (steps.length === 0) return null;
  return { v: 1, startUrl, steps };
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
