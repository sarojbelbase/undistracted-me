import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuantityStepper } from '../../../app/components/ui/QuantityStepper';
import { PillTabs } from '../../../app/components/ui/PillTabs';

describe('QuantityStepper emptyLabel', () => {
  it('shows one labelled "+ Add" pill at zero, then the full stepper after the first add', () => {
    const onIncrement = vi.fn();
    const { rerender } = render(<QuantityStepper value={0} emptyLabel="Add" onIncrement={onIncrement} />);
    expect(screen.queryByRole('button', { name: 'Remove one' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add one' }));
    expect(onIncrement).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Add')).toBeTruthy();

    rerender(<QuantityStepper value={2} emptyLabel="Add" onIncrement={onIncrement} />);
    expect(screen.getByRole('button', { name: 'Remove one' })).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
  });

  it('is unchanged without emptyLabel (lone round + at zero)', () => {
    render(<QuantityStepper value={0} />);
    expect(screen.getByRole('button', { name: 'Add one' }).className).toContain('um-stepper__btn');
  });
});

describe('PillTabs', () => {
  const tabs = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }];

  it('uses roving tabindex: only the selected tab is a tab stop', () => {
    render(<PillTabs tabs={tabs} value="b" onChange={() => {}} ariaLabel="t" />);
    expect(screen.getByRole('tab', { name: 'B' }).tabIndex).toBe(0);
    expect(screen.getByRole('tab', { name: 'A' }).tabIndex).toBe(-1);
  });

  it('keeps the first tab reachable when nothing is selected (while searching)', () => {
    render(<PillTabs tabs={tabs} value={null} onChange={() => {}} ariaLabel="t" />);
    expect(screen.getByRole('tab', { name: 'A' }).tabIndex).toBe(0);
  });

  it('arrow keys wrap, Home and End jump', () => {
    const onChange = vi.fn();
    render(<PillTabs tabs={tabs} value="c" onChange={onChange} ariaLabel="t" />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'C' }), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('a');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'C' }), { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith('a');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'C' }), { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('b');
  });
});
