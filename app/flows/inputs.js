/**
 * Flow inputs: named details (username, password, DP number) a flow fills in
 * for you. Values live inside the encrypted flow payload, never beside it.
 *
 * Pure module: no DOM, no storage, no chrome. The settings page and the
 * service worker share it so both agree on how a step gets its value.
 *
 * - `liftSecrets` turns recorded passwords into hidden inputs on save.
 * - `redactInputs` strips hidden values before the editor sees them.
 * - `mergeInputValues` keeps a hidden value the editor never touched.
 * - `resolveLeaf` decides, per step, whether to play it, ask the user, or fail.
 *
 * @since 5.4.0
 */

import { isPlainObject, newInputId, cleanLabel, MAX_INPUT_LABEL } from './schema.js';

/** Apply `fn` to every step in a tree, rebuilding block children. */
export function mapSteps(list, fn) {
  return list.map((step) => {
    const next = fn(step);
    if (next.type === 'if') {
      return { ...next, then: mapSteps(next.then ?? [], fn), else: mapSteps(next.else ?? [], fn) };
    }
    if (next.type === 'each') return { ...next, body: mapSteps(next.body ?? [], fn) };
    return next;
  });
}

/** Visit every step in a tree, depth first. */
export function eachStep(list, fn) {
  for (const step of list ?? []) {
    fn(step);
    if (step.type === 'if') {
      eachStep(step.then, fn);
      eachStep(step.else, fn);
    } else if (step.type === 'each') {
      eachStep(step.body, fn);
    }
  }
}

/** Host part of an origin (`https://a.b.com` -> `a.b.com`), or `''`. */
export function hostOf(origin) {
  try {
    return origin ? new URL(origin).host : '';
  } catch {
    return '';
  }
}

/** Quoted name from a recorded label: `Type in "Password"` -> `Password`. */
function nameFromLabel(label, fallback) {
  const match = typeof label === 'string' ? label.match(/"([^"]+)"/) : null;
  const name = cleanLabel(match ? match[1] : '').slice(0, MAX_INPUT_LABEL);
  return name || fallback;
}

/** A label not yet used by `taken` (case-insensitive): `Password`, `Password 2`. */
function uniqueLabel(base, taken) {
  const used = new Set(taken.map((l) => l.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; n < 100; n += 1) {
    const candidate = `${base} ${n}`.slice(0, MAX_INPUT_LABEL);
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return base;
}

/**
 * Move plain typed text (`type` steps with a literal value, not a password)
 * into text inputs, each with the value stripped. Used by sharing, so typed
 * text is left out of a file and the importer is told to fill it in.
 *
 * @param {object[]} steps Step tree.
 * @param {object[]} [inputs] Existing inputs.
 * @returns {{steps:object[],inputs:object[]}}
 */
export function liftTypedText(steps, inputs = []) {
  const out = [...(Array.isArray(inputs) ? inputs : [])];
  const lifted = mapSteps(Array.isArray(steps) ? steps : [], (step) => {
    if (step?.type !== 'type' || step.input || step.secret === true) return step;
    if (typeof step.value !== 'string' || step.value.length === 0) return step;
    const id = newInputId();
    const label = uniqueLabel(
      nameFromLabel(step.label, 'Text'),
      out.map((i) => i.label ?? ''),
    );
    out.push({ id, label, hint: '', kind: 'text', origin: step.origin ?? '', ask: false });
    const { value, ...rest } = step;
    void value;
    return { ...rest, input: id };
  });
  return { steps: lifted, inputs: out };
}

/**
 * Move recorded passwords (`type` steps with `secret: true` and a value) into
 * hidden inputs. The step keeps only a reference. Idempotent.
 *
 * @param {object[]} steps Step tree.
 * @param {object[]} [inputs] Existing inputs.
 * @returns {{steps:object[],inputs:object[]}}
 */
export function liftSecrets(steps, inputs = []) {
  const out = [...(Array.isArray(inputs) ? inputs : [])];
  const lifted = mapSteps(Array.isArray(steps) ? steps : [], (step) => {
    if (step?.type !== 'type' || step.secret !== true || step.input) return step;
    if (typeof step.value !== 'string' || step.value.length === 0) return step;
    const id = newInputId();
    const label = uniqueLabel(
      nameFromLabel(step.label, 'Password'),
      out.map((i) => i.label ?? ''),
    );
    out.push({
      id,
      label,
      hint: '',
      kind: 'secret',
      origin: step.origin ?? '',
      ask: false,
      value: step.value,
    });
    const { value, secret, ...rest } = step;
    void value;
    void secret;
    return { ...rest, input: id };
  });
  return { steps: lifted, inputs: out };
}

/**
 * Strip values the editor must never hold. Hidden (`secret`) inputs lose their
 * value; every input gains `hasValue`.
 */
export function redactInputs(inputs) {
  return (Array.isArray(inputs) ? inputs : []).map((input) => {
    const { value, ...rest } = input;
    const hasValue = typeof value === 'string' && value.length > 0;
    return input.kind === 'secret' ? { ...rest, hasValue } : { ...rest, value: value ?? '', hasValue };
  });
}

/**
 * Carry stored values into an edited input list. An input whose `value` is
 * `undefined` was not touched in the editor, so it keeps the stored value
 * (matched by id). An explicit empty string clears it. `hasValue` is UI-only.
 */
export function mergeInputValues(next, stored) {
  const byId = new Map((Array.isArray(stored) ? stored : []).map((i) => [i.id, i]));
  return (Array.isArray(next) ? next : []).map((raw) => {
    if (!isPlainObject(raw)) return raw;
    const { hasValue, ...input } = raw;
    void hasValue;
    if (input.value === undefined) {
      const previous = byId.get(input.id);
      if (previous && typeof previous.value === 'string') return { ...input, value: previous.value };
    }
    return input;
  });
}

/**
 * True when an input has a value saved. Works on stored inputs (`value`) and
 * on editor inputs, where a hidden value is never present and `hasValue` says
 * one is saved. A `value` that was set in the editor wins over `hasValue`.
 */
export function isInputFilled(input) {
  if (input?.value !== undefined) return typeof input.value === 'string' && input.value.length > 0;
  return input?.hasValue === true;
}

/** True when every input that is not "ask every time" has a saved value. */
export function inputsReady(inputs) {
  return (Array.isArray(inputs) ? inputs : []).every((i) => i.ask === true || isInputFilled(i));
}

/** Input ids used by at least one step. */
export function usedInputIds(steps) {
  const ids = new Set();
  eachStep(steps, (step) => {
    if (step.input) ids.add(step.input);
  });
  return ids;
}

/** True when the flow needs the user present: a handoff step or an "ask" input. */
export function needsYou(payload) {
  let needs = (payload?.inputs ?? []).some((i) => i.ask === true);
  eachStep(payload?.steps, (step) => {
    if (step.type === 'handoff') needs = true;
  });
  return needs;
}

/**
 * Decide how to run one leaf step.
 *
 * - no input: play as is.
 * - input set to "ask", or no saved value: ask the user (a handoff).
 * - input locked to another site than the step, or the step names no site:
 *   fail with `input_site`.
 * - input id not in the flow: fail with `input_missing`.
 * - otherwise: play with the input's value filled in and the reference removed.
 *
 * @returns {{mode:'play',step:object}|{mode:'ask',label:string}|{mode:'fail',reason:string}}
 */
export function resolveLeaf(step, inputs) {
  if (!step?.input) return { mode: 'play', step };
  const input = (Array.isArray(inputs) ? inputs : []).find((i) => i.id === step.input);
  if (!input) return { mode: 'fail', reason: 'input_missing' };
  if (input.ask === true || typeof input.value !== 'string' || input.value.length === 0) {
    return { mode: 'ask', label: `Enter ${input.label}` };
  }
  if (input.origin && input.origin !== step.origin) {
    return { mode: 'fail', reason: 'input_site' };
  }
  const { input: ref, ...rest } = step;
  void ref;
  return { mode: 'play', step: { ...rest, value: input.value } };
}
