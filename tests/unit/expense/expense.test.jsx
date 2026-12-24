import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import dayjs from 'dayjs';

const settings = vi.hoisted(() => ({ value: {}, update: null }));
vi.mock('../../../app/widgets/useWidgetSettings', () => ({
  useWidgetSettings: (id, defaults) => [{ ...defaults, ...settings.value }, settings.update],
}));

import { AddExpenseModal } from '../../../app/widgets/expense/AddExpenseModal';
import { ExpenseSettings } from '../../../app/widgets/expense/Settings';
import { useExpenses } from '../../../app/widgets/expense/useExpenses';

const day = (n) => dayjs().add(n, 'day').format('YYYY-MM-DD');
const button = (name) => screen.getByRole('button', { name });
const typeInto = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const saved = () => JSON.parse(localStorage.getItem('expense_data_x'));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('expense_migrated_x', '1');
  settings.value = {};
  settings.update = vi.fn();
});
afterEach(cleanup);

describe('AddExpenseModal', () => {
  it('needs only an amount', () => {
    const onAdd = vi.fn();
    render(<AddExpenseModal currency="USD" onAdd={onAdd} onClose={vi.fn()} />);
    expect(button('Add expense').disabled).toBe(true);
    typeInto('Amount', '12.5');
    fireEvent.click(button('Groceries'));
    fireEvent.click(button('Add expense'));
    expect(onAdd).toHaveBeenCalledWith({ amount: 12.5, category: 'groceries', note: '', date: day(0) });
  });

  it('edits in the currency the expense was saved in', () => {
    const onAdd = vi.fn();
    const old = { id: 'e1', amount: 9, currency: 'EUR', category: 'gifts', note: 'Card', createdAt: dayjs().subtract(3, 'day').valueOf() };
    render(<AddExpenseModal currency="USD" editing={old} onAdd={onAdd} onClose={vi.fn()} />);
    expect(screen.getByText('€')).toBeTruthy();
    expect(screen.queryByText('$')).toBeNull();
    typeInto('Note', '');
    fireEvent.click(button('Save changes'));
    expect(onAdd).toHaveBeenCalledWith({ id: 'e1', amount: 9, category: 'gifts', note: '', date: day(-3) });
  });

  it('refuses a day that is still to come', () => {
    const old = { id: 'e1', amount: 9, currency: 'EUR', category: 'gifts', createdAt: dayjs().add(3, 'day').valueOf() };
    render(<AddExpenseModal currency="USD" editing={old} onAdd={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('This day is still to come')).toBeTruthy();
    expect(button('Save changes').disabled).toBe(true);
  });
});

describe('useExpenses with a day', () => {
  it('puts an older expense in its place', () => {
    const { result } = renderHook(() => useExpenses('x', 'USD'));
    act(() => result.current.addExpense({ amount: 1, category: 'food' }));
    act(() => result.current.addExpense({ amount: 2, category: 'food', date: day(-2) }));
    act(() => result.current.addExpense({ amount: 3, category: 'food', date: day(0) }));
    expect(saved().map((e) => e.amount)).toEqual([3, 1, 2]);
    expect(dayjs(saved()[2].createdAt).format('YYYY-MM-DD')).toBe(day(-2));
  });

  it('moves an expense to another day, and keeps its time when the day stays', () => {
    const at = dayjs().hour(0).minute(1).valueOf();
    localStorage.setItem('expense_data_x', JSON.stringify([
      { id: 'a', amount: 1, currency: 'USD', category: 'food', createdAt: at },
      { id: 'b', amount: 2, currency: 'USD', category: 'food', createdAt: at - 1000 * 60 * 60 * 24 },
    ]));
    const { result } = renderHook(() => useExpenses('x', 'USD'));
    act(() => result.current.updateExpense('a', { amount: 5, date: day(0) }));
    expect(saved()[0]).toMatchObject({ id: 'a', amount: 5, createdAt: at });
    act(() => result.current.updateExpense('a', { date: day(-4) }));
    expect(saved().map((e) => e.id)).toEqual(['b', 'a']);
  });
});

describe('Expense settings', () => {
  it('shows five currencies of the shared list, then all of them', () => {
    settings.value = { currency: 'JPY' };
    render(<ExpenseSettings id="x" />);
    fireEvent.click(button('Currency'));
    expect(screen.getAllByRole('option').map((o) => o.textContent.slice(0, 3))).toEqual(['JPY', 'USD', 'NPR', 'INR', 'EUR']);
    fireEvent.click(button('Show all'));
    fireEvent.click(screen.getByRole('option', { name: /CHF/ }));
    expect(settings.update).toHaveBeenCalledWith('currency', 'CHF');
  });

  it('keeps one budget for each period', () => {
    settings.value = { timeRange: 'month', weekBudget: '10', monthBudget: '40' };
    render(<ExpenseSettings id="x" />);
    expect(screen.getByLabelText('Monthly budget').value).toBe('40');
    typeInto('Monthly budget', '55');
    expect(settings.update).toHaveBeenCalledWith('monthBudget', '55');
  });

  it('asks before a file replaces what is there', async () => {
    const mine = [{ id: 'a', amount: 1, currency: 'USD', category: 'food', createdAt: Date.now() }];
    localStorage.setItem('expense_data_x', JSON.stringify(mine));
    render(<ExpenseSettings id="x" />);
    const file = new File(['Date,Amount,Currency,Category,Note\n2026-01-02,5,USD,food,'], 'a.csv');
    file.text ??= () => Promise.resolve('Date,Amount,Currency,Category,Note\n2026-01-02,5,USD,food,');
    fireEvent.change(document.querySelector('input[type=file]'), { target: { files: [file] } });
    await screen.findByRole('dialog', { name: 'Replace expenses' });
    expect(saved()).toEqual(mine);
    fireEvent.click(button('Replace'));
    await waitFor(() => expect(saved()).toHaveLength(1));
    expect(saved()[0].amount).toBe(5);
  });
});
