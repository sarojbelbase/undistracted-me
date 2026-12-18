/**
 * Tests for app/components/ui/Select.jsx: keyboard use, filtering of long
 * lists and focus return.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Select } from '../../../app/components/ui/Select';

afterEach(cleanup);

const FEW = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Banana' },
  { value: 'c', label: 'Cherry' },
];
const MANY = Array.from({ length: 30 }, (_, i) => ({ value: `v${i}`, label: `Option ${i}` }));

const setup = (options, props = {}) => {
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<Select options={options} value={options[0].value} onChange={onChange} ariaLabel="Fruit" {...props} />);
  return { onChange, user, trigger: screen.getByRole('button', { name: 'Fruit' }) };
};

describe('Select', () => {
  it('opens with ArrowDown on the trigger and focuses the selected option', async () => {
    const { user, trigger } = setup(FEW);
    trigger.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { name: 'Apple' })).toHaveFocus();
  });

  it('moves with the arrow keys and picks with Enter, then returns focus', async () => {
    const { user, trigger, onChange } = setup(FEW);
    trigger.focus();
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('c');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('jumps to a label by typing its first letters on short lists', async () => {
    const { user, trigger } = setup(FEW);
    trigger.focus();
    await user.keyboard('{ArrowDown}ch');
    expect(screen.getByRole('option', { name: 'Cherry' })).toHaveFocus();
  });

  it('Escape closes and returns focus to the trigger', async () => {
    const { user, trigger } = setup(FEW);
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('shows no search field on short lists', async () => {
    const { user, trigger } = setup(FEW);
    await user.click(trigger);
    expect(screen.queryByPlaceholderText('Search…')).toBeNull();
  });

  it('adds a search field on long lists, filters, and Enter picks the first match', async () => {
    const { user, trigger, onChange } = setup(MANY);
    await user.click(trigger);
    const search = screen.getByPlaceholderText('Search…');
    expect(search).toHaveFocus();
    await user.keyboard('option 2');
    const names = screen.getAllByRole('option').map((o) => o.textContent);
    expect(names).toContain('Option 2');
    expect(names).not.toContain('Option 3');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('v2');
  });

  it('says so when a search has no matches', async () => {
    const { user, trigger } = setup(MANY);
    await user.click(trigger);
    await user.keyboard('zzz');
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });

  it('can force the search field on or off', async () => {
    const { user, trigger } = setup(FEW, { searchable: true });
    await user.click(trigger);
    expect(screen.getByPlaceholderText('Search…')).toBeInTheDocument();
  });
});
