/**
 * The dialog that adds an event, a countdown or an occasion.
 *
 * What matters: the kind changes in one tap and nothing typed is lost, an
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

describe('choosing the kind', () => {
  it('takes one tap and keeps the name and the date', () => {
    open({ type: 'event', initialDate: '2026-05-20' });
    type('Asha');
    fireEvent.click(kind('Special day'));
    expect(screen.getByRole('dialog', { name: 'New special day' })).toBeInTheDocument();
    expect(name()).toHaveValue('Asha');
    click('Add special day');
    expect(loadManualBirthdays()).toEqual([
      expect.objectContaining({ name: 'Asha', type: 'birthday', month: 5, day: 20 }),
    ]);
    expect(onClose).toHaveBeenCalled();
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
