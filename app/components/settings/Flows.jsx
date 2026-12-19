/**
 * Flows settings tab: recorded flows, with the routines that use each one.
 *
 * Flows used to sit inside Routines. They are their own tab now: a flow is
 * something you record and keep, and routines pick one from here. The usage
 * map is derived from the profiles store, so it updates as routines change.
 *
 * @since 5.4.0
 */

import { useMemo } from 'react';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { routineUsage } from '../../flows/usage';
import { FlowsTab } from './flows/FlowsTab';
import '../../styles/_routines.scss';
import '../../styles/_flows.scss';

export const Flows = ({ onOpenRoutines }) => {
  const profiles = useProfilesStore((s) => s.profiles);
  const usage = useMemo(() => routineUsage(profiles), [profiles]);
  return <FlowsTab usage={usage} onOpenRoutines={onOpenRoutines} />;
};
