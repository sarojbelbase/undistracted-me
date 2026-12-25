/**
 * Flow sharing: turn a flow into a file two people can send each other, and
 * read such a file back.
 *
 * A shared file carries the steps and the NAMES of the details a flow needs
 * (for example "Password" on example.com). It never carries a value for any
 * detail, hidden or not. The importer fills those in by hand.
 *
 * Pure module: no DOM, no storage, no chrome.
 *
 * @since 5.5.0
 */

import {
  isPlainObject,
  normalizeFlow,
  cleanLabel,
  flattenSteps,
  MAX_INPUTS,
} from './schema.js';
import { mapSteps, eachStep, liftTypedText } from './inputs.js';

/** Format tag written into every shared file. */
export const FLOW_SHARE_FORMAT = 'undistracted-flow';
/** Version of the shared file layout. */
export const FLOW_SHARE_VERSION = 1;
/** Largest shared file the importer reads, in bytes. */
export const MAX_SHARE_BYTES = 300_000;

/** Inputs without any value, safe to write to a file. */
function shareableInputs(inputs) {
  return (Array.isArray(inputs) ? inputs : []).map((i) => ({
    id: i.id,
    label: i.label,
    hint: i.hint ?? '',
    kind: i.kind === 'secret' ? 'secret' : 'text',
    origin: i.origin ?? '',
    ask: i.ask === true,
  }));
}

/** Steps without any secret value. A secret-marked step keeps no text. */
function shareableSteps(steps) {
  return mapSteps(Array.isArray(steps) ? steps : [], (step) => {
    if (step?.type !== 'type') return step;
    if (step.secret === true || step.input) {
      const { value, ...rest } = step;
      void value;
      return rest;
    }
    return step;
  });
}

/** Count of `type` steps that still carry literal text the user typed. */
export function typedTextCount(steps) {
  let n = 0;
  eachStep(steps, (step) => {
    if (step.type === 'type' && !step.input && step.secret !== true && typeof step.value === 'string' && step.value) n += 1;
  });
  return n;
}

/**
 * Build the shareable document for a decrypted flow.
 *
 * @param {{name:string}} meta Flow metadata.
 * @param {{startUrl:string,steps:object[],inputs:object[]}} payload Decrypted flow.
 * @returns {object} Plain JSON, no input values.
 */
export function buildFlowShare(meta, payload) {
  // Plain typed text becomes a named detail with no value, like a password.
  const lifted = liftTypedText(payload.steps, payload.inputs);
  payload = { ...payload, steps: lifted.steps, inputs: lifted.inputs };
  return {
    format: FLOW_SHARE_FORMAT,
    version: FLOW_SHARE_VERSION,
    name: cleanLabel(meta?.name) || 'Shared flow',
    startUrl: payload.startUrl,
    steps: shareableSteps(payload.steps),
    inputs: shareableInputs(payload.inputs),
  };
}

/** File name for a shared flow: `morning-report.flow.json`. */
export function shareFileName(name) {
  const slug = String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${slug || 'flow'}.flow.json`;
}

/**
 * A file somebody else made must say where it writes. Every typed or picked
 * step names its site, and a hidden detail is locked to the one site its steps
 * write to. A file that does not is refused: without this, it could carry a
 * password meant for one site to another.
 *
 * @returns {object[]|null} The details with their locks, or null to refuse.
 */
function lockedInputs(steps, inputs) {
  const sites = new Map();
  let nameless = false;
  eachStep(steps, (step) => {
    if (step.type !== 'type' && step.type !== 'select') return;
    if (!step.origin) nameless = true;
    else if (step.input) sites.set(step.input, (sites.get(step.input) ?? new Set()).add(step.origin));
  });
  if (nameless) return null;
  const out = [];
  for (const input of inputs) {
    const used = [...(sites.get(input.id) ?? [])];
    if (input.kind !== 'secret' || used.length === 0) out.push(input);
    else if (used.length === 1 && (!input.origin || input.origin === used[0])) out.push({ ...input, origin: used[0] });
    else return null;
  }
  return out;
}

/**
 * Read a shared file. Anything that looks like a value is stripped again here,
 * so a hand-edited file can never plant a saved password. Every input comes
 * in as "needs a value" and never as "ask every time".
 *
 * A file that cannot be read comes back with an `error` code. The Flows tab
 * has the words for it.
 *
 * @param {string} text File contents.
 * @returns {{ok:true,name:string,startUrl:string,steps:object[],inputs:object[],stepCount:number}
 *   |{ok:false,error:'too_large'|'not_json'|'wrong_format'|'newer'|'invalid'}}
 */
export function parseFlowShare(text) {
  const fail = (error) => ({ ok: false, error });
  if (typeof text !== 'string') return fail('not_json');
  if (text.length > MAX_SHARE_BYTES) return fail('too_large');
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return fail('not_json');
  }
  if (!isPlainObject(doc) || doc.format !== FLOW_SHARE_FORMAT) return fail('wrong_format');
  if (!Number.isInteger(doc.version) || doc.version < 1) return fail('invalid');
  if (doc.version > FLOW_SHARE_VERSION) return fail('newer');

  const rawInputs = (Array.isArray(doc.inputs) ? doc.inputs : [])
    .slice(0, MAX_INPUTS)
    .filter(isPlainObject)
    .map((i) => ({
      id: i.id,
      label: i.label,
      hint: i.hint,
      kind: i.kind,
      origin: i.origin,
      ask: false,
    }));
  const steps = mapSteps(Array.isArray(doc.steps) ? doc.steps : [], (step) => {
    if (!isPlainObject(step) || step.type !== 'type') return step;
    if (step.secret === true || step.input) {
      const { value, ...rest } = step;
      void value;
      return rest;
    }
    return step;
  });
  const payload = normalizeFlow({ v: 1, startUrl: doc.startUrl, steps, inputs: rawInputs });
  if (!payload) return fail('invalid');
  const inputs = lockedInputs(payload.steps, payload.inputs);
  if (!inputs) return fail('invalid');
  return {
    ok: true,
    name: cleanLabel(doc.name) || 'Shared flow',
    startUrl: payload.startUrl,
    steps: payload.steps,
    inputs: inputs.map(({ value, ...rest }) => {
      void value;
      return rest;
    }),
    stepCount: flattenSteps(payload.steps).length,
  };
}
