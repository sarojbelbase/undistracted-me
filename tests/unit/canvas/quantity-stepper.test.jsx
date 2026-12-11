import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuantityStepper } from '../../../app/components/ui/QuantityStepper';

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
