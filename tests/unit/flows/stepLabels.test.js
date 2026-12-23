import { describe, it, expect } from 'vitest';
import {
  STEP_ICONS,
  STEP_TYPE_LABELS,
  stepLabel,
  stepDetail,
  targetLabel,
} from '../../../app/components/settings/flows/stepLabels.js';

const target = { sel: [{ k: 'text', v: 'Apply now', i: 0 }], tag: 'button', name: 'Apply now' };

describe('if/each labels', () => {
  it('exposes icons and nouns for if and each', () => {
    expect(STEP_ICONS.if).toBeTruthy();
    expect(STEP_ICONS.each).toBeTruthy();
    expect(STEP_TYPE_LABELS.if).toBe('If');
    expect(STEP_TYPE_LABELS.each).toBe('For each');
  });

  it('labels an if by its condition', () => {
    const step = { type: 'if', condition: { kind: 'exists', target } };
    expect(stepLabel(step)).toBe('If "Apply now" is on the page');
    expect(
      stepLabel({ ...step, condition: { kind: 'text', target, op: 'contains', value: 'ok' } }),
    ).toBe('If the text of "Apply now" contains "ok"');
    expect(
      stepLabel({ ...step, condition: { kind: 'value', target, op: 'not_equals', value: 'ok' } }),
    ).toBe('If the value of "Apply now" is not "ok"');
    expect(stepLabel({ ...step, condition: { kind: 'absent', target } })).toBe('If "Apply now" is not on the page');
  });

  it('labels an each by its anchor', () => {
    expect(stepLabel({ type: 'each', target })).toBe('For each "Apply now"');
  });

  it('says whether a box has to be ticked', () => {
    const step = { type: 'if', origin: 'https://example.com', condition: { kind: 'checked', target, checked: false } };
    expect(stepLabel(step)).toBe('If "Apply now" is not ticked');
    expect(stepLabel({ ...step, condition: { ...step.condition, checked: true } })).toBe('If "Apply now" is ticked');
    expect(stepDetail(step)).toBe('Button on example.com');
  });

  it('names a thing on the page for a list, by kind and name', () => {
    expect(targetLabel(target)).toBe('Button "Apply now"');
    expect(targetLabel({ tag: 'input', name: 'Agree' }, 'check')).toBe('Checkbox "Agree"');
    expect(targetLabel({ tag: 'div', name: 'Card' })).toBe('"Card"');
    expect(targetLabel({ tag: 'button', sel: [{ k: 'css', v: '.x' }] })).toBe('');
    expect(targetLabel(null)).toBe('');
  });
});
