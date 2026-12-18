import { describe, it, expect } from 'vitest';
import { patternErrors } from '../../../app/widgets/watcher/AddDialog';

describe('watcher patternErrors', () => {
  it('accepts empty and valid patterns', () => {
    expect(patternErrors('', '')).toEqual({ selector: '', regex: '' });
    expect(patternErrors('.price > span', '\\$[\\d,]+\\.\\d{2}')).toEqual({ selector: '', regex: '' });
  });

  it('flags an invalid regex', () => {
    expect(patternErrors('', '(').regex).toMatch(/regular expression/);
  });

  it('flags an invalid selector', () => {
    expect(patternErrors('div[', '').selector).toMatch(/CSS selector/);
  });

  it('ignores whitespace-only input', () => {
    expect(patternErrors('  ', '  ')).toEqual({ selector: '', regex: '' });
  });
});
