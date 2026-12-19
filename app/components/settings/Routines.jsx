/**
 * Routines settings tab: a scope picker and the routines list below it.
 *
 * The scope picker selects which profile's routines the section edits. Every
 * change persists immediately via `updateProfile(scopeId, { routines })`, which
 * also mirrors to the service worker automatically. The selected profile
 * defaults to the active one; a missing profile (should not happen while
 * profiles are enabled) simply renders an empty list.
 *
 * Flows have their own tab. The flow store is still loaded here, so the
 * routine editor's "Run a flow" action always has names available without
 * visiting the Flows tab first. `onOpenFlows` jumps to that tab.
 */

import { SettingsHeading } from '../ui/SettingsSection';
import { useEffect, useState } from 'react';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { useFlowsStore, initFlowsStorageSync } from '../../flows/useFlowsStore';
import { RoutinesSection } from './RoutinesSection';
import { Select } from '../ui/Select';
import '../../styles/_routines.scss';
import '../../styles/_flows.scss';

export const Routines = ({ onOpenFlows }) => {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const updateProfile = useProfilesStore((s) => s.updateProfile);
  const [scopeId, setScopeId] = useState(activeId);

  const loadFlows = useFlowsStore((s) => s.load);

  useEffect(() => {
    initFlowsStorageSync();
    loadFlows();
  }, [loadFlows]);

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  const isDark = effectiveMode === 'dark';

  const scopeProfile =
    profiles.find((p) => p.id === scopeId) ?? profiles.find((p) => p.id === activeId);
  const list = scopeProfile?.routines ?? [];
  const enabledCount = list.filter((r) => r.enabled).length;
  const countLabel = `${list.length} routine${list.length === 1 ? '' : 's'}, ${enabledCount} on`;

  return (
    <div className="rt">
      <SettingsHeading>Routines</SettingsHeading>
      <div className="rt__scope">
        <Select
          ariaLabel="Routine profile"
          options={profiles.map((p) => ({ value: p.id, label: p.name }))}
          value={scopeId}
          onChange={setScopeId}
        />
        <span className="rt__scope-count">{countLabel}</span>
      </div>
      <RoutinesSection
        routines={list}
        onChange={(routines) => updateProfile(scopeId, { routines })}
        isDark={isDark}
        onOpenFlows={onOpenFlows}
      />
    </div>
  );
};
