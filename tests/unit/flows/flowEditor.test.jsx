/**
 * Flow editor: the graph, the Details view, saving and the Run checklist.
 * Storage is mocked; the real schema, tree helpers and components run.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const storage = vi.hoisted(() => ({
  getFlowForEdit: vi.fn(),
  saveFlow: vi.fn(),
}));
vi.mock('../../../app/flows/flowsStorage.js', async () => {
  const schema = await import('../../../app/flows/schema.js');
  class FlowError extends Error {
    constructor(code) {
      super(code);
      this.code = code;
    }
  }
  return { ...storage, FlowError, canRunFlowUnattended: vi.fn(), schemaMarker: schema.MAX_STEPS };
});
const snackbar = vi.hoisted(() => vi.fn());
vi.mock('../../../app/components/ui/Snackbar', () => ({ snackbar }));

import { FlowEditor } from '../../../app/components/settings/flows/FlowEditor';

const ORIGIN = 'https://meroshare.cdsc.com.np';
const T = (name) => ({ sel: [{ k: 'id', v: `#${name}` }], tag: 'input', name });

const steps = () => [
  { id: 's_goto', type: 'goto', url: `${ORIGIN}/`, origin: ORIGIN, label: 'Open meroshare' },
  { id: 's_user', type: 'type', origin: ORIGIN, label: 'Type in "Username"', target: T('Username'), value: 'saroj' },
  { id: 's_pass', type: 'type', origin: ORIGIN, label: 'Type in "Password"', target: T('Password'), input: 'in_pass' },
  { id: 's_go', type: 'click', origin: ORIGIN, label: 'Click "Login"', target: { sel: [{ k: 'text', v: 'Login' }], tag: 'button', name: 'Login' } },
];
const passInput = (extra = {}) => ({
  id: 'in_pass',
  label: 'Password',
  hint: 'MeroShare login',
  kind: 'secret',
  origin: ORIGIN,
  ask: false,
  hasValue: true,
  ...extra,
});

function loaded({ inputs = [passInput()], flowSteps = steps(), flags = {}, name = 'MeroShare' } = {}) {
  storage.getFlowForEdit.mockResolvedValue({
    meta: { id: 'f1', name, flags: { visible: true, allowUnattended: false, waitMs: 10_000, testedAt: null, ...flags } },
    payload: { v: 1, startUrl: `${ORIGIN}/`, steps: flowSteps, inputs },
  });
}

async function open(props = {}) {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(<FlowEditor flowId="f1" onClose={onClose} onSaved={onSaved} {...props} />);
  await screen.findByLabelText('Flow name');
  return { onClose, onSaved };
}

const view = (name) => fireEvent.click(screen.getByRole('radio', { name }));

/** The list above the buttons with what to fix. */
const toFix = () => within(screen.getByRole('list', { name: 'Things to fix' }));

beforeEach(() => {
  storage.getFlowForEdit.mockReset();
  storage.saveFlow.mockReset();
  storage.saveFlow.mockImplementation(async (flow) => ({ id: flow.id, name: flow.name, flags: flow.flags }));
  snackbar.mockClear();
});

describe('FlowEditor graph', () => {
  it('draws Start, numbered steps and Done', async () => {
    loaded();
    await open();
    expect(screen.getByText('Start')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.getByText('Type in "Username"')).toBeInTheDocument();
    expect(screen.getByText('Click "Login"')).toBeInTheDocument();
    // The bound step shows the detail it uses, not a value.
    expect(screen.getByText('Password', { selector: '.fg-chip' })).toBeInTheDocument();
  });

  it('opens a step and edits its typed text', async () => {
    loaded();
    await open();
    fireEvent.click(screen.getByText('Type in "Username"'));
    const field = screen.getByLabelText('Text to type');
    expect(field.value).toBe('saroj');
    fireEvent.input(field, { target: { value: 'saroj.b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(storage.saveFlow).toHaveBeenCalled());
    const saved = storage.saveFlow.mock.calls[0][0];
    expect(saved.steps.find((s) => s.id === 's_user').value).toBe('saroj.b');
  });

  it('adds a wait between steps from the plus menu', async () => {
    loaded();
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Add a step after Type in "Username"' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Wait/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(storage.saveFlow).toHaveBeenCalled());
    const ids = storage.saveFlow.mock.calls[0][0].steps.map((s) => s.type);
    expect(ids).toEqual(['goto', 'type', 'wait', 'type', 'click']);
  });

  it('offers a pause only at the top level', async () => {
    loaded();
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Add a step at the start' }));
    expect(await screen.findByRole('menuitem', { name: /Pause for me/ })).toBeInTheDocument();
  });

  it('removes a step and offers undo', async () => {
    loaded();
    await open();
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove step' })[3]);
    expect(screen.queryByText('Click "Login"')).toBeNull();
    const [, opts] = snackbar.mock.calls[0];
    expect(opts.action).toBe('Undo');
    opts.onAction();
    await screen.findByText('Click "Login"');
  });

  it('wraps selected steps in an If', async () => {
    loaded();
    await open();
    fireEvent.click(screen.getByLabelText('Select Type in "Username"'));
    fireEvent.click(screen.getByLabelText('Select Click "Login"'));
    // Not next to each other, so wrapping is off and the hint says why.
    expect(screen.getByRole('button', { name: 'Run only if' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Select Click "Login"'));
    fireEvent.click(screen.getByRole('button', { name: 'Run only if' }));
    expect(await screen.findByText('Then')).toBeInTheDocument();
    expect(screen.getByText('Otherwise')).toBeInTheDocument();
  });

  it('lists what an If can check by what it is on the page, each thing once', async () => {
    const twice = { ...steps()[3], id: 's_again', label: 'Click "Login" again' };
    loaded({ flowSteps: [...steps(), twice] });
    await open();
    fireEvent.click(screen.getByLabelText('Select Click "Login"'));
    fireEvent.click(screen.getByRole('button', { name: 'Run only if' }));
    fireEvent.click(await screen.findByRole('button', { name: 'What to check' }));
    const names = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(names).toEqual(['Field "Username"', 'Field "Password"', 'Button "Login"']);
  });

  it('still shows what a block points at when no step uses it any more', async () => {
    const block = {
      id: 's_if',
      type: 'if',
      origin: ORIGIN,
      label: '',
      condition: { kind: 'exists', target: { sel: [{ k: 'text', v: 'Accept' }], tag: 'button', name: 'Accept' } },
      then: [steps()[3]],
      else: [],
    };
    loaded({ flowSteps: [steps()[0], block], inputs: [] });
    await open();
    fireEvent.click(screen.getByText('If "Accept" is on the page'));
    expect(screen.getByRole('button', { name: 'What to check' })).toHaveTextContent('Button "Accept"');
  });

  it('marks the step a run failed on', async () => {
    loaded();
    const { container } = render(<div />);
    void container;
    await open({ lastRun: { flowId: 'f1', ok: false, failedAt: 4, reason: 'not_found' } });
    const node = document.querySelector('[data-step-id="s_go"]');
    expect(node.className).toContain('fg-node--bad');
    expect(within(node).getByText('Could not find it on the page')).toBeInTheDocument();
  });
});

describe('FlowEditor details', () => {
  it('never shows a saved hidden value and lets you replace it', async () => {
    loaded();
    await open();
    view('Details');
    expect(screen.getByText(/Saved\. It can.t be shown again/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Value for Password')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    const field = screen.getByLabelText('Value for Password');
    expect(field.type).toBe('password');
    expect(field.value).toBe('');
  });

  it('keeps the saved value when you save without touching it', async () => {
    loaded();
    await open();
    fireEvent.input(screen.getByLabelText('Flow name'), { target: { value: 'MeroShare daily' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(storage.saveFlow).toHaveBeenCalled());
    const saved = storage.saveFlow.mock.calls[0][0].inputs[0];
    expect(saved.value).toBeUndefined();
    expect(saved.hasValue).toBe(true);
  });

  it('sends a new hidden value once and reloads it out of the editor', async () => {
    loaded();
    await open();
    view('Details');
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    fireEvent.input(screen.getByLabelText('Value for Password'), { target: { value: 'n3w-pass' } });
    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    await waitFor(() => expect(storage.saveFlow).toHaveBeenCalled());
    expect(storage.saveFlow.mock.calls[0][0].inputs[0].value).toBe('n3w-pass');
    // After a save the editor reloads, and the stored value is hidden again.
    await waitFor(() => expect(storage.getFlowForEdit).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByLabelText('Value for Password')).toBeNull());
  });

  it('clears a saved hidden value when it is made visible', async () => {
    loaded();
    await open();
    view('Details');
    fireEvent.click(screen.getByRole('radio', { name: 'Visible' }));
    expect(screen.queryByText(/Saved\. It can.t be shown again/)).toBeNull();
    expect(screen.getByLabelText('Value for Password').value).toBe('');
  });

  it('saves nothing when set to ask every time', async () => {
    loaded();
    await open();
    view('Details');
    fireEvent.click(screen.getByRole('switch', { name: 'Ask me every time for Password' }));
    expect(screen.getByText(/You will type this each time/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(storage.saveFlow).toHaveBeenCalled());
    expect(storage.saveFlow.mock.calls[0][0].inputs[0]).toMatchObject({ ask: true, value: '' });
  });

  it('adds a detail and shows it unused', async () => {
    loaded({ inputs: [] , flowSteps: steps().filter((s) => s.id !== 's_pass') });
    await open();
    view('Details');
    expect(screen.getByText('No details yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add a detail' }));
    expect(screen.getByLabelText('Detail name').value).toBe('New detail');
    expect(screen.getByText('Not used by any step yet')).toBeInTheDocument();
  });

  it('will not remove a detail a step still uses', async () => {
    loaded();
    await open();
    view('Details');
    expect(screen.getByText(/Pick another detail there/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('keeps the typed value when its source is picked again', async () => {
    loaded();
    await open();
    fireEvent.click(screen.getByText('Type in "Username"'));
    fireEvent.click(screen.getByRole('button', { name: 'Text comes from' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Type it here' }));

    expect(screen.getByLabelText('Text to type').value).toBe('saroj');
  });

  it('turns a typed value into a bound detail from the step form', async () => {
    loaded({ inputs: [] , flowSteps: steps().filter((s) => s.id !== 's_pass') });
    await open();
    fireEvent.click(screen.getByText('Type in "Username"'));
    fireEvent.click(screen.getByRole('button', { name: 'Text comes from' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Save as a new detail' }));
    // The step now shows the detail instead of a text box.
    expect(screen.queryByLabelText('Text to type')).toBeNull();
    expect(screen.getByText('Username', { selector: '.fg-chip' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(storage.saveFlow).toHaveBeenCalled());
    const saved = storage.saveFlow.mock.calls[0][0];
    const input = saved.inputs.find((i) => i.label === 'Username');
    expect(input.value).toBe('saroj');
    expect(saved.steps.find((s) => s.id === 's_user').input).toBe(input.id);
  });
});

describe('FlowEditor problems and saving', () => {
  it('blocks saving a type step with nothing to type', async () => {
    loaded();
    await open();
    fireEvent.click(screen.getByText('Type in "Username"'));
    fireEvent.input(screen.getByLabelText('Text to type'), { target: { value: '' } });
    expect(toFix().getByText('Step 2 types nothing. Add text or pick a detail.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Test run/ })).toBeDisabled();
  });

  it('flags a detail locked to a different site', async () => {
    loaded({ inputs: [passInput({ origin: 'https://other.example' })] });
    await open();
    expect(toFix().getByText(/is for other\.example, but step 3 runs on meroshare/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('warns about a detail with no value without blocking', async () => {
    loaded({ inputs: [passInput({ hasValue: false })] });
    await open();
    expect(screen.getByText(/has no value yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('takes you to the field that is missing', async () => {
    loaded({ inputs: [passInput({ hasValue: false })] });
    await open();
    fireEvent.click(toFix().getByRole('button', { name: 'Fix' }));
    expect(screen.getByRole('radio', { name: 'Details' })).toHaveAttribute('aria-checked', 'true');
    await waitFor(() => expect(screen.getByLabelText('Value for Password')).toHaveFocus());
  });

  it('opens the step that has to be fixed', async () => {
    loaded({ flowSteps: [...steps().slice(0, 1), { ...steps()[1], value: '' }], inputs: [] });
    await open();
    expect(screen.queryByLabelText('Text to type')).toBeNull();
    fireEvent.click(toFix().getByRole('button', { name: 'Fix' }));
    expect(screen.getByLabelText('Text to type')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { expanded: true })).toHaveFocus());
  });

  it('shows three things to fix and keeps the rest behind a button', async () => {
    const empty = [1, 2, 3, 4, 5].map((n) => ({ ...steps()[1], id: `s_${n}`, value: '' }));
    loaded({ flowSteps: empty, inputs: [] });
    await open();
    expect(toFix().getAllByRole('button', { name: 'Fix' })).toHaveLength(3);
    fireEvent.click(toFix().getByRole('button', { name: 'Show 2 more' }));
    expect(toFix().getAllByRole('button', { name: 'Fix' })).toHaveLength(5);
    expect(toFix().getByRole('button', { name: 'Show fewer' })).toBeInTheDocument();
  });

  it('asks before discarding unsaved changes', async () => {
    loaded();
    const { onClose } = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1); // nothing changed, closes straight away
    onClose.mockClear();
    fireEvent.input(screen.getByLabelText('Flow name'), { target: { value: 'Renamed' } });
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText(/Discard your changes/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks on Escape too, and a second Escape keeps you editing', async () => {
    loaded();
    const { onClose } = await open();
    const name = screen.getByLabelText('Flow name');
    name.focus();
    fireEvent.input(name, { target: { value: 'Renamed' } });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Discard your changes?');
    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(name).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('takes saving as an answer to that question', async () => {
    loaded();
    const { onClose } = await open();
    fireEvent.input(screen.getByLabelText('Flow name'), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    await waitFor(() => expect(storage.saveFlow).toHaveBeenCalled());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows the save error and stays open', async () => {
    loaded();
    storage.saveFlow.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'too_large' }));
    const { onClose } = await open();
    fireEvent.input(screen.getByLabelText('Flow name'), { target: { value: 'Renamed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    // A plain Error is not a FlowError, so the generic message shows.
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save this flow.');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('says so when the flow cannot be opened', async () => {
    storage.getFlowForEdit.mockRejectedValue(new Error('vault'));
    render(<FlowEditor flowId="f1" onClose={() => {}} />);
    expect(await screen.findByText("Can't open this flow")).toBeInTheDocument();
    expect(screen.getByText(/can't be read on this device/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});

describe('FlowEditor run view', () => {
  it('keeps Run on its own off until the flow is tested', async () => {
    loaded();
    await open();
    view('Run');
    expect(screen.getByRole('switch', { name: 'Run on its own' })).toBeDisabled();
    expect(screen.getByText('Not tested with these steps')).toBeInTheDocument();
    expect(screen.getByText('Every detail has a value')).toBeInTheDocument();
    expect(screen.getByText('It never needs you')).toBeInTheDocument();
  });

  it('turns on once tested, ready and nobody to ask, and goes off if the steps change', async () => {
    loaded({ flags: { testedAt: Date.now() } });
    await open();
    view('Run');
    const toggle = screen.getByRole('switch', { name: 'Run on its own' });
    expect(toggle).toBeEnabled();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');

    view('Steps');
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove step' })[3]);
    view('Run');
    expect(screen.getByRole('switch', { name: 'Run on its own' })).toBeDisabled();
    expect(screen.getByText('You changed the steps. Save and test again.')).toBeInTheDocument();
  });

  it('says why a flow that asks you cannot run on its own', async () => {
    loaded({ flags: { testedAt: Date.now() }, inputs: [passInput({ ask: true, hasValue: false })] });
    await open();
    view('Run');
    expect(screen.getByRole('switch', { name: 'Run on its own' })).toBeDisabled();
    expect(screen.getByText('It needs you')).toBeInTheDocument();
    expect(screen.getByText('"Password" is set to ask every time')).toBeInTheDocument();
  });

  it('lists the routines that run it and the last run', async () => {
    loaded();
    await open({
      routines: [{ id: 'r1', name: 'Morning', profile: 'Work', trigger: 'schedule', enabled: true }],
      lastRun: { flowId: 'f1', ok: false, failedAt: 2, reason: 'covered' },
    });
    view('Run');
    expect(screen.getByText('Morning')).toBeInTheDocument();
    expect(screen.getByText('On a schedule, Work')).toBeInTheDocument();
    expect(screen.getByText('Stopped at step 2: Something is covering it')).toBeInTheDocument();
  });

  it('jumps to Routines, but asks about unsaved changes first', async () => {
    loaded();
    const onOpenRoutines = vi.fn();
    const { onClose } = await open({ onOpenRoutines });
    fireEvent.input(screen.getByLabelText('Flow name'), { target: { value: 'Renamed' } });
    view('Run');
    fireEvent.click(screen.getByRole('button', { name: 'Open Routines' }));
    expect(onOpenRoutines).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenRoutines).toHaveBeenCalledTimes(1);
  });
});
