import { describe, it, expect } from 'vitest';
import {
  mapTree,
  updateStepById,
  removeStepById,
  unwrapStepById,
  insertStep,
  placeOfStep,
  newWaitStep,
  newPauseStep,
  wrapSteps,
  hasShareableCandidate,
  targetKey,
  numberSteps,
  flowOrigins,
  inputFromStep,
  blankInput,
  canAddInput,
  stepsUsing,
  flowProblems,
} from '../../../app/flows/flowTree.js';
import { isInputFilled, inputsReady } from '../../../app/flows/inputs.js';
import { MAX_INPUTS } from '../../../app/flows/schema.js';

const T = { sel: [{ k: 'id', v: '#a' }], tag: 'button', name: 'Go' };
const click = (id, origin = 'https://a.com') => ({ id, type: 'click', origin, label: `Click ${id}`, target: T });
const type = (id, extra = {}) => ({ id, type: 'type', origin: 'https://a.com', label: 'Type in "Password"', target: T, value: 'x', ...extra });

const tree = () => [
  click('s1'),
  { id: 'b1', type: 'if', origin: '', label: '', condition: { kind: 'exists', target: T }, then: [click('s2')], else: [click('s3')] },
  { id: 'b2', type: 'each', origin: '', label: '', target: T, body: [click('s4')] },
];

describe('tree edits', () => {
  it('updates a nested step and keeps untouched branches', () => {
    const before = tree();
    const after = updateStepById(before, 's2', { label: 'New' });
    expect(after[1].then[0].label).toBe('New');
    expect(after[0]).toBe(before[0]);
    expect(after[2]).toBe(before[2]);
  });

  it('returns the same array when nothing matches', () => {
    const before = tree();
    expect(updateStepById(before, 'nope', { label: 'x' })).toBe(before);
    expect(mapTree(before, (s) => s)).toBe(before);
  });

  it('removes a step from any depth, and a whole block', () => {
    expect(removeStepById(tree(), 's3')[1].else).toEqual([]);
    expect(removeStepById(tree(), 'b2')).toHaveLength(2);
  });

  it('unwraps a block into its children in order', () => {
    expect(unwrapStepById(tree(), 'b1').map((s) => s.id)).toEqual(['s1', 's2', 's3', 'b2']);
    expect(unwrapStepById(tree(), 'b2').map((s) => s.id)).toEqual(['s1', 'b1', 's4']);
  });

  it('inserts into the root and into each kind of lane', () => {
    const w = newWaitStep();
    expect(insertStep(tree(), { parentId: null }, 1, w).map((s) => s.id)).toEqual(['s1', w.id, 'b1', 'b2']);
    expect(insertStep(tree(), { parentId: 'b1', lane: 'else' }, 1, w)[1].else.map((s) => s.id)).toEqual(['s3', w.id]);
    expect(insertStep(tree(), { parentId: 'b1', lane: 'then' }, 0, w)[1].then[0].id).toBe(w.id);
    expect(insertStep(tree(), { parentId: 'b2', lane: 'body' }, 9, w)[2].body.at(-1).id).toBe(w.id);
  });

  it('ignores an unknown lane', () => {
    const before = tree();
    expect(insertStep(before, { parentId: 'b1', lane: 'nope' }, 0, newWaitStep())).toBe(before);
  });

  it('builds valid wait and pause steps', () => {
    expect(newWaitStep(5000)).toMatchObject({ type: 'wait', ms: 5000, label: 'Wait 5 seconds' });
    expect(newPauseStep()).toMatchObject({ type: 'handoff' });
    expect(newWaitStep().id).not.toBe(newWaitStep().id);
  });
});

describe('wrapSteps', () => {
  it('wraps contiguous root steps in an if anchored on the first', () => {
    const list = [click('a'), click('b'), click('c')];
    const out = wrapSteps(list, [1, 0], 'if');
    expect(out.steps).toHaveLength(2);
    expect(out.steps[0]).toMatchObject({ type: 'if', then: [{ id: 'a' }, { id: 'b' }], else: [] });
    expect(out.steps[0].condition.target).toBe(T);
    expect(out.steps[1].id).toBe('c');
    expect(out.blockId).toBe(out.steps[0].id);
  });

  it('wraps in a for each', () => {
    const out = wrapSteps([click('a')], [0], 'each');
    expect(out.steps[0]).toMatchObject({ type: 'each', target: T, body: [{ id: 'a' }] });
  });

  it('refuses a gap, an empty selection and a first step with no element', () => {
    const list = [click('a'), click('b'), click('c')];
    expect(wrapSteps(list, [0, 2], 'if')).toBeNull();
    expect(wrapSteps(list, [], 'if')).toBeNull();
    expect(wrapSteps([newWaitStep(), click('b')], [0, 1], 'if')).toBeNull();
  });
});

describe('targets and numbering', () => {
  it('knows which targets can repeat', () => {
    expect(hasShareableCandidate({ sel: [{ k: 'id', v: '#a' }] })).toBe(false);
    expect(hasShareableCandidate({ sel: [{ k: 'id', v: '#a' }, { k: 'text', v: 'Go' }] })).toBe(true);
    expect(hasShareableCandidate(undefined)).toBe(false);
    expect(targetKey(T)).toBe('id:#a');
    expect(targetKey({})).toBe('');
  });

  it('numbers only leaf steps, in run order, through blocks', () => {
    const map = numberSteps(tree());
    expect([...map.entries()]).toEqual([['s1', 1], ['s2', 2], ['s3', 3], ['s4', 4]]);
  });

  it('lists origins once, in order', () => {
    const steps = [click('a', 'https://a.com'), click('b', 'https://b.com'), click('c', 'https://a.com'), newWaitStep()];
    expect(flowOrigins(steps)).toEqual(['https://a.com', 'https://b.com']);
  });
});

describe('details', () => {
  it('makes a hidden detail from a password-like step and moves the value', () => {
    const input = inputFromStep(type('s1', { value: 'hunter2' }));
    expect(input).toMatchObject({ label: 'Password', kind: 'secret', origin: 'https://a.com', ask: false, value: 'hunter2' });
    expect(input.id).toMatch(/^in_/);
  });

  it('makes a visible detail otherwise, and survives a plain label', () => {
    expect(inputFromStep(type('s1', { label: 'Type in "DP number"' }))).toMatchObject({ label: 'DP number', kind: 'text' });
    expect(inputFromStep({ type: 'type', origin: '', label: 'x', value: '' }).label).toBe('Detail');
  });

  it('creates a blank detail and respects the cap', () => {
    expect(blankInput('https://a.com')).toMatchObject({ label: 'New detail', kind: 'text', origin: 'https://a.com', value: '' });
    expect(canAddInput(Array.from({ length: MAX_INPUTS - 1 }))).toBe(true);
    expect(canAddInput(Array.from({ length: MAX_INPUTS }))).toBe(false);
  });

  it('finds the steps that use a detail', () => {
    const steps = [type('a', { input: 'in_1' }), { id: 'b', type: 'each', target: T, body: [type('c', { input: 'in_1' })] }];
    expect(stepsUsing(steps, 'in_1').map((s) => s.id)).toEqual(['a', 'c']);
    expect(stepsUsing(steps, 'in_2')).toEqual([]);
  });

  it('treats an editor value and a saved hidden value alike', () => {
    expect(isInputFilled({ value: 'x' })).toBe(true);
    expect(isInputFilled({ value: '' , hasValue: true })).toBe(false);
    expect(isInputFilled({ hasValue: true })).toBe(true);
    expect(isInputFilled({})).toBe(false);
    expect(inputsReady([{ hasValue: true }, { ask: true }])).toBe(true);
  });
});

describe('flowProblems', () => {
  const input = (extra = {}) => ({ id: 'in_1', label: 'Password', kind: 'secret', origin: 'https://a.com', ask: false, hasValue: true, ...extra });
  const bound = (id, extra = {}) => ({ id, type: 'type', origin: 'https://a.com', label: 'x', target: T, input: 'in_1', ...extra });

  it('is quiet for a healthy flow', () => {
    expect(flowProblems({ steps: [bound('a')], inputs: [input()] })).toEqual([]);
  });

  it('blocks a type step with nothing to type', () => {
    const [p] = flowProblems({ steps: [type('a', { value: '' })], inputs: [] });
    expect(p).toMatchObject({ level: 'error', stepId: 'a', view: 'steps', code: 'empty', args: [1] });
  });

  it('blocks a step whose detail was removed', () => {
    const [p] = flowProblems({ steps: [bound('a')], inputs: [] });
    expect(p).toMatchObject({ level: 'error', code: 'gone', args: [1] });
  });

  it('blocks a detail used on another site and names both', () => {
    const [p] = flowProblems({ steps: [bound('a', { origin: 'https://evil.example' })], inputs: [input()] });
    expect(p).toMatchObject({ level: 'error', view: 'details', code: 'site', args: ['Password', 'a.com', 1, 'evil.example'] });
  });

  it('warns about an empty detail and notes an unused one', () => {
    const empty = flowProblems({ steps: [bound('a')], inputs: [input({ hasValue: false })] });
    expect(empty[0]).toMatchObject({ level: 'warn', view: 'details' });
    const asks = flowProblems({ steps: [bound('a')], inputs: [input({ hasValue: false, ask: true })] });
    expect(asks).toEqual([]);
    const unused = flowProblems({ steps: [click('a')], inputs: [input()] });
    expect(unused[0]).toMatchObject({ level: 'info', code: 'unused', args: ['Password'] });
  });

  it('warns about a loop that cannot repeat', () => {
    const steps = [{ id: 'e', type: 'each', origin: '', label: '', target: { sel: [{ k: 'id', v: '#a' }] }, body: [click('s')] }];
    expect(flowProblems({ steps, inputs: [] })[0]).toMatchObject({ level: 'warn', stepId: 'e' });
  });
});

describe('placeOfStep', () => {
  it('finds a step at the root and inside a block, so it can be put back', () => {
    expect(placeOfStep(tree(), 's1')).toMatchObject({ lane: { parentId: null }, index: 0 });
    expect(placeOfStep(tree(), 's3')).toMatchObject({ lane: { parentId: 'b1', lane: 'else' }, index: 0 });
    expect(placeOfStep(tree(), 'nope')).toBeNull();
  });
});
