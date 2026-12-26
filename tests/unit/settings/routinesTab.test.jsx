/**
 * Routines tab: the list, the templates and the routine editor.
 *
 * Covers what used to go wrong without a word: a schedule with no days or no
 * time, a tile that cleared the field below it, a website that never matched
 * because it was typed as a full address and an action that was filled in but
 * never reached the list.
 */
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
vi.mock('../../../app/components/ui/Snackbar', () => ({ snackbar: vi.fn() }));

import { RoutinesSection } from '../../../app/components/settings/RoutinesSection';
import { snackbar } from '../../../app/components/ui/Snackbar';
import { useFlowsStore } from '../../../app/flows/useFlowsStore';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';

const notify = { type: 'notify', params: { title: 'Work time', body: '' } };
const routine = (patch = {}) => ({
  id: 'r1',
  name: 'Focus hour',
  enabled: true,
  icon: 'star',
  color: 'Cocoa',
  trigger: { type: 'manual', time: null, days: [] },
  actions: [notify],
  ...patch,
});

let saved;
function Harness({ start, onOpenFlows = () => {} }) {
  const [list, setList] = useState(start);
  const onChange = (next) => {
    saved(next);
    setList(next);
  };
  return <RoutinesSection routines={list} onChange={onChange} isDark={false} onOpenFlows={onOpenFlows} />;
}

const show = (...start) => render(<Harness start={start} />);
const editor = () => within(screen.getByRole('dialog'));
const tile = (name) => editor().getByRole('radio', { name });
const day = (name) => editor().getByRole('button', { name });
const type = (label, value) => fireEvent.change(editor().getByLabelText(label), { target: { value } });
const click = (name) => fireEvent.click(editor().getByRole('button', { name }));
const lastSaved = () => saved.mock.lastCall[0].at(-1);

const openNew = () => fireEvent.click(screen.getByRole('button', { name: 'New routine' }));
const edit = () => fireEvent.click(screen.getByRole('button', { name: /^Focus hour\./ }));

/** The next step fades in, so what it holds is not there at once. */
const next = async (name, first) => {
  click(name);
  await waitFor(() => expect(first()).toBeInTheDocument());
};
const toActions = () => next('Next: Then', () => editor().getByRole('radiogroup', { name: 'What it does' }));
const toName = () => next('Next: Name', () => editor().getByLabelText('Routine name'));
const notification = async (title = 'Stand up') => {
  await toActions();
  fireEvent.click(tile('Send a notification'));
  type('Notification title', title);
};

beforeEach(() => {
  saved = vi.fn();
  useFlowsStore.setState({ flows: [], loaded: true, error: false });
  useProfilesStore.setState({ profiles: [{ id: 'home', name: 'Personal' }], activeId: 'home' });
});

describe('list', () => {
  it('shows one way to start while it is empty', () => {
    show();
    expect(screen.getByText('No routines yet')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'New routine' })).toHaveLength(1);
  });

  it('names a duplicate after its original and leaves that one alone', () => {
    show(routine());
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    const [first, second] = saved.mock.lastCall[0];
    expect(first).toEqual(routine());
    expect(second).toMatchObject({ name: 'Focus hour copy', actions: [notify] });
    expect(second.id).not.toBe('r1');
  });
});

describe('templates', () => {
  it('open as a new routine and are stored on Save, not before', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: /^Start the workday/ }));
    expect(screen.getByRole('dialog', { name: 'New routine' })).toBeInTheDocument();
    expect(tile(/^Schedule/)).toHaveAttribute('aria-checked', 'true');
    click('Cancel');
    expect(saved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^Start the workday/ }));
    click('Add routine');
    expect(lastSaved()).toMatchObject({ name: 'Start the workday', enabled: true });
  });

  it('open on what they still need', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: /^Open my morning tabs/ }));
    expect(editor().getByLabelText('Links')).toHaveValue('');
  });
});

describe('when it runs', () => {
  it('starts a schedule on weekdays at nine, with the picked days pressed', async () => {
    show();
    openNew();
    fireEvent.click(tile(/^Schedule/));
    expect(day('Monday')).toHaveAttribute('aria-pressed', 'true');
    expect(day('Sunday')).toHaveAttribute('aria-pressed', 'false');
    click('Monday');
    expect(day('Monday')).toHaveAttribute('aria-pressed', 'false');
    await notification();
    await toName();
    click('Add routine');
    expect(lastSaved().trigger).toMatchObject({ type: 'schedule', time: '09:00', days: [2, 3, 4, 5] });
  });

  it('warns when a schedule can never run', () => {
    show(routine({ trigger: { type: 'schedule', time: null, days: [3] } }));
    edit();
    expect(editor().getByText('Pick a time')).toBeInTheDocument();
    expect(editor().queryByText('Pick at least one day')).toBeNull();
    click('Wednesday');
    expect(editor().getByText('Pick at least one day')).toBeInTheDocument();
  });

  it('keeps the website when its tile is clicked again and stores only the site', async () => {
    show();
    openNew();
    fireEvent.click(tile(/^Website/));
    type('Website', 'https://github.com/pulls');
    fireEvent.click(tile(/^Website/));
    expect(editor().getByLabelText('Website')).toHaveValue('https://github.com/pulls');
    await notification();
    await toName();
    click('Add routine');
    expect(lastSaved().trigger).toMatchObject({ type: 'app', url: 'github.com' });
  });

  it('moves between the tiles with the arrow keys, as one tab stop', () => {
    show();
    openNew();
    const tiles = within(editor().getByRole('radiogroup', { name: 'When it runs' })).getAllByRole('radio');
    expect(tiles.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);
    fireEvent.keyDown(tiles[0], { key: 'ArrowLeft' });
    expect(tile(/^Website/)).toHaveAttribute('aria-checked', 'true');
    expect(tile(/^Website/)).toHaveFocus();
    fireEvent.keyDown(tile(/^Website/), { key: 'Home' });
    expect(tile(/^Manual/)).toHaveAttribute('aria-checked', 'true');
  });
});

describe('what it does', () => {
  it('puts an action in the list as soon as it is picked', async () => {
    show();
    openNew();
    await notification();
    await toName();
    click('Add routine');
    expect(lastSaved().actions).toEqual([{ type: 'notify', params: { title: 'Stand up', body: '' } }]);
  });

  it('cannot go on while an action has nothing in it', async () => {
    show();
    openNew();
    await toActions();
    expect(editor().getByRole('button', { name: 'Next: Name' })).toBeDisabled();
    fireEvent.click(tile('Open a tab'));
    expect(editor().getByRole('button', { name: 'Next: Name' })).toBeDisabled();
    type('Link', 'https://example.com');
    expect(editor().getByRole('button', { name: 'Next: Name' })).toBeEnabled();
  });

  it('lets a new line be started in the list of addresses', async () => {
    show();
    openNew();
    await toActions();
    fireEvent.click(tile('Open a tab group'));
    // A name would need the tab groups permission, so none is asked for.
    expect(editor().queryByLabelText('Group name')).toBeNull();
    type('Links', 'https://a.example.com\n');
    expect(editor().getByLabelText('Links')).toHaveValue('https://a.example.com\n');
    type('Links', 'https://a.example.com\nhttps://b.example.com');
    await toName();
    click('Add routine');
    expect(lastSaved().actions[0].params.urls).toEqual(['https://a.example.com', 'https://b.example.com']);
  });

  it('moves the focus along: to the first field, then back to the action', async () => {
    show();
    openNew();
    await toActions();
    fireEvent.click(tile('Send a notification'));
    expect(editor().getByLabelText('Notification title')).toHaveFocus();
    type('Notification title', 'Stand up');
    click('All actions');
    expect(editor().getByRole('button', { name: /^Send a notification/ })).toHaveFocus();
    click('Add action');
    expect(tile('Change theme')).toHaveFocus();
  });

  it('does not keep an action that was only looked at', async () => {
    show();
    openNew();
    await toActions();
    fireEvent.click(tile('Open a tab'));
    click('All actions');
    expect(editor().getByRole('radiogroup', { name: 'What it does' })).toBeInTheDocument();
  });

  it('runs the draft on Test, without saving it', async () => {
    show(routine());
    edit();
    click('Test');
    await waitFor(() => expect(snackbar).toHaveBeenCalledWith(expect.stringMatching(/Focus hour|Did not work/)));
    expect(saved).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('the name', () => {
  it('is suggested from what it does and can be typed over', async () => {
    show();
    openNew();
    await notification('Stand up');
    await toName();
    expect(editor().getByLabelText('Routine name')).toHaveValue('Stand up');
    type('Routine name', 'Stretch');
    click('Add routine');
    expect(lastSaved()).toMatchObject({ name: 'Stretch' });
  });
});

describe('switching profile', () => {
  const two = () =>
    useProfilesStore.setState({ profiles: [{ id: 'home', name: 'Personal' }, { id: 'work', name: 'Work' }] });
  const offered = () => editor().queryByRole('radio', { name: 'Switch profile' });

  it('is not offered with only one profile', async () => {
    show();
    openNew();
    await toActions();
    expect(offered()).toBeNull();
  });

  it('starts on the other profile and is not tested: it would leave the page', async () => {
    two();
    show();
    openNew();
    await toActions();
    fireEvent.click(offered());
    expect(editor().getByRole('button', { name: 'Test' })).toBeDisabled();
    await toName();
    click('Add routine');
    expect(lastSaved().actions).toEqual([{ type: 'activateProfile', params: { profileId: 'work' } }]);
  });

  it('is not offered to a routine that runs on arriving', async () => {
    two();
    show();
    openNew();
    fireEvent.click(tile(/^Profile/));
    await toActions();
    expect(offered()).toBeNull();
  });

  it('still shows a stored one with no other profile left', () => {
    show(routine({ actions: [{ type: 'activateProfile', params: { profileId: 'gone' } }] }));
    edit();
    click('All actions');
    expect(editor().getByRole('button', { name: /^Switch profile/ })).toBeInTheDocument();
  });
});

describe('leaving with changes', () => {
  const change = () => fireEvent.click(tile(/^Website/));
  const question = () => screen.queryByRole('alertdialog', { name: 'Discard your changes?' });

  it('closes an untouched routine at once', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'New routine' }));
    click('Cancel');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['Cancel', () => click('Cancel')],
    ['the close button', () => fireEvent.click(editor().getByRole('button', { name: /close/i }))],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
  ])('asks first on %s, and keeps what was typed', (_, leave) => {
    show();
    openNew();
    change();
    leave();
    expect(question()).toBeInTheDocument();

    click('Keep editing');
    expect(question()).toBeNull();
    expect(tile(/^Website/)).toHaveAttribute('aria-checked', 'true');
  });

  it('takes a new icon without saving by itself', async () => {
    show();
    openNew();
    await notification();
    await toName();
    fireEvent.click(tile('Moon'));
    expect(saved).not.toHaveBeenCalled();
    expect(tile('Moon')).toHaveAttribute('aria-checked', 'true');
  });

  it('drops the changes when told to', () => {
    show();
    openNew();
    change();
    click('Cancel');
    click('Discard');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(saved).not.toHaveBeenCalled();
  });

  it('asks before leaving for the Flows tab', async () => {
    const openFlows = vi.fn();
    render(<Harness start={[]} onOpenFlows={openFlows} />);
    openNew();
    await toActions();
    fireEvent.click(tile('Run a flow'));
    click('Record one');
    expect(openFlows).not.toHaveBeenCalled();

    click('Discard');
    expect(openFlows).toHaveBeenCalledTimes(1);
  });
});
