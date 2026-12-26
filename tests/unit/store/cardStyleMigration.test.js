/** Widget styles that are gone: Adapt falls back to the default one, Comic is Retro now. */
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

  it('turns Comic into Retro, in the choice of each mode too', () => {
    const out = migrate({ cardStyle: 'comic', modePrefs: { light: { cardStyle: 'comic', accent: 'Cocoa' }, dark: { cardStyle: 'glass' } } }, 5);
    expect(out.cardStyle).toBe('retro');
    expect(out.modePrefs.light).toEqual({ cardStyle: 'retro', accent: 'Cocoa' });
    expect(out.modePrefs.dark.cardStyle).toBe('glass');
  });

  it('keeps the other styles untouched', () => {
    expect(migrate({ cardStyle: 'glass' }, 3).cardStyle).toBe('glass');
    expect(migrate({ cardStyle: 'paper' }, 5).cardStyle).toBe('paper');
  });
});
