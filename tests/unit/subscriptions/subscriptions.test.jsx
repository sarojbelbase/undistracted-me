import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import dayjs from 'dayjs';

import { AddSubscription } from '../../../app/widgets/subscriptions/AddSubscription';
import { ExpandedView } from '../../../app/widgets/subscriptions/Expanded/ExpandedView';
import { Settings } from '../../../app/widgets/subscriptions/Settings';
import { clearAll, getPrefs, getSnapshot, saveSub, whenHydrated } from '../../../app/widgets/subscriptions/subscriptionsStore';

const day = (n) => dayjs().add(n, 'day').format('YYYY-MM-DD');
const sub = (id, over) => ({ id, presetId: null, name: id, amount: 10, currency: 'USD', cycle: 'monthly', startDate: day(5), paused: false, ...over });
const typeInto = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const button = (name) => screen.getByRole('button', { name });

beforeEach(async () => { await whenHydrated(); act(() => clearAll()); });
afterEach(cleanup);

describe('AddSubscription', () => {
  it('adds a popular one in two steps', async () => {
    const onSave = vi.fn();
    render(<AddSubscription currencies={['NPR']} onSave={onSave} onClose={vi.fn()} />);
    expect(button('Next: Cost').disabled).toBe(true);
    fireEvent.click(button('Netflix'));
    expect(screen.getByLabelText('Name').value).toBe('Netflix');
    fireEvent.click(button('Next: Cost'));
    await screen.findByLabelText('Price');
    typeInto('Price', '1200');
    fireEvent.click(screen.getByRole('radio', { name: 'Yearly' }));
    expect(screen.getByText('Tomorrow, then every year')).toBeTruthy();
    fireEvent.click(button('Add subscription'));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      presetId: 'netflix', name: 'Netflix', amount: 1200, currency: 'NPR', cycle: 'yearly', startDate: day(1), paused: false,
    }));
  });

  it('has no typed or native date field', () => {
    render(<AddSubscription initial={{ ...sub('Gym'), nextDate: day(5) }} onSave={vi.fn()} onClose={vi.fn()} />);
    expect(document.querySelector('input[type="date"]')).toBeNull();
    expect(screen.getByRole('group', { name: 'Next bill' })).toBeTruthy();
  });

  it('keeps the first bill date, the pause and anything else it does not show', () => {
    const onSave = vi.fn();
    const old = sub('Gym', { startDate: '2020-01-31', paused: true, extra: 'kept' });
    render(<AddSubscription initial={{ ...old, nextDate: day(5) }} onSave={onSave} onClose={vi.fn()} />);
    typeInto('Price', '12.5');
    fireEvent.click(button('Save changes'));
    expect(onSave).toHaveBeenCalledWith({ ...old, amount: 12.5 });
  });

  it('shows five currencies, then all of them', () => {
    render(<AddSubscription initial={{ ...sub('Gym'), nextDate: day(5) }} currencies={['JPY']} onSave={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(button('Currency'));
    expect(screen.getAllByRole('option').map((o) => o.textContent.slice(0, 3))).toEqual(['JPY', 'USD', 'NPR', 'INR', 'EUR']);
    fireEvent.click(button('Show all'));
    expect(screen.getAllByRole('option').length).toBeGreaterThan(40);
  });
});

describe('Subscriptions page', () => {
  const open = (items, props) => {
    act(() => items.forEach(saveSub));
    render(<ExpandedView onClose={vi.fn()} onAdd={vi.fn()} onEdit={vi.fn()} {...props} />);
  };

  it('says what it costs a month and a year, and never adds two currencies', () => {
    open([sub('a'), sub('b', { amount: 120, cycle: 'yearly' }), sub('c', { amount: 2500, currency: 'NPR' }), sub('d', { amount: 99, paused: true })]);
    const usd = screen.getByRole('heading', { name: 'USD a month' }).parentElement;
    expect(within(usd).getByText('$20')).toBeTruthy();
    expect(within(usd).getByText('$240 a year')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'NPR a month' }).parentElement.textContent).toMatch(/Rs\s2,500/);
  });

  it('shows the next bill as a plain date and a yearly price per month too', () => {
    open([sub('Domain', { amount: 14, cycle: 'yearly', startDate: day(1) })]);
    const row = screen.getByRole('row', { name: /Domain/ });
    expect(row.textContent).toContain('Tomorrow');
    expect(row.textContent).toContain(dayjs().add(1, 'day').format('ddd, D MMM'));
    expect(row.textContent).toContain('$14 a year');
    expect(row.textContent).toContain('$1.17 a month');
  });

  it('shows five and then all, with the search only for a long list', () => {
    open(['a', 'b', 'c', 'd', 'e'].map((id) => sub(id)));
    expect(screen.queryByLabelText('Search subscriptions')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
    act(() => { saveSub(sub('f')); saveSub(sub('g')); });
    const bodyRows = () => document.querySelectorAll('.sub-line').length;
    expect(bodyRows()).toBe(5);
    typeInto('Search subscriptions', 'G'); // looks through all of them
    expect(bodyRows()).toBe(1);
    typeInto('Search subscriptions', '');
    fireEvent.click(button('Show all 7'));
    expect(bodyRows()).toBe(7);
    expect(document.activeElement.textContent).toBe('f');
  });

  it('shows five currencies and then all', () => {
    open(['USD', 'NPR', 'EUR', 'GBP', 'INR', 'JPY'].map((c) => sub(c, { currency: c })));
    expect(screen.getAllByRole('heading', { name: /^[A-Z]{3} a month$/ })).toHaveLength(5);
    fireEvent.click(button('Show all 6 currencies'));
    expect(screen.getAllByRole('heading', { name: /^[A-Z]{3} a month$/ })).toHaveLength(6);
  });

  it('pauses and starts again from the row', () => {
    open([sub('Gym')]);
    fireEvent.click(button('More actions'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Pause' }));
    expect(getSnapshot().items).toEqual([sub('Gym', { paused: true })]);
    expect(screen.getByText('Everything is paused, so there is nothing to pay')).toBeTruthy();
    fireEvent.click(button('More actions'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Resume' }));
    expect(getSnapshot().items).toEqual([sub('Gym')]);
  });
});

describe('Subscriptions settings', () => {
  it('only asks what the smallest size shows', () => {
    render(<Settings />);
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Total', 'Next bill']);
    fireEvent.click(screen.getByRole('radio', { name: 'Next bill' }));
    expect(getPrefs().showMonthlyTotal).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: 'Total' }));
    expect(getPrefs().showMonthlyTotal).toBe(true);
  });
});
