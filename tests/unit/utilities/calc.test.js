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

  it('reads % as percent when + or - follows', () => {
    expect(val('50% + 1')).toBe(1.5);
    expect(val('100% - 20')).toBe(-19);
    expect(val('= 10% + 5')).toBeCloseTo(5.1);
    expect(val('15% * 80')).toBeCloseTo(12);
  });

  it('takes a percent added or taken away as a share of the left side', () => {
    expect(val('200+10%')).toBe(220);
    expect(val('200-10%')).toBe(180);
    expect(val('200+10%+10%')).toBe(242);
    expect(val('10% + 10%')).toBeCloseTo(0.2);
    expect(val('200 + 10% * 2')).toBeCloseTo(200.2);
  });

  it('does not take a phone number with a + for a sum, unless after "="', () => {
    for (const q of ['+977-9801234567', '+1-800-555-1234', '+1 (555)-1234']) {
      expect(evaluateCalc(q)).toBeNull();
    }
    expect(val('= +977-7')).toBe(970);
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
    for (const q of ['', 'weather', '2026', '-5', '5%', 'x', 'iphone 15 + case', '2026-12-24', '980-1234567', 'a=b', '100,00+1']) {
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

describe('dates, phone numbers and real sums without "="', () => {
  it('gives no answer for dates and phone numbers', () => {
    for (const q of ['2026/12/24', '24/12/2026', '2026-12-24', '2026 - 12 - 24', '2026-12', '980 - 123 - 4567',
      '(980)-1234567', '980-1234567', '977-9801234567', '01-4412345', '555-1234', '1-800-555-1234']) {
      expect(evaluateCalc(q), q).toBeNull();
    }
  });

  it('still answers real sums', () => {
    expect(val('24/7')).toBeCloseTo(24 / 7);
    expect(val('100 - 20')).toBe(80);
    expect(val('1000-250')).toBe(750);
    expect(val('10000-9999')).toBe(1);
    expect(val('100/5/2')).toBe(10);
    expect(val('5000 - 1200 - 1500')).toBe(2300);
    expect(val('= 2026-12-24')).toBe(1990);
  });
});

describe('answer values', () => {
  it('gives the full value to copy, without float noise', () => {
    expect(evaluateCalc('123456789.12*1').copy).toBe('123456789.12');
    expect(evaluateCalc('1000000000000000*2').copy).toBe('2000000000000000');
    expect(evaluateCalc('0.1+0.2').copy).toBe('0.3');
    expect(evaluateCalc('1200*3').copy).toBe('3600');
  });

  it('shows 0 for negative zero and leftover float noise', () => {
    expect(evaluateCalc('-0*5')).toMatchObject({ display: '0', copy: '0' });
    expect(evaluateCalc('3*1.1-3.3')).toMatchObject({ value: 0, display: '0', copy: '0' });
  });

  it('answers a sum that ends in "="', () => {
    expect(evaluateCalc('2+2=')).toMatchObject({ value: 4, explicit: false });
    expect(evaluateCalc('2+2 =')?.value).toBe(4);
    expect(evaluateCalc('2+2==')).toBeNull();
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
