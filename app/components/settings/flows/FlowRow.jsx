/**
 * FlowRow: one flow in the Flows list.
 *
 * The same row as a routine, without the switch: the name over what it holds and
 * who runs it, then the last run, Run (Stop while it runs or waits for you) and
 * the menu. After a failed run the second line starts with the reason.
 *
 * @since 5.4.0
 */
import { CursorFill, Download, Pencil, PlayFill } from '../../../icons';
import { FilesFillIcon } from '../../../assets/svg/FilesFillIcon';
import { IconTile } from '../../ui/IconTile';
import { useAgeLabel } from '../../../hooks/useAgeLabel';
import { AutomationRow, deleteItem } from '../routines/AutomationRow';
import { FLOWS_COPY as COPY } from './copy';
import { flowStatus, unattendedFix } from './stepLabels';

export function FlowRow({
  flow,
  run,
  activeRun,
  usage = [],
  onOpen,
  onRun,
  onStop,
  onDuplicate,
  onExport,
  onDelete,
}) {
  const ageLabel = useAgeLabel(run?.at);
  const status = flowStatus({ flow, run, activeRun, ageLabel });
  const summary = [
    status.why,
    COPY.row.counts(flow.stepCount, flow.inputCount),
    usage.length > 0 && COPY.row.usedBy(usage.length),
    flow.flags?.allowUnattended && !unattendedFix(flow) && COPY.row.onItsOwn,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <AutomationRow
      tile={
        <IconTile tone="accent">
          <CursorFill size={12} />
        </IconTile>
      }
      name={flow.name}
      summary={summary}
      status={status}
      onOpen={onOpen}
      run={
        activeRun?.flowId === flow.id
          ? { label: COPY.row.stopAria(flow.name), text: COPY.row.stop, onClick: onStop }
          : {
              label: COPY.row.runAria(flow.name),
              text: COPY.row.run,
              onClick: onRun,
              disabled: Boolean(activeRun),
            }
      }
      menu={[
        { label: COPY.menu.edit, icon: <Pencil size={13} />, onSelect: onOpen },
        {
          label: COPY.menu.run,
          icon: <PlayFill size={13} />,
          onSelect: onRun,
          disabled: Boolean(activeRun),
        },
        { label: COPY.menu.duplicate, icon: <FilesFillIcon size={13} />, onSelect: onDuplicate },
        { label: COPY.menu.export, icon: <Download size={13} />, onSelect: onExport },
        { divider: true },
        deleteItem(COPY.menu.remove, onDelete),
      ]}
    />
  );
}
