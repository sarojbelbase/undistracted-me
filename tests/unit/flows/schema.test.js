import { describe, it, expect } from 'vitest';
import {
  normalizeStep,
  normalizeFlow,
  normalizeMeta,
  normalizeRunResult,
  canRunUnattended,
  canRunUnattended as canRun,
  normalizeCondition,
  flattenSteps,
  MAX_VALUE_CHARS,
  MAX_WAIT_MS,
  MIN_WAIT_MS,
  MAX_STEPS,
  MAX_NESTING,
} from '../../../app/flows/schema.js';

const target = { sel: [{ k: 'id', v: '#email' }], tag: 'input', name: 'Email' };

describe('normalizeStep', () => {
  it('keeps a valid click step', () => {
    const step = normalizeStep({
      id: 's_abc123',
      type: 'click',
      origin: 'https://example.com',
      label: 'Click "Sign in"',
      target,
    });
    expect(step).toMatchObject({ id: 's_abc123', type: 'click', origin: 'https://example.com' });
    expect(step.target.sel[0]).toEqual({ k: 'id', v: '#email' });
  });

  it('drops unknown step types', () => {
    expect(normalizeStep({ type: 'dance', target })).toBeNull();
  });

  it('drops a target that has no usable selector', () => {
    expect(normalizeStep({ type: 'click', target: { sel: [{ k: 'nope', v: 'x' }] } })).toBeNull();
  });

  it('keeps a role selector kind', () => {
    const step = normalizeStep({
      type: 'click',
      target: { sel: [{ k: 'role', v: 'input[role="textbox"]' }] },
    });
    expect(step.target.sel[0]).toEqual({ k: 'role', v: 'input[role="textbox"]' });
  });

  it('requires a safe URL for goto', () => {
    expect(normalizeStep({ type: 'goto', url: 'javascript:alert(1)' })).toBeNull();
    expect(normalizeStep({ type: 'goto', url: 'example.com' })?.url).toBe('https://example.com/');
  });

  it('clamps wait durations into bounds', () => {
    expect(normalizeStep({ type: 'wait', ms: 1 })?.ms).toBe(MIN_WAIT_MS);
    expect(normalizeStep({ type: 'wait', ms: 999999 })?.ms).toBe(MAX_WAIT_MS);
  });

  it('rejects a value longer than the cap instead of truncating it', () => {
    const long = 'x'.repeat(MAX_VALUE_CHARS + 1);
    expect(normalizeStep({ type: 'type', target, value: long })).toBeNull();
  });

  it('rejects a check step without a boolean state', () => {
    expect(normalizeStep({ type: 'check', target })).toBeNull();
    expect(normalizeStep({ type: 'check', target, checked: true })?.checked).toBe(true);
  });

  it('never stores a value on a handoff step', () => {
    const step = normalizeStep({ type: 'handoff', target, label: 'Enter your password', value: 'hunter2' });
    expect(step.value).toBeUndefined();
    expect(step.label).toBe('Enter your password');
  });

  it('drops prototype-polluted-looking ids but assigns a fresh safe id', () => {
    const step = normalizeStep({ id: '__proto__', type: 'click', target });
    expect(step.id).toMatch(/^s_/);
  });
});

describe('normalizeFlow', () => {
  it('drops invalid steps and keeps the rest', () => {
    const flow = normalizeFlow({
      startUrl: 'https://example.com/login',
      steps: [
        { type: 'goto', url: 'https://example.com/login' },
        { type: 'bogus' },
        { type: 'click', target },
      ],
    });
    expect(flow.steps).toHaveLength(2);
    expect(flow.startUrl).toBe('https://example.com/login');
  });

  it('returns null when every step is invalid', () => {
    expect(normalizeFlow({ startUrl: 'https://example.com', steps: [{ type: 'bogus' }] })).toBeNull();
  });

  it('caps the step count', () => {
    const steps = Array.from({ length: MAX_STEPS + 20 }, () => ({ type: 'click', target }));
    expect(normalizeFlow({ startUrl: 'https://example.com', steps }).steps).toHaveLength(MAX_STEPS);
  });

  it('rejects an unsafe start URL', () => {
    expect(normalizeFlow({ startUrl: 'chrome://settings', steps: [{ type: 'click', target }] })).toBeNull();
  });
});

describe('control flow', () => {
  const cond = { kind: 'exists', target };
  it('normalizes a valid if step with both branches', () => {
    const step = normalizeStep({
      id: 's_if1', type: 'if', origin: 'https://example.com', label: 'If present',
      condition: cond, then: [{ type: 'click', target }], else: [{ type: 'wait', ms: 1000 }],
    });
    expect(step).toMatchObject({ id: 's_if1', type: 'if' });
    expect(step.condition).toEqual(cond);
    expect(step.then).toHaveLength(1);
    expect(step.else).toHaveLength(1);
  });

  it('drops an if with an unknown condition kind or empty branches', () => {
    expect(normalizeStep({ type: 'if', condition: { kind: 'bogus', target }, then: [{ type: 'click', target }] })).toBeNull();
    expect(normalizeStep({ type: 'if', condition: cond, then: [], else: [] })).toBeNull();
  });

  it('normalizes a valid each step', () => {
    const step = normalizeStep({ type: 'each', target, body: [{ type: 'click', target }] });
    expect(step).toMatchObject({ type: 'each' });
    expect(step.body).toHaveLength(1);
  });

  it('drops handoff steps inside any block', () => {
    const step = normalizeStep({ type: 'if', condition: cond, then: [{ type: 'handoff', label: 'You' }], else: [{ type: 'click', target }] });
    expect(step.then).toHaveLength(0);
    expect(step.else).toHaveLength(1);
  });

  it('drops goto and nav:true transitively under each', () => {
    const step = normalizeStep({
      type: 'each', target,
      body: [{ type: 'if', condition: cond, then: [
        { type: 'goto', url: 'https://x.com' },
        { type: 'click', target, nav: true },
        { type: 'click', target },
      ] }],
    });
    expect(step.body[0].then.map((s) => s.type)).toEqual(['click']);
  });

  it('drops blocks nested beyond MAX_NESTING', () => {
    let step = { type: 'click', target };
    for (let i = 0; i < MAX_NESTING + 2; i += 1) step = { type: 'if', condition: cond, then: [step] };
    const out = normalizeStep(step);
    expect(flattenSteps([out]).length).toBeLessThanOrEqual(MAX_NESTING + 1);
  });

  it('flattens pre-order including blocks', () => {
    const flow = normalizeFlow({
      startUrl: 'https://example.com',
      steps: [{ type: 'if', condition: cond, then: [{ type: 'click', target }, { type: 'wait', ms: 1000 }], else: [{ type: 'click', target }] }, { type: 'click', target }],
    });
    expect(flattenSteps(flow.steps).map((s) => s.type)).toEqual(['if', 'click', 'wait', 'click', 'click']);
  });

  it('caps the flattened step count at MAX_STEPS', () => {
    const steps = Array.from({ length: MAX_STEPS + 20 }, () => ({ type: 'click', target }));
    const flow = normalizeFlow({ startUrl: 'https://example.com', steps });
    expect(flattenSteps(flow.steps)).toHaveLength(MAX_STEPS);
  });
});

describe('normalizeCondition', () => {
  it('keeps exists/absent without op or value', () => {
    expect(normalizeCondition({ kind: 'exists', target })).toEqual({ kind: 'exists', target });
    expect(normalizeCondition({ kind: 'absent', target })).toEqual({ kind: 'absent', target });
  });
  it('requires op and a non-empty value for text/value', () => {
    expect(normalizeCondition({ kind: 'text', target, op: 'equals', value: 'hi' })).toEqual({ kind: 'text', target, op: 'equals', value: 'hi' });
    expect(normalizeCondition({ kind: 'text', target, op: 'nope', value: 'hi' })).toBeNull();
    expect(normalizeCondition({ kind: 'value', target, op: 'equals', value: '' })).toBeNull();
  });
  it('requires a boolean for checked', () => {
    expect(normalizeCondition({ kind: 'checked', target, checked: true })).toEqual({ kind: 'checked', target, checked: true });
    expect(normalizeCondition({ kind: 'checked', target })).toBeNull();
  });
});

describe('metadata and runs', () => {
  it('normalizes flags with safe defaults', () => {
    const meta = normalizeMeta({ id: 'f_1', name: '  Morning report  ' }, 'f_1');
    expect(meta.name).toBe('Morning report');
    expect(meta.flags).toEqual({
      visible: true,
      allowUnattended: false,
      waitMs: 10_000,
      testedAt: null,
    });
  });

  it('only allows unattended runs after a successful test', () => {
    expect(canRun({ allowUnattended: true, testedAt: null })).toBe(false);
    expect(canRun({ allowUnattended: true, testedAt: 1 })).toBe(true);
    expect(canRunUnattended({ allowUnattended: false, testedAt: 1 })).toBe(false);
  });

  it('strips values and URLs from run results', () => {
    const run = normalizeRunResult({
      id: 'r_1',
      flowId: 'f_1',
      ok: false,
      failedAt: 2,
      reason: 'not_found',
      value: 'hunter2',
      url: 'https://example.com/secret',
    });
    expect(run.value).toBeUndefined();
    expect(run.url).toBeUndefined();
    expect(run.reason).toBe('not_found');
  });
});
