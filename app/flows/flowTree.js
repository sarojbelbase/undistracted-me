/**
 * Flow editor helpers: pure functions over the step tree and the inputs list.
 *
 * Steps form a tree of leaf steps plus `if` (then/else) and `each` (body)
 * blocks. Everything here returns new arrays and keeps object identity for
 * parts that did not change, so React state updates stay cheap. No DOM, no
 * storage: the editor and its tests share this module.
 *
 * @since 5.4.0
 */

import { MAX_INPUTS, newStepId, newInputId, normalizeOrigin } from './schema.js';
import { eachStep, hostOf, isInputFilled, usedInputIds } from './inputs.js';

/** Recursively map a step tree, keeping identity for unchanged branches. */
export function mapTree(list, fn) {
  let changed = false;
  const out = list.map((step) => {
    const next = fn(step);
    let result = next;
    if (step.type === 'if' && next.type === 'if') {
      const then = mapTree(step.then, fn);
      const elseSteps = mapTree(step.else, fn);
      result = then === step.then && elseSteps === step.else ? next : { ...next, then, else: elseSteps };
    } else if (step.type === 'each' && next.type === 'each') {
      const body = mapTree(step.body, fn);
      result = body === step.body ? next : { ...next, body };
    }
    if (result !== step) changed = true;
    return result;
  });
  return changed ? out : list;
}

export function updateStepById(list, id, patch) {
  return mapTree(list, (s) => (s.id === id ? { ...s, ...patch } : s));
}

export function removeStepById(list, id) {
  const out = [];
  for (const step of list) {
    if (step.id === id) continue;
    if (step.type === 'if') {
      out.push({ ...step, then: removeStepById(step.then, id), else: removeStepById(step.else, id) });
    } else if (step.type === 'each') {
      out.push({ ...step, body: removeStepById(step.body, id) });
    } else {
      out.push(step);
    }
  }
  return out;
}

/** Replace a block with its children (then + else, or body). */
export function unwrapStepById(list, id) {
  const out = [];
  for (const step of list) {
    if (step.id === id) {
      if (step.type === 'if') out.push(...step.then, ...step.else);
      else if (step.type === 'each') out.push(...step.body);
      else out.push(step);
    } else if (step.type === 'if') {
      out.push({ ...step, then: unwrapStepById(step.then, id), else: unwrapStepById(step.else, id) });
    } else if (step.type === 'each') {
      out.push({ ...step, body: unwrapStepById(step.body, id) });
    } else {
      out.push(step);
    }
  }
  return out;
}

/** Where a step sits, as `insertStep` takes it, with the step itself. */
export function placeOfStep(list, id, lane = { parentId: null }) {
  for (const [index, step] of list.entries()) {
    if (step.id === id) return { lane, index, step };
    for (const key of ['then', 'else', 'body']) {
      const found = Array.isArray(step[key]) && placeOfStep(step[key], id, { parentId: step.id, lane: key });
      if (found) return found;
    }
  }
  return null;
}

/**
 * Insert a step into a lane. A lane is the root list (`{ parentId: null }`) or
 * one list of a block (`{ parentId, lane: 'then' | 'else' | 'body' }`).
 */
export function insertStep(list, lane, index, step) {
  const place = (items) => {
    const next = [...items];
    next.splice(Math.max(0, Math.min(index, next.length)), 0, step);
    return next;
  };
  if (!lane?.parentId) return place(list);
  return mapTree(list, (s) => {
    if (s.id !== lane.parentId || !Array.isArray(s[lane.lane])) return s;
    return { ...s, [lane.lane]: place(s[lane.lane]) };
  });
}

/** A new wait step. */
export function newWaitStep(ms = 2_000) {
  return { id: newStepId(), type: 'wait', origin: '', label: `Wait ${Math.round(ms / 1000)} seconds`, ms };
}

/** A new "you do this part" step. Only valid at the top level of a flow. */
export function newPauseStep() {
  return { id: newStepId(), type: 'handoff', origin: '', label: 'Do this step yourself' };
}

/**
 * Wrap the steps at the given root indices (must be contiguous, first one with
 * an element target) in an `if` or `each` block. Returns `{ steps, blockId }`,
 * or null when the selection cannot be wrapped.
 */
export function wrapSteps(list, indices, type) {
  const sorted = [...indices].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const contiguous = sorted.every((v, i) => i === 0 || v === sorted[i - 1] + 1);
  const first = list[sorted[0]];
  if (!contiguous || !first?.target) return null;
  const children = sorted.map((i) => list[i]);
  const id = newStepId();
  const base = { id, origin: first.origin ?? '', label: '' };
  const block =
    type === 'if'
      ? { ...base, type: 'if', condition: { kind: 'exists', target: first.target }, then: children, else: [] }
      : { ...base, type: 'each', target: first.target, body: children };
  const keep = list.filter((_, i) => !sorted.includes(i));
  keep.splice(sorted[0], 0, block);
  return { steps: keep, blockId: id };
}

// ─── Targets ────────────────────────────────────────────────────────────────

/** Selector kinds a target can share across sibling elements. */
const SHAREABLE_KINDS = new Set(['text', 'role', 'aria', 'name', 'ph']);

export function hasShareableCandidate(target) {
  return Array.isArray(target?.sel) && target.sel.some((s) => SHAREABLE_KINDS.has(s.k));
}

/** A stable key for a target, from its first selector candidate. */
export function targetKey(target) {
  if (!target?.sel?.length) return '';
  const first = target.sel[0];
  return `${first.k}:${first.v}`;
}

// ─── Numbering ──────────────────────────────────────────────────────────────

/**
 * Step number per id, counting leaf steps in run order (blocks are not
 * numbered). Matches the index a failed run reports.
 */
export function numberSteps(steps) {
  const map = new Map();
  let n = 0;
  eachStep(steps, (step) => {
    if (step.type !== 'if' && step.type !== 'each') {
      n += 1;
      map.set(step.id, n);
    }
  });
  return map;
}

// ─── Details (inputs) ───────────────────────────────────────────────────────

const SECRET_WORDS = /pass(word|code)?\b|\bpin\b|secret|token|otp/i;

/** Distinct origins the steps run on, in order of first use. */
export function flowOrigins(steps) {
  const seen = [];
  eachStep(steps, (step) => {
    const origin = normalizeOrigin(step.origin);
    if (origin && !seen.includes(origin)) seen.push(origin);
  });
  return seen;
}

/** Quoted name from a step label: `Type in "Password"` gives `Password`. */
function nameOf(step) {
  const quoted = typeof step.label === 'string' ? step.label.match(/"([^"]+)"/) : null;
  return (quoted?.[1] ?? step.target?.name ?? '').trim().slice(0, 40) || 'Detail';
}

/**
 * A new detail made from a step, so a typed value can become a reusable,
 * labelled detail. A password-like name makes it hidden. The step's current
 * value moves into the detail.
 */
export function inputFromStep(step) {
  const label = nameOf(step);
  return {
    id: newInputId(),
    label,
    hint: '',
    kind: SECRET_WORDS.test(label) ? 'secret' : 'text',
    origin: normalizeOrigin(step.origin),
    ask: false,
    ...(typeof step.value === 'string' && step.value ? { value: step.value } : {}),
  };
}

/** A blank detail for the Details view. */
export function blankInput(origin = '') {
  return { id: newInputId(), label: 'New detail', hint: '', kind: 'text', origin, ask: false, value: '' };
}

/** Whether another detail can be added. */
export function canAddInput(inputs) {
  return (inputs?.length ?? 0) < MAX_INPUTS;
}

/** Steps (in order) that use a detail. */
export function stepsUsing(steps, inputId) {
  const out = [];
  eachStep(steps, (step) => {
    if (step.input === inputId) out.push(step);
  });
  return out;
}

// ─── Problems ───────────────────────────────────────────────────────────────

/**
 * What is wrong or incomplete in a flow, for the banner in the editor.
 * `error` blocks saving (the step would be dropped or cannot run); `warn`
 * does not. Each problem may point at a step and the view that fixes it. It
 * says what is wrong as a `code` and its `args`: the editor has the words.
 *
 * @param {{steps:object[],inputs:object[]}} flow
 * @returns {{id:string,level:'error'|'warn'|'info',code:string,args:(string|number)[],stepId?:string,view:'steps'|'details'}[]}
 */
export function flowProblems({ steps, inputs }) {
  const out = [];
  const numbers = numberSteps(steps);
  const byId = new Map((inputs ?? []).map((i) => [i.id, i]));
  const used = usedInputIds(steps);

  eachStep(steps, (step) => {
    const n = numbers.get(step.id);
    if (step.type === 'type' && !step.input && !step.value) {
      out.push({
        id: `empty:${step.id}`,
        level: 'error',
        code: 'empty',
        args: [n],
        stepId: step.id,
        view: 'steps',
      });
    }
    if (step.input) {
      const input = byId.get(step.input);
      if (!input) {
        out.push({
          id: `gone:${step.id}`,
          level: 'error',
          code: 'gone',
          args: [n],
          stepId: step.id,
          view: 'steps',
        });
      } else if (input.origin && step.origin && input.origin !== step.origin) {
        out.push({
          id: `site:${step.id}`,
          level: 'error',
          code: 'site',
          args: [input.label, hostOf(input.origin), n, hostOf(step.origin)],
          stepId: step.id,
          view: 'details',
        });
      }
    }
    if (step.type === 'each' && !hasShareableCandidate(step.target)) {
      out.push({
        id: `loop:${step.id}`,
        level: 'warn',
        code: 'loop',
        args: [],
        stepId: step.id,
        view: 'steps',
      });
    }
  });

  for (const input of inputs ?? []) {
    if (!used.has(input.id)) {
      out.push({
        id: `unused:${input.id}`,
        level: 'info',
        code: 'unused',
        args: [input.label],
        view: 'details',
      });
    } else if (!input.ask && !isInputFilled(input)) {
      out.push({
        id: `value:${input.id}`,
        level: 'warn',
        code: 'unfilled',
        args: [input.label],
        view: 'details',
      });
    }
  }
  return out;
}
