/**
 * Routines settings tab: the routines of the profile in use. Every change is
 * stored at once by `useRoutinesStore`.
 *
 * Flows have their own tab. The flow store is still loaded here, so the
 * routine editor's "Run a flow" action always has names available without
 * visiting the Flows tab first. `onOpenFlows` jumps to that tab.
 */

import { useEffect } from 'react';
import { useRoutinesStore } from '../../profiles/useRoutinesStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useAutoTheme } from '../../hooks/useAutoTheme';
import { useFlowsStore, initFlowsStorageSync } from '../../flows/useFlowsStore';
import { RoutinesSection } from './RoutinesSection';
import '../../styles/_routines.scss';

export const Routines = ({ onOpenFlows }) => {
  const routines = useRoutinesStore((s) => s.routines);
  const setRoutines = useRoutinesStore((s) => s.setRoutines);
  const loadFlows = useFlowsStore((s) => s.load);

  useEffect(() => {
    initFlowsStorageSync();
    loadFlows();
  }, [loadFlows]);

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });

  return (
    <div className="settings-stack">
      <RoutinesSection
        routines={routines}
        onChange={setRoutines}
        isDark={effectiveMode === 'dark'}
        onOpenFlows={onOpenFlows}
      />
    </div>
  );
};
