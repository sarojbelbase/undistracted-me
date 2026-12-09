/**
 * RunFlowParams: the `runFlow` parameter editor inside a routine action card.
 *
 * Shows a flow picker, then a single status line: record one when there are no
 * flows, warn when the trigger is not manual and the flow cannot run on its
 * own, or warn when the referenced flow is missing on this device.
 *
 * @since 5.4.0
 */
import { ExclamationTriangleFill } from '../../../icons';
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

  const unattendedWarning =
    trigger?.type !== 'manual' &&
    flow &&
    !(flow.flags?.allowUnattended && flow.flags?.testedAt);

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
      {unattendedWarning ? (
        <span className="fl-action__warn" role="status">
          <ExclamationTriangleFill size={12} aria-hidden="true" />
          This flow can&apos;t run on its own yet. Test it, then turn on Run on its own.
        </span>
      ) : null}
    </div>
  );
}
