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

describe('flowStatus details', () => {
  it('asks for details before it shows the last run', () => {
    const status = flowStatus({
      flow: { ...flow, inputsReady: false },
      run: { ok: false, failedAt: 1, reason: 'not_found' },
      activeRun: null,
      ageLabel: '',
    });
    expect(status).toEqual({ text: 'Add your details', tone: 'warn' });
  });

  it('still shows progress first while it runs', () => {
    const status = flowStatus({
      flow: { ...flow, inputsReady: false },
      run: undefined,
      activeRun: { flowId: 'flow_1', i: 0, waiting: false },
      ageLabel: '',
    });
    expect(status.tone).toBe('accent');
  });
});

describe('flowStatus', () => {
  it('shows step progress while a run is active', () => {
    const status = flowStatus({
      flow,
      activeRun: { flowId: 'flow_1', i: 2, total: 4, waiting: false },
    });
    expect(status).toEqual({ text: 'Running 2 of 4', tone: 'accent' });
  });

  it('shows a handoff as needing the user', () => {
    const status = flowStatus({
      flow,
      activeRun: { flowId: 'flow_1', i: 3, total: 4, waiting: true },
    });
    expect(status.text).toBe('Needs you at step 3');
    expect(status.tone).toBe('warn');
  });

  it('reports a failure with the reason and the step the runner counted', () => {
    const status = flowStatus({
      flow,
      run: { flowId: 'flow_1', ok: false, failedAt: 3, reason: 'covered' },
    });
    expect(status.text).toBe('Stopped at step 3');
    expect(status.why).toBe('Something is covering it');
    expect(status.tone).toBe('danger');
  });

  it('never shows step 0 or a step past the last one', () => {
    expect(flowStatus({ flow, run: { ok: false, failedAt: 0, reason: 'stopped' } })).toMatchObject({
      text: 'Stopped at step 1',
      why: 'It was stopped',
    });
    expect(
      flowStatus({ flow, activeRun: { flowId: 'flow_1', i: 9, total: 4, waiting: false } }).text,
    ).toBe('Running 4 of 4');
    expect(
      flowStatus({ flow, activeRun: { flowId: 'flow_1', i: 0, total: 4, waiting: false } }).text,
    ).toBe('Running 1 of 4');
  });

  it('falls back to the last run age, then Never ran', () => {
    expect(flowStatus({ flow, run: { at: 1 }, ageLabel: '2h ago' }).text).toBe('Ran 2h ago');
    expect(flowStatus({ flow }).text).toBe('Never ran');
  });

  it('says it stopped when it does not know the reason', () => {
    for (const reason of ['a_code_from_later', undefined]) {
      expect(flowStatus({ flow, run: { ok: false, failedAt: 2, reason } }).why).toBe('It stopped');
    }
  });
});

describe('step labels', () => {
  it('prefers a recorded label and formats waits', () => {
    expect(stepLabel({ type: 'click', label: 'Click Search' })).toBe('Click Search');
    expect(stepLabel({ type: 'wait', ms: 5000 })).toBe('Wait 5 seconds');
    expect(stepLabel({ type: 'wait', ms: 1000 })).toBe('Wait 1 second');
  });

  it('names element steps by what they do and says where', () => {
    const step = { type: 'click', origin: 'https://example.com', target: { tag: 'button', name: 'Search' } };
    expect(stepLabel(step)).toBe('Click "Search"');
    expect(stepDetail(step)).toBe('Button on example.com');
  });

  it('says which page a step opens, without the private part of the address', () => {
    const open = (url) => ({ type: 'goto', origin: 'https://example.com', url });
    expect(stepLabel(open('https://example.com/reports?token=abc'))).toBe('Open example.com');
    expect(stepDetail(open('https://example.com/reports?token=abc'))).toBe('example.com/reports');
    // Nothing to add when the name has it already.
    expect(stepDetail(open('https://example.com/'))).toBe('');
  });

  it('marks a handoff step as something the user does', () => {
    expect(stepLabel({ type: 'handoff' })).toBe('Your turn');
    expect(stepDetail({ type: 'handoff' })).toBe('It waits for you here');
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
    expect(screen.getByText('No flows yet')).toBeInTheDocument();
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
    expect(screen.getByText('This flow is not on this device')).toBeInTheDocument();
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

  it('keeps Stop while the flow waits for you', () => {
    const onStop = vi.fn();
    render(
      <FlowRow
        flow={flow}
        activeRun={{ flowId: 'flow_1', i: 2, waiting: true }}
        onOpen={() => {}}
        onRun={() => {}}
        onStop={onStop}
        onDuplicate={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(screen.getByText('Needs you at step 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stop Morning report' }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('starts the line under the name with why the last run failed', () => {
    render(
      <FlowRow
        flow={flow}
        run={{ ok: false, failedAt: 3, reason: 'covered' }}
        activeRun={null}
        onOpen={() => {}}
        onRun={() => {}}
        onStop={() => {}}
        onDuplicate={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(screen.getByText('Stopped at step 3')).toBeInTheDocument();
    expect(screen.getByText('Something is covering it. 4 steps')).toBeInTheDocument();
  });
});


describe('RunFlowParams readiness', () => {
  const render1 = (flowOverrides, trigger = { type: 'schedule' }, onRecordOne) => {
    useFlowsStore.setState({ flows: [{ ...flow, ...flowOverrides }] });
    render(
      <RunFlowParams
        action={{ type: 'runFlow', params: { flowId: 'flow_1' } }}
        trigger={trigger}
        onParamChange={() => {}}
        onRecordOne={onRecordOne}
      />,
    );
  };

  it('says the missing details come first', () => {
    render1({ inputsReady: false, flags: { allowUnattended: true, testedAt: 1 } });
    expect(screen.getByText(/Add the missing details/)).toBeInTheDocument();
  });

  it('says a flow that asks you cannot run on its own', () => {
    render1({ needsYou: true, flags: { allowUnattended: true, testedAt: 1 } });
    expect(screen.getByText(/needs you there/)).toBeInTheDocument();
  });

  it('asks for the switch when the flow is tested but off', () => {
    render1({ flags: { allowUnattended: false, testedAt: 1 } });
    expect(screen.getByText(/Turn on “Run on its own” in the flow/)).toBeInTheDocument();
  });

  it('shows ready when everything is in place', () => {
    render1({ flags: { allowUnattended: true, testedAt: 1 } });
    expect(screen.getByText('Ready to run on its own')).toBeInTheDocument();
    expect(screen.queryByText(/can't run on its own/)).toBeNull();
  });

  it('offers a way to the Flows tab from the warning', () => {
    const onOpen = vi.fn();
    render1({}, { type: 'schedule' }, onOpen);
    fireEvent.click(screen.getByRole('button', { name: 'Open Flows' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('tells a manual run it will open a tab you can watch', () => {
    render1({}, { type: 'manual' });
    expect(screen.getByText('Opens a tab you can watch')).toBeInTheDocument();
  });
});

describe('FlowRow details and usage', () => {
  const rowProps = {
    run: undefined,
    activeRun: null,
    ageLabel: '',
    onOpen: () => {},
    onRun: () => {},
    onStop: () => {},
    onDuplicate: () => {},
    onDelete: () => {},
  };

  it('shows the detail count and how many routines use the flow', () => {
    render(
      <FlowRow
        {...rowProps}
        flow={{ ...flow, inputCount: 2 }}
        usage={[{ id: 'r1', name: 'Morning' }, { id: 'r2', name: 'Evening' }]}
      />,
    );
    expect(screen.getByText('4 steps, 2 details. Used by 2 routines')).toBeInTheDocument();
  });

  it('uses the singular for one detail and one routine', () => {
    render(<FlowRow {...rowProps} flow={{ ...flow, inputCount: 1 }} usage={[{ id: 'r1', name: 'Morning' }]} />);
    expect(screen.getByText('4 steps, 1 detail. Used by 1 routine')).toBeInTheDocument();
  });

  it('only says it runs on its own when nothing is in the way', () => {
    const { rerender } = render(
      <FlowRow {...rowProps} flow={{ ...flow, flags: { allowUnattended: true, testedAt: 1 } }} />,
    );
    expect(screen.getByText('4 steps. Runs on its own')).toBeInTheDocument();
    rerender(
      <FlowRow
        {...rowProps}
        flow={{ ...flow, inputsReady: false, flags: { allowUnattended: true, testedAt: 1 } }}
      />,
    );
    expect(screen.queryByText(/Runs on its own/)).toBeNull();
  });
});
