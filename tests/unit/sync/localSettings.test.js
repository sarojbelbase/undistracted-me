/** Settings that belong to this browser never leave it, and none arrives. */
import { describe, expect, it } from 'vitest';
import { readLocal, toStorage } from '../../../app/sync/map';

const snapshot = (state) => ({ ls: { undistracted_settings: JSON.stringify({ state }) }, cl: {}, profile: null });

describe('searchHistory', () => {
  it('is not sent, since the permission is per browser', () => {
    const { values } = readLocal(snapshot({ searchHistory: true, language: 'en' }));
    expect(values).not.toHaveProperty('s/searchHistory');
    expect(values).toHaveProperty('s/language');
  });

  it('is not taken from an older copy either', () => {
    const out = toStorage({ 's/searchHistory': [1, true] }, snapshot({ searchHistory: false }));
    expect(out.ls).toEqual({});
  });
});
