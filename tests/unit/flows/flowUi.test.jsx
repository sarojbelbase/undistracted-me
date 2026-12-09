/**
 * Flows UI: status formatting and the routine-action parameter editor.
 *
 * These tests cover the strings a user sees for a flow's last run and the
 * guards inside "Run a flow" (no flows, missing flow, unattended warning).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  flowStatus,
  stepDetail,
  stepLabel,
} from '../../../app/components/settings/flows/stepLabels';
import { RunFlowParams } from '../../../app/components/settings/flows/RunFlowParams';
import { FlowRow } from '../../../app/components/settings/flows/FlowRow';
import { actionSummary } from '../../../app/components/settings/routines/labels';
import { useFlowsStore } from '../../../app/flows/useFlowsStore';

const flow = {
  id: 'flow_1',
  name: 'Morning report',
  stepCount: 4,
  flags: { allowUnattended: false, testedAt: null },
};

beforeEach(() => {
  useFlowsStore.setState({ flows: [], loaded: true, error: false });
});

describe('flowStatus', () => {
  it('shows step progress while a run is active', () => {
    const status = flowStatus({
      flow,
      activeRun: { flowId: 'flow_1', i: 1, total: 4, waiting: false },
    });
    expect(status).toEqual({ text: 'Running 2 of 4', tone: 'accent' });
  });

  it('shows a handoff as needing the user', () => {
    const status = flowStatus({
      flow,
      activeRun: { flowId: 'flow_1', i: 2, total: 4, waiting: true },
    });
    expect(status.text).toBe('Needs you at step 3');
    expect(status.tone).toBe('warn');
  });

  it('reports a failure with the reason and a one-based step', () => {
    const status = flowStatus({
      flow,
      run: { flowId: 'flow_1', ok: false, failedAt: 2, reason: 'covered' },
    });
    expect(status.text).toBe('Failed at step 3 (Something is covering it)');
    expect(status.tone).toBe('danger');
  });

  it('falls back to the last run age, then Never ran', () => {
    expect(flowStatus({ flow, run: { at: 1 }, ageLabel: '2h ago' }).text).toBe('Ran 2h ago');
    expect(flowStatus({ flow }).text).toBe('Never ran');
  });
});

describe('step labels', () => {
  it('prefers a recorded label and formats waits', () => {
    expect(stepLabel({ type: 'click', label: 'Click Search' })).toBe('Click Search');
    expect(stepLabel({ type: 'wait', ms: 5000 })).toBe('Wait 5s');
  });

  it('describes element steps with tag, name and host', () => {
    expect(
      stepDetail({
        type: 'click',
        origin: 'https://example.com',
        target: { tag: 'button', name: 'Search' },
      }),
    ).toBe('button · Search · example.com');
  });

  it('marks a handoff step as something the user types', () => {
    expect(stepDetail({ type: 'handoff' })).toBe('You type this when it runs');
  });
});

describe('RunFlowParams', () => {
  it('offers to record one when there are no flows', () => {
    const onRecordOne = vi.fn();
    render(
      <RunFlowParams
        action={{ type: 'runFlow', params: { flowId: '' } }}
        trigger={{ type: 'manual' }}
        onParamChange={() => {}}
        onRecordOne={onRecordOne}
      />,
    );
    expect(screen.getByText('No flows yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Record one' }));
    expect(onRecordOne).toHaveBeenCalledTimes(1);
  });

  it('warns when the selected flow is not on this device', () => {
    useFlowsStore.setState({ flows: [{ ...flow, id: 'other' }] });
    render(
      <RunFlowParams
        action={{ type: 'runFlow', params: { flowId: 'missing' } }}
        trigger={{ type: 'manual' }}
        onParamChange={() => {}}
      />,
    );
    expect(screen.getByText('Flow not on this device.')).toBeInTheDocument();
  });

  it('warns about unattended runs until a schedule-triggered flow is tested', () => {
    useFlowsStore.setState({ flows: [flow] });
    render(
      <RunFlowParams
        action={{ type: 'runFlow', params: { flowId: 'flow_1' } }}
        trigger={{ type: 'schedule' }}
        onParamChange={() => {}}
      />,
    );
    expect(
      screen.getByText(/This flow can't run on its own yet/),
    ).toBeInTheDocument();
  });

  it('stays quiet for a manual trigger', () => {
    useFlowsStore.setState({ flows: [flow] });
    render(
      <RunFlowParams
        action={{ type: 'runFlow', params: { flowId: 'flow_1' } }}
        trigger={{ type: 'manual' }}
        onParamChange={() => {}}
      />,
    );
    expect(screen.queryByText(/can't run on its own/)).toBeNull();
  });
});

describe('actionSummary runFlow', () => {
  const action = { type: 'runFlow', params: { flowId: 'flow_1' } };

  it('uses the flow name when the flow is on this device', () => {
    expect(actionSummary(action, [flow])).toBe('Run "Morning report"');
  });

  it('falls back when the flow is gone', () => {
    expect(actionSummary(action, [])).toBe('Run a flow');
  });

  it('tolerates a non-array second argument from Array.map', () => {
    expect(actionSummary(action, 2)).toBe('Run a flow');
  });
});

describe('FlowRow', () => {
  it('shows the step count, never-ran status and runs on request', () => {
    const onRun = vi.fn();
    render(
      <FlowRow
        flow={flow}
        run={undefined}
        activeRun={null}
        ageLabel=""
        onOpen={() => {}}
        onRun={onRun}
        onStop={() => {}}
        onDuplicate={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(screen.getByText('4 steps')).toBeInTheDocument();
    expect(screen.getByText('Never ran')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Run Morning report' }));
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it('swaps Run for Stop while this flow is running', () => {
    render(
      <FlowRow
        flow={flow}
        run={undefined}
        activeRun={{ flowId: 'flow_1', waiting: false }}
        ageLabel=""
        onOpen={() => {}}
        onRun={() => {}}
        onStop={() => {}}
        onDuplicate={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: 'Stop Morning report' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Run Morning report' })).toBeNull();
  });
});
