/**
 * Routines settings tab: a Routines / Flows segment, a scope picker for the
 * routines segment, and the matching list below.
 *
 * The scope picker selects which profile's routines the section edits. Every
 * change persists immediately via `updateProfile(scopeId, { routines })`, which
 * also mirrors to the service worker automatically. The selected profile
 * defaults to the active one; a missing profile (should not happen while
 * profiles are enabled) simply renders an empty list.
 *
 * Flows live on the same tab because a flow is only useful as a routine action.
 * The flow store is loaded here too, so the routine editor's "Run a flow"
 * action always has names available without opening the Flows segment first.
 */

import { useEffect, useState } from 'react';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { useFlowsStore, initFlowsStorageSync } from '../../flows/useFlowsStore';
import { RoutinesSection } from './RoutinesSection';
import { SectionLabel } from './profileVisuals';
import { Select } from '../ui/Select';
import { SegmentedControl } from '../ui/SegmentedControl';
import { FlowsTab } from './flows/FlowsTab';

const SEGMENTS = [
  { value: 'routines', label: 'Routines' },
  { value: 'flows', label: 'Flows' },
];

export const Routines = () => {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const updateProfile = useProfilesStore((s) => s.updateProfile);
  const [scopeId, setScopeId] = useState(activeId);
  const [segment, setSegment] = useState('routines');

  const loadFlows = useFlowsStore((s) => s.load);
  const openRequested = useFlowsStore((s) => s.openRequested);

  useEffect(() => {
    initFlowsStorageSync();
    loadFlows();
  }, [loadFlows]);

  // A recording that just finished asks the Flows tab to open its editor.
  useEffect(() => {
    if (openRequested) setSegment('flows');
  }, [openRequested]);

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
      <div className="rt__seg">
        <SegmentedControl
          ariaLabel="Routines or flows"
          inline
          options={SEGMENTS}
          value={segment}
          onChange={setSegment}
        />
      </div>

      {segment === 'routines' ? (
        <>
          <SectionLabel>Routines</SectionLabel>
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
            onOpenFlows={() => setSegment('flows')}
          />
        </>
      ) : (
        <FlowsTab />
      )}
    </div>
  );
};
