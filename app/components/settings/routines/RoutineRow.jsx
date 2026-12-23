/**
 * RoutineRow: one routine in the Routines list.
 *
 * The name over "when. what", then the next or last run, Run (only for routines
 * that wait for the person), the menu and the switch. An off routine quiets its
 * name and tile, never its controls.
 *
 * @since 5.1.0
 */
import { Pencil, PlayFill } from '../../../icons';
import { FilesFillIcon } from '../../../assets/svg/FilesFillIcon';
import { IconTile } from '../../ui/IconTile';
import { Toggle } from '../../ui/Toggle';
import { ProfileIcon, colorHex } from '../profileVisuals';
import { useAgeLabel } from '../../../hooks/useAgeLabel';
import { useFlowsStore } from '../../../flows/useFlowsStore';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { AutomationRow, deleteItem } from './AutomationRow';
import { ROUTINES_COPY as COPY } from './copy';
import { routineSummary, runStatus } from './labels';

export function RoutineRow({
  routine,
  profiles,
  isDark,
  lastRunAt,
  onOpen,
  onRun,
  onToggle,
  onDuplicate,
  onDelete,
}) {
  const ageLabel = useAgeLabel(lastRunAt);
  const flows = useFlowsStore((s) => s.flows);
  const clockFormat = useSettingsStore((s) => s.clockFormat);

  return (
    <AutomationRow
      tile={
        <IconTile tone="solid" color={colorHex(routine.color, isDark)}>
          <ProfileIcon name={routine.icon} size={12} color="var(--w-on-solid)" />
        </IconTile>
      }
      name={routine.name}
      summary={routineSummary(routine, { flows, profiles, clockFormat })}
      status={runStatus({ routine, lastRunAt, ageLabel, clockFormat })}
      off={!routine.enabled}
      onOpen={onOpen}
      run={
        routine.trigger.type === 'manual'
          ? { label: COPY.row.runAria(routine.name), text: COPY.row.run, onClick: onRun }
          : null
      }
      menu={[
        { label: COPY.menu.edit, icon: <Pencil size={13} />, onSelect: onOpen },
        { label: COPY.menu.run, icon: <PlayFill size={13} />, onSelect: onRun },
        { label: COPY.menu.duplicate, icon: <FilesFillIcon size={13} />, onSelect: onDuplicate },
        { divider: true },
        deleteItem(COPY.menu.remove, onDelete),
      ]}
    >
      <Toggle checked={routine.enabled} ariaLabel={COPY.row.toggleAria(routine.name)} onChange={onToggle} />
    </AutomationRow>
  );
}
