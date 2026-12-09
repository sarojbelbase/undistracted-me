import { describe, it, expect } from 'vitest';
import {
  normalizeStep,
  normalizeFlow,
  normalizeMeta,
  normalizeRunResult,
  canRunUnattended,
  canRunUnattended as canRun,
  MAX_VALUE_CHARS,
  MAX_WAIT_MS,
  MIN_WAIT_MS,
  MAX_STEPS,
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
