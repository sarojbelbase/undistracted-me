/**
 * Flows settings tab: recorded flows, with the routines that use each one.
 *
 * Flows used to sit inside Routines. They are their own tab now: a flow is
 * something you record and keep, and routines pick one from here. The usage
 * map is derived from the routines store, so it updates as routines change.
 *
 * @since 5.4.0
 */

import { useMemo } from 'react';
import { useRoutinesStore } from '../../profiles/useRoutinesStore';
import { routineUsage } from '../../flows/usage';
import { FlowsTab } from './flows/FlowsTab';
import '../../styles/_routines.scss';
import '../../styles/_flows.scss';

export const Flows = ({ onOpenRoutines }) => {
  const routines = useRoutinesStore((s) => s.routines);
  const usage = useMemo(() => routineUsage(routines), [routines]);
  return <FlowsTab usage={usage} onOpenRoutines={onOpenRoutines} />;
};
