import { describe, it, expect } from 'vitest';
import { evaluateCalc, formatResult } from '../../../app/utilities/calc.js';

const val = (q) => evaluateCalc(q)?.value;

describe('evaluateCalc', () => {
  it('does basic arithmetic with precedence', () => {
    expect(val('1920/2')).toBe(960);
    expect(val('2+3*4')).toBe(14);
    expect(val('(2+3)*4')).toBe(20);
    expect(val('10 - 4 - 3')).toBe(3);
  });

  it('handles power (right associative), unary minus and x as multiply', () => {
    expect(val('2^3^2')).toBe(512);
    expect(val('-2^2')).toBe(-4);
    expect(val('3 x 4')).toBe(12);
    expect(val('8 ÷ 2 × 3')).toBe(12);
  });

  it('reads % as percent after a value and modulo between values', () => {
    expect(val('15% * 80')).toBeCloseTo(12);
    expect(val('50 % 7')).toBe(1);
    expect(val('= 50%')).toBe(0.5);
  });

  it('accepts a leading = and marks it explicit', () => {
    expect(evaluateCalc('= 12')).toMatchObject({ value: 12, explicit: true });
    expect(evaluateCalc('6*7')).toMatchObject({ value: 42, explicit: false, display: '42' });
  });

  it('strips thousands separators', () => {
    expect(val('1,200 * 3')).toBe(3600);
    expect(evaluateCalc('1,2 + 3')).toBeNull();
  });

  it('leaves searches alone', () => {
    for (const q of ['', 'weather', '2026', '-5', '5%', 'x', 'iphone 15 + case', '2026-12-24', '980-1234567', 'a=b']) {
      expect(evaluateCalc(q)).toBeNull();
    }
  });

  it('rejects malformed or non-finite sums', () => {
    for (const q of ['2+', '(2+3', '2..3+1', '1/0', '= ()', '2 3 + 1']) {
      expect(evaluateCalc(q)).toBeNull();
    }
  });

  it('rejects overly long input', () => {
    expect(evaluateCalc('1+'.repeat(50) + '1')).toBeNull();
  });
});

describe('formatResult', () => {
  it('removes float noise and groups thousands', () => {
    expect(formatResult(0.1 + 0.2)).toBe('0.3');
    expect(formatResult(1234567)).toBe('1,234,567');
    expect(formatResult(1 / 3)).toBe('0.3333333333');
  });

  it('uses exponent form for huge or tiny values', () => {
    expect(formatResult(1e20)).toBe('1.0000e+20');
    expect(formatResult(1e-9)).toBe('1.0000e-9');
  });
});
