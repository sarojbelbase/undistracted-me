/**
 * The dialog that adds an event, a countdown or an occasion.
 *
 * What matters: the entry point fixes the kind with no picker, an
 * existing item cannot turn into another kind, what is optional never stands in
 * the way of saving and older stored items come back as they were saved.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const store = vi.hoisted(() => ({ addEvent: vi.fn(), updateEvent: vi.fn() }));
vi.mock('../../../app/hooks/useEvents', () => ({
  useEvents: () => [[], store.addEvent, vi.fn(), store.updateEvent],
}));
vi.mock('../../../app/store/useSupportStore', () => ({ triggerSupportNudge: vi.fn() }));

import { UnifiedAddDialog } from '../../../app/components/ui/UnifiedAddDialog';
import { loadCustom, saveCustom } from '../../../app/widgets/countdown/utils';
import { loadManualBirthdays } from '../../../app/utilities/googleContacts';
import { useSettingsStore } from '../../../app/store';

const onClose = vi.fn();
const open = (props) => render(<UnifiedAddDialog onClose={onClose} {...props} />);
const name = () => screen.getByRole('textbox');
const type = (value) => fireEvent.change(name(), { target: { value } });
const kind = (label) => screen.queryByRole('radio', { name: new RegExp(`^${label}`) });
const click = (label) => fireEvent.click(screen.getByRole('button', { name: label }));
const pick = (label) => fireEvent.click(screen.getByRole('radio', { name: label }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-05-10T10:00:00') });
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

describe('the entry point', () => {
  it('has no kind picker: each entry point fixes its kind and the heading names it', () => {
    const entries = [
      ['event', 'New event', 'Event'],
      ['countdown', 'New countdown', 'Countdown'],
      ['occasion', 'New special day', 'Special day'],
    ];
    for (const [type, heading, label] of entries) {
      const { unmount } = open({ type });
      expect(kind(label)).toBeNull();
      expect(screen.getByRole('dialog', { name: heading })).toBeInTheDocument();
      unmount();
    }
  });

  it('is not offered for something that exists', () => {
    open({ type: 'event', initial: { id: 'e1', title: 'Lunch', startDate: '2026-05-11', startTime: '12:30' } });
    expect(kind('Countdown')).toBeNull();
    expect(name()).toHaveValue('Lunch');
  });
});

describe('an event', () => {
  it('needs only a name: it is today, with no end', () => {
    open({ type: 'event' });
    expect(screen.getByRole('button', { name: 'Add event' })).toBeDisabled();
    type('  Stand up ');
    click('Add event');
    expect(store.addEvent).toHaveBeenCalledWith({
      title: 'Stand up', startDate: '2026-05-10', startTime: '', endDate: '', endTime: '',
    });
  });

  it('keeps its length when it moves', async () => {
    open({
      type: 'event',
      initial: { id: 'e1', title: 'Lunch', startDate: '2026-05-11', startTime: '12:30', endDate: '2026-05-11', endTime: '13:30' },
    });
    pick('Today');
    click('Save changes');
    expect(store.updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({
      startDate: '2026-05-10', endDate: '2026-05-10', endTime: '13:30',
    }));
  });

  it('cannot end before it starts', async () => {
    open({
      type: 'event',
      initial: { id: 'e1', title: 'Lunch', startDate: '2026-05-11', startTime: '12:30', endDate: '2026-05-11', endTime: '12:00' },
    });
    click('End time');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('It ends before it starts'));
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });
});

describe('a date written in the name', () => {
  const added = () => store.addEvent.mock.calls.at(-1)[0];
  const save = () => click('Add event');

  it('fills the day and the time, and leaves the name', () => {
    open({ type: 'event' });
    type('Dinner with Maya fri 7pm');
    expect(screen.getByRole('button', { name: 'Keep “fri 7pm” as text' })).toBeInTheDocument();
    save();
    expect(added()).toMatchObject({ title: 'Dinner with Maya', startDate: '2026-05-15', startTime: '19:00' });
  });

  it('keeps the words when asked', () => {
    open({ type: 'event' });
    type('Dinner fri 7pm');
    click('Keep “fri 7pm” as text');
    save();
    expect(added()).toMatchObject({ title: 'Dinner fri 7pm', startDate: '2026-05-10', startTime: '' });
  });

  it('keeps them after a Backspace right behind them, and deletes nothing', () => {
    open({ type: 'event' });
    type('lunch friday');
    name().setSelectionRange(12, 12);
    expect(fireEvent.keyDown(name(), { key: 'Backspace' })).toBe(false);
    expect(name()).toHaveValue('lunch friday');
    expect(screen.queryByRole('button', { name: /as text$/ })).toBeNull();
  });

  it('gives way to a day picked by hand, and keeps the time it said', () => {
    open({ type: 'event' });
    type('lunch friday 1pm');
    pick('Tomorrow');
    expect(name()).toHaveValue('lunch');
    save();
    expect(added()).toMatchObject({ title: 'lunch', startDate: '2026-05-11', startTime: '13:00' });
  });

  it('reads where it ends', () => {
    open({ type: 'event' });
    type('sync tomorrow 2-3pm');
    save();
    expect(added()).toMatchObject({ startDate: '2026-05-11', startTime: '14:00', endDate: '2026-05-11', endTime: '15:00' });
  });

  it('leaves a saved name as it was saved', () => {
    open({ type: 'event', initial: { id: 'e1', title: 'Friday standup', startDate: '2026-05-20', startTime: '' } });
    click('Save changes');
    expect(store.updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ title: 'Friday standup', startDate: '2026-05-20' }));
  });

  it('fills a special day, which has no year', () => {
    open({ type: 'occasion' });
    type('Asha jan 5');
    click('Add special day');
    expect(loadManualBirthdays().at(-1)).toMatchObject({ name: 'Asha', month: 1, day: 5 });
  });

  it('reads nothing when Settings says so', () => {
    const before = useSettingsStore.getState().titleDates;
    useSettingsStore.setState({ titleDates: false });
    open({ type: 'event' });
    type('lunch friday');
    save();
    expect(added()).toMatchObject({ title: 'lunch friday', startDate: '2026-05-10' });
    useSettingsStore.setState({ titleDates: before });
  });
});

describe('a countdown', () => {
  it('is stored with a twin among the events', () => {
    open({ type: 'countdown', initialDate: '2026-06-01' });
    type('Trip');
    click('Add countdown');
    const [saved] = loadCustom();
    expect(saved).toMatchObject({ title: 'Trip', targetDate: '2026-06-01', repeat: 'none', mode: 'countdown' });
    expect(store.addEvent).toHaveBeenCalledWith(expect.objectContaining({ id: saved.id, _fromCountdown: true }));
  });

  it('counts up from a date that has passed, unless it repeats', async () => {
    open({ type: 'countdown', initialDate: '2026-05-01' });
    type('No sugar');
    expect(screen.getByText(/^Counts up, 9 days so far/)).toBeInTheDocument();
    click('Repeat');
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Monthly' })).toBeInTheDocument());
    pick('Monthly');
    expect(screen.getByText(/^Counts down/)).toBeInTheDocument();
    pick('Once');
    click('Add countdown');
    expect(loadCustom()[0].mode).toBe('since');
  });

  it('replaces the one it edits', () => {
    const cd = { id: 'c1', title: 'Trip', targetDate: '2026-06-01', targetTime: '', repeat: 'none', mode: 'countdown' };
    saveCustom([cd, { ...cd, id: 'c2', title: 'Exam' }]);
    open({ type: 'countdown', initial: cd });
    type('Trip to Pokhara');
    click('Save changes');
    expect(loadCustom().map((c) => c.title)).toEqual(['Trip to Pokhara', 'Exam']);
    expect(store.updateEvent).toHaveBeenCalledWith('c1', expect.objectContaining({ title: 'Trip to Pokhara' }));
  });
});

describe('an occasion', () => {
  it('asks for the date before it can be saved', () => {
    open({ type: 'occasion' });
    type('Asha');
    expect(screen.getByRole('button', { name: 'Add special day' })).toBeDisabled();
  });

  it('asks whose it is, in the words of its kind', () => {
    open({ type: 'occasion', initial: { id: 'm1', name: 'Mom and Dad', type: 'anniversary', month: 2, day: 29 } });
    expect(screen.getByRole('textbox', { name: 'Whose anniversary' })).toHaveValue('Mom and Dad');
    pick('Birthday');
    expect(screen.getByRole('textbox', { name: 'Whose birthday' })).toBeInTheDocument();
  });
});

describe('leaving', () => {
  it('asks first once something was typed', () => {
    open({ type: 'event' });
    type('Lunch');
    click('Cancel');
    expect(onClose).not.toHaveBeenCalled();
    click('Discard');
    expect(onClose).toHaveBeenCalled();
  });
});
