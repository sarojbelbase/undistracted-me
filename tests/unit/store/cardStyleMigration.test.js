/**
 * The removed "adapt" card style must fall back to the default style, both in
 * the persisted-state migration and in the first-render seed.
 */
import { describe, it, expect } from 'vitest';
import { useSettingsStore } from '../../../app/store/useSettingsStore';

const migrate = (state, version) => useSettingsStore.persist.getOptions().migrate(state, version);

describe('adapt card style migration', () => {
  it('maps a saved adapt style to the default', () => {
    const out = migrate({ cardStyle: 'adapt', modePrefs: { light: { cardStyle: 'adapt' }, dark: { cardStyle: 'glass' } } }, 3);
    expect(out.cardStyle).toBe('paper');
    expect(out.modePrefs.light.cardStyle).toBe('paper');
    expect(out.modePrefs.dark.cardStyle).toBe('glass');
  });

  it('keeps other styles untouched', () => {
    expect(migrate({ cardStyle: 'comic' }, 3).cardStyle).toBe('comic');
    expect(migrate({ cardStyle: 'glass' }, 3).cardStyle).toBe('glass');
  });
});
