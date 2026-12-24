import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../../app/widgets/stock/useStockNames', () => ({ useStockNames: vi.fn() }));

import { Settings } from '../../../app/widgets/stock/Settings';

const book = (over) => ({
  symbols: ['NEPSE', 'INTL:AAPL'], names: { 'INTL:AAPL': 'Apple Inc.' }, holdings: {},
  setSymbols: vi.fn(), unwatch: vi.fn(), ...over,
});

describe('Stock settings', () => {
  it('lists what is on the card, with names and without the market prefix', () => {
    render(<Settings book={book()} />);
    expect(screen.getByText('The whole market')).toBeTruthy();
    expect(screen.getByText('AAPL')).toBeTruthy();
    expect(screen.getByText('Apple Inc.')).toBeTruthy();
  });

  it('takes a stock off the card', () => {
    const b = book();
    render(<Settings book={b} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove AAPL' }));
    expect(b.unwatch).toHaveBeenCalledWith('INTL:AAPL');
  });

  it('reorders with the keyboard', () => {
    const b = book();
    render(<Settings book={b} />);
    const handle = screen.getByRole('button', { name: /Reorder AAPL/ });
    fireEvent.keyDown(handle, { key: ' ' });
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(b.setSymbols).toHaveBeenCalledWith(['INTL:AAPL', 'NEPSE']);
  });

  it('adds through the same dialog as the card', async () => {
    render(<Settings book={book({ symbols: [] })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add stock' }));
    expect(await screen.findByRole('dialog', { name: 'Add stock' })).toBeTruthy();
  });
});
