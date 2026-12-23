/**
 * Routines tab: the list, the templates and the routine editor.
 *
 * Covers what used to go wrong without a word: a schedule with no days or no
 * time, a tile that cleared the field below it, a website that never matched
 * because it was typed as a full address and an action that was filled in but
 * not added before Save.
 */
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { RoutinesSection } from '../../../app/components/settings/RoutinesSection';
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

const openNew = () => {
  fireEvent.click(screen.getByRole('button', { name: 'New routine' }));
  type('Routine name', 'Test');
};

beforeEach(() => {
  saved = vi.fn();
  useFlowsStore.setState({ flows: [], loaded: true, error: false });
  useProfilesStore.setState({ profiles: [{ id: 'home', name: 'Lotus' }], activeId: 'home' });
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
    expect(editor().getByLabelText('Routine name')).toHaveValue('Start the workday');
    click('Cancel');
    expect(saved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^Start the workday/ }));
    click('Save');
    expect(lastSaved()).toMatchObject({ name: 'Start the workday', enabled: true });
  });
});

describe('when it runs', () => {
  it('starts a schedule on weekdays at nine, with the picked days pressed', () => {
    show();
    openNew();
    fireEvent.click(tile(/^Schedule/));
    expect(day('Monday')).toHaveAttribute('aria-pressed', 'true');
    expect(day('Sunday')).toHaveAttribute('aria-pressed', 'false');
    click('Monday');
    expect(day('Monday')).toHaveAttribute('aria-pressed', 'false');
    click('Save');
    expect(lastSaved().trigger).toMatchObject({ type: 'schedule', time: '09:00', days: [2, 3, 4, 5] });
  });

  it('warns when a schedule can never run', () => {
    show(routine({ trigger: { type: 'schedule', time: null, days: [3] } }));
    fireEvent.click(screen.getByRole('button', { name: /^Focus hour\./ }));
    expect(editor().getByText('Pick a time')).toBeInTheDocument();
    expect(editor().queryByText('Pick at least one day')).toBeNull();
    click('Wednesday');
    expect(editor().getByText('Pick at least one day')).toBeInTheDocument();
  });

  it('keeps the website when its tile is clicked again and stores only the site', () => {
    show();
    openNew();
    fireEvent.click(tile(/^Website/));
    type('Website', 'https://github.com/pulls');
    fireEvent.click(tile(/^Website/));
    expect(editor().getByLabelText('Website')).toHaveValue('https://github.com/pulls');
    click('Save');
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
  it('saves an action that was filled in but not added', () => {
    show();
    openNew();
    fireEvent.click(tile('Send a notification'));
    type('Notification title', 'Stand up');
    click('Save');
    expect(lastSaved().actions).toEqual([{ type: 'notify', params: { title: 'Stand up', body: '' } }]);
  });

  it('lets a new line be started in the list of addresses', () => {
    show();
    openNew();
    fireEvent.click(tile('Open a tab group'));
    type('Links', 'https://a.example.com\n');
    expect(editor().getByLabelText('Links')).toHaveValue('https://a.example.com\n');
    type('Links', 'https://a.example.com\nhttps://b.example.com');
    click('Save');
    expect(lastSaved().actions[0].params.urls).toEqual(['https://a.example.com', 'https://b.example.com']);
  });

  it('returns focus to "Add action" once an action is added', () => {
    show();
    openNew();
    fireEvent.click(tile('Send a notification'));
    click('Add');
    expect(editor().getByRole('button', { name: 'Add action' })).toHaveFocus();
    expect(editor().getByRole('button', { name: /^Send a notification/ })).toBeInTheDocument();
  });
});

describe('switching profile', () => {
  const two = () =>
    useProfilesStore.setState({ profiles: [{ id: 'home', name: 'Lotus' }, { id: 'work', name: 'Work' }] });
  const offered = () => editor().queryByRole('radio', { name: 'Switch profile' });

  it('is not offered with only one profile', () => {
    show();
    openNew();
    expect(offered()).toBeNull();
  });

  it('starts on the other profile', () => {
    two();
    show();
    openNew();
    fireEvent.click(offered());
    click('Save');
    expect(lastSaved().actions).toEqual([{ type: 'activateProfile', params: { profileId: 'work' } }]);
  });

  it('is not offered to a routine that runs on arriving', () => {
    two();
    show();
    openNew();
    fireEvent.click(tile(/^Profile/));
    expect(offered()).toBeNull();
  });

  it('still shows a stored one with no other profile left', () => {
    show(routine({ actions: [{ type: 'activateProfile', params: { profileId: 'gone' } }] }));
    fireEvent.click(screen.getByRole('button', { name: /^Focus hour\./ }));
    expect(editor().getByRole('button', { name: /^Switch profile/ })).toBeInTheDocument();
  });
});

describe('leaving with changes', () => {
  const name = () => editor().getByLabelText('Routine name');
  const rename = () => type('Routine name', 'Morning');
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
    rename();
    leave();
    expect(question()).toBeInTheDocument();

    click('Keep editing');
    expect(question()).toBeNull();
    expect(name().value).toBe('Morning');
  });

  it('drops the changes when told to', () => {
    show();
    openNew();
    rename();
    click('Cancel');
    click('Discard');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(saved).not.toHaveBeenCalled();
  });

  it('asks before leaving for the Flows tab', () => {
    const openFlows = vi.fn();
    render(<Harness start={[]} onOpenFlows={openFlows} />);
    openNew();
    rename();
    fireEvent.click(tile('Run a flow'));
    click('Record one');
    expect(openFlows).not.toHaveBeenCalled();

    click('Discard');
    expect(openFlows).toHaveBeenCalledTimes(1);
  });
});
