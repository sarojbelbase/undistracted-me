/**
 * Routines settings tab: edits the ACTIVE profile's routines directly.
 *
 * Unlike the old Profile Studio section (which edited a local draft and only
 * committed on the Studio's Save), every change here persists immediately via
 * `updateProfile(activeId, { routines })`, which also mirrors to the service
 * worker automatically. The active profile is looked up from the profiles
 * store; a missing profile (should not happen while profiles are enabled)
 * simply renders an empty list.
 */

import { useProfilesStore } from '../../profiles/useProfilesStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { RoutinesSection } from './RoutinesSection';
import { SectionLabel } from './profileVisuals';

export const Routines = () => {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const updateProfile = useProfilesStore((s) => s.updateProfile);

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  const isDark = effectiveMode === 'dark';

  const activeProfile = profiles.find((p) => p.id === activeId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <SectionLabel>Routines</SectionLabel>
      <span style={{ fontSize: 12, color: 'var(--w-ink-4)', padding: '0 12px' }}>
        Editing routines for {activeProfile ? activeProfile.name : 'the active profile'}
      </span>
      <RoutinesSection
        routines={activeProfile?.routines ?? []}
        onChange={(routines) => updateProfile(activeId, { routines })}
        isDark={isDark}
      />
    </div>
  );
};
