/**
 * RunFlowParams: the `runFlow` parameter editor inside a routine action card.
 *
 * Shows a flow picker, then a single status line: record one when there are no
 * flows, warn when the referenced flow is missing on this device, and say what
 * the run will be like. A routine you run yourself opens a tab you can watch.
 * Any other trigger runs unattended, so the flow must be set up to run on its
 * own; when it is not, the line says the one thing to fix first.
 *
 * @since 5.4.0
 */
import { ExclamationTriangleFill, CheckCircleFill } from '../../../icons';
import { unattendedFix } from './stepLabels';
import { Select } from '../../ui/Select';
import { TintedChip } from '../../ui/TintedChip';
import { useFlowsStore } from '../../../flows/useFlowsStore';

export function RunFlowParams({ action, trigger, onParamChange, onRecordOne }) {
  const flows = useFlowsStore((s) => s.flows);
  const params = action.params ?? {};
  const flow = flows.find((f) => f.id === params.flowId);

  if (flows.length === 0) {
    return (
      <div className="rt-ap__row fl-action__empty">
        <span className="rt-ap__hint">No flows yet.</span>
        {onRecordOne ? (
          <TintedChip size="sm" onClick={onRecordOne}>
            Record one
          </TintedChip>
        ) : null}
      </div>
    );
  }

  const manual = trigger?.type === 'manual';
  const fix = flow && !manual ? unattendedFix(flow) : '';

  return (
    <div className="rt-ap__stack fl-action">
      <Select
        ariaLabel="Flow to run"
        placeholder="Choose a flow"
        options={flows.map((f) => ({ value: f.id, label: f.name }))}
        value={params.flowId}
        onChange={(v) => onParamChange('flowId', v)}
      />
      {params.flowId && !flow ? (
        <span className="fl-action__warn" role="status">
          <ExclamationTriangleFill size={12} aria-hidden="true" />
          Flow not on this device.
        </span>
      ) : null}
      {fix ? (
        <span className="fl-action__warn" role="status">
          <ExclamationTriangleFill size={12} aria-hidden="true" />
          <span>This flow can&apos;t run on its own yet. {fix}</span>
          {onRecordOne ? (
            <TintedChip size="sm" onClick={onRecordOne}>
              Open Flows
            </TintedChip>
          ) : null}
        </span>
      ) : null}
      {flow && !manual && !fix ? (
        <span className="fl-action__ok" role="status">
          <CheckCircleFill size={12} aria-hidden="true" />
          Ready to run on its own.
        </span>
      ) : null}
      {flow && manual ? (
        <span className="fl-action__ok">
          {flow.needsYou
            ? 'It will ask you for something while it runs.'
            : 'Opens a tab you can watch.'}
        </span>
      ) : null}
    </div>
  );
}
