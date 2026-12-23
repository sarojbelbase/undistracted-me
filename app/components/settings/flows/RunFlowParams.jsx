/**
 * RunFlowParams: the fields of a routine's "Run a flow" action.
 *
 * The flow to run and one line under it about what the run will be like. A
 * routine you start yourself opens a tab you can watch. Any other trigger runs
 * it while you are away, so the flow has to be set up to run on its own: when it
 * is not, the line says the one thing to do first.
 *
 * @since 5.4.0
 */
import { Button } from '../../ui/Button';
import { Select } from '../../ui/Select';
import { SettingsField } from '../../ui/SettingsSection';
import { useFlowsStore } from '../../../flows/useFlowsStore';
import { FieldNote } from '../routines/FieldNote';
import { Notice } from '../../ui/Notice';
import { FLOWS_COPY } from './copy';
import { unattendedFix } from './stepLabels';

const COPY = FLOWS_COPY.runFlow;

export function RunFlowParams({ action, trigger, onParamChange, onRecordOne }) {
  const flows = useFlowsStore((s) => s.flows);
  const { flowId } = action.params ?? {};
  const flow = flows.find((f) => f.id === flowId);
  const manual = trigger?.type === 'manual';
  const fix = flow && !manual ? unattendedFix(flow) : '';

  const jump = (label) =>
    onRecordOne ? (
      <Button variant="soft" size="sm" onClick={onRecordOne}>
        {label}
      </Button>
    ) : null;

  if (flows.length === 0) return <Notice action={jump(COPY.record)}>{COPY.none}</Notice>;

  return (
    <SettingsField label={COPY.flowId.label}>
      <Select
        ariaLabel={COPY.flowId.aria}
        placeholder={COPY.flowId.placeholder}
        options={flows.map((f) => ({ value: f.id, label: f.name }))}
        value={flowId}
        onChange={(id) => onParamChange('flowId', id)}
      />
      {flowId && !flow ? <FieldNote tone="warn">{COPY.gone}</FieldNote> : null}
      {fix ? (
        <Notice tone="warn" role="status" action={jump(COPY.open)}>
          {COPY.notReady(fix)}
        </Notice>
      ) : null}
      {flow && !manual && !fix ? <FieldNote tone="ok">{COPY.ready}</FieldNote> : null}
      {flow && manual ? <FieldNote>{flow.needsYou ? COPY.asks : COPY.watch}</FieldNote> : null}
    </SettingsField>
  );
}
