import { describe, it, expect } from 'vitest';
import {
  STEP_ICONS,
  STEP_TYPE_LABELS,
  stepLabel,
  stepDetail,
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
    expect(stepLabel(step)).toBe('If: "Apply now" is present');
    expect(
      stepLabel({ ...step, condition: { kind: 'text', target, op: 'contains', value: 'ok' } }),
    ).toBe('If: "Apply now" text contains "ok"');
  });

  it('labels an each by its anchor', () => {
    expect(stepLabel({ type: 'each', target })).toBe('For each: "Apply now"');
  });

  it('details a checked condition', () => {
    const step = { type: 'if', condition: { kind: 'checked', target, checked: false } };
    expect(stepDetail(step)).toBe('not checked');
  });
});
