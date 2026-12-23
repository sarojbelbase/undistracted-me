/**
 * Flows tab: empty state, list with routine usage, and the delete notice.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const snackbar = vi.hoisted(() => vi.fn());
vi.mock('../../../app/components/ui/Snackbar', () => ({ snackbar }));

import { FlowsTab } from '../../../app/components/settings/flows/FlowsTab';
import { Flows } from '../../../app/components/settings/Flows';
import { useFlowsStore } from '../../../app/flows/useFlowsStore';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';

const flow = (id, name, extra = {}) => ({
  id,
  name,
  stepCount: 3,
  inputCount: 0,
  flags: { allowUnattended: false, testedAt: null },
  ...extra,
});

function setStore(patch) {
  useFlowsStore.setState({
    loaded: true,
    error: false,
    flows: [],
    runs: {},
    activeRun: null,
    draft: null,
    openRequested: null,
    load: vi.fn(async () => {}),
    refresh: vi.fn(async () => {}),
    ...patch,
  });
}

beforeEach(() => {
  snackbar.mockClear();
  setStore({});
});

describe('FlowsTab', () => {
  it('explains how flows work when there are none', () => {
    render(<FlowsTab usage={{}} onOpenRoutines={() => {}} />);
    expect(screen.getByText('No flows yet')).toBeInTheDocument();
    const how = screen.getByRole('list', { name: 'How flows work' });
    expect(how.textContent).toContain('Record');
    expect(how.textContent).toContain('Add details');
    expect(how.textContent).toContain('Use it');
  });

  it('jumps to Routines from the empty state', () => {
    const onOpenRoutines = vi.fn();
    render(<FlowsTab usage={{}} onOpenRoutines={onOpenRoutines} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Routines' }));
    expect(onOpenRoutines).toHaveBeenCalledTimes(1);
  });

  it('no longer says passwords are never saved', () => {
    render(<FlowsTab usage={{}} />);
    expect(screen.queryByText(/never saved/i)).toBeNull();
    expect(screen.getByText(/Hidden details can.t be shown again/)).toBeInTheDocument();
  });

  it('shows each flow with the routines that use it', () => {
    setStore({ flows: [flow('f1', 'MeroShare', { inputCount: 3 }), flow('f2', 'Report')] });
    render(<FlowsTab usage={{ f1: [{ id: 'r1', name: 'Morning' }] }} />);
    expect(screen.getByText('3 steps, 3 details')).toBeInTheDocument();
    expect(screen.getByText('In 1 routine')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('tells you which routines are left pointing at a deleted flow', async () => {
    const deleteFlow = vi.fn(async () => {});
    setStore({ flows: [flow('f1', 'MeroShare')], deleteFlow });
    render(<FlowsTab usage={{ f1: [{ id: 'r1' }, { id: 'r2' }] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const del = await screen.findByRole('menuitem', { name: /Delete/ });
    fireEvent.click(del); // arm the confirm
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete|Sure|confirm/i }));
    await waitFor(() => expect(deleteFlow).toHaveBeenCalledWith('f1'));
    await waitFor(() =>
      expect(snackbar).toHaveBeenCalledWith('Deleted MeroShare. 2 routines still point at it.'),
    );
  });

  it('says nothing extra when no routine used the deleted flow', async () => {
    const deleteFlow = vi.fn(async () => {});
    setStore({ flows: [flow('f1', 'Report')], deleteFlow });
    render(<FlowsTab usage={{}} />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete|Sure|confirm/i }));
    await waitFor(() => expect(deleteFlow).toHaveBeenCalledWith('f1'));
    expect(snackbar).not.toHaveBeenCalled();
  });
});

describe('Flows tab wrapper', () => {
  it('derives the usage map from the profiles store', () => {
    setStore({ flows: [flow('f1', 'MeroShare')] });
    const profiles = [
      {
        id: 'p1',
        name: 'Work',
        routines: [
          { id: 'r1', name: 'Morning', enabled: true, trigger: { type: 'manual' }, actions: [{ type: 'runFlow', params: { flowId: 'f1' } }] },
        ],
      },
    ];
    useProfilesStore.setState({ profiles });
    render(<Flows />);
    expect(screen.getByText('In 1 routine')).toBeInTheDocument();
  });
});

describe('FlowsTab sharing', () => {
  it('shows what the person must enter before adding an imported flow', async () => {
    const { container } = render(<FlowsTab usage={{}} />);
    const doc = {
      format: 'undistracted-flow',
      version: 1,
      name: 'Broker login',
      startUrl: 'https://broker.example.com/login',
      steps: [{ type: 'goto', url: 'https://broker.example.com/login' }],
      inputs: [{ id: 'in_aaaaaa', label: 'Password', kind: 'secret', origin: 'https://broker.example.com' }],
    };
    const file = new File([JSON.stringify(doc)], 'a.flow.json', { type: 'application/json' });
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Import a flow' })).toBeInTheDocument());
    expect(screen.getByRole('list', { name: 'Details you need to enter' }).textContent).toContain('Password');
    expect(screen.getByRole('button', { name: 'Add flow' })).toBeInTheDocument();
  });

  it('tells the person when a file is not a shared flow', async () => {
    const { container } = render(<FlowsTab usage={{}} />);
    const file = new File(['{"hello":1}'], 'x.json', { type: 'application/json' });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
    await waitFor(() => expect(snackbar).toHaveBeenCalledWith('This is not a shared flow file.'));
  });
});
