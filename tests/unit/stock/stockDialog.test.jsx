import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const net = vi.hoisted(() => ({ online: true }));
vi.mock('../../../app/hooks/useOnline', () => ({ useOnline: () => net.online }));
vi.mock('../../../app/widgets/stock/utils', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchCompanies: vi.fn(),
  searchInternational: vi.fn(),
}));

const COMPANIES = [
  { symbol: 'NABIL', name: 'Nabil Bank Limited' },
  { symbol: 'NTC', name: 'Nepal Telecom' },
  { symbol: 'NICA', name: 'NIC Asia Bank' },
];

let StockDialog;
let utils;
const book = (over) => ({
  symbols: ['NEPSE'], holdings: {}, names: {},
  watch: vi.fn(), addLot: vi.fn(), editLot: vi.fn(), saveNames: vi.fn(), ...over,
});

beforeEach(async () => {
  net.online = true;
  vi.useFakeTimers();
  vi.resetModules(); // the Nepali list is kept for the life of the page
  utils = await import('../../../app/widgets/stock/utils');
  utils.fetchCompanies.mockReset().mockResolvedValue(COMPANIES);
  utils.searchInternational.mockReset().mockResolvedValue([]);
  ({ StockDialog } = await import('../../../app/widgets/stock/StockDialog'));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(400); });
const field = () => screen.getByRole('combobox');
const type = async (value) => { fireEvent.change(field(), { target: { value } }); await settle(); };
const add = () => screen.getByRole('button', { name: 'Add stock' });
const goOwn = async () => { fireEvent.click(screen.getByRole('button', { name: 'I own it' })); await settle(); };
const options = () => screen.getAllByRole('option').map((o) => o.textContent);

describe('StockDialog: adding', () => {
  it('searches Nepal and the rest of the world with one field', async () => {
    utils.searchInternational.mockResolvedValue([{ symbol: 'NTCT', name: 'NetScout Systems', exchange: 'NASDAQ' }]);
    render(<StockDialog book={book()} onClose={vi.fn()} />);
    await type('ntc');
    expect(options()).toEqual(['NTCNepal TelecomNEPSE', 'NTCTNetScout SystemsNASDAQ']);
  });

  it('picks with the arrow keys and Enter, and watches the stock', async () => {
    const b = book();
    const onClose = vi.fn();
    render(<StockDialog book={b} onClose={onClose} />);
    await type('n');
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    fireEvent.keyDown(field(), { key: 'ArrowDown' });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(screen.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
    expect(add().disabled).toBe(false);
    fireEvent.submit(field().closest('form'));
    const picked = b.watch.mock.calls[0][0];
    expect(options()[1].startsWith(picked)).toBe(true);
    expect(b.addLot).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('adds what is owned in the second step and shows what it cost', async () => {
    const b = book();
    render(<StockDialog book={b} onClose={vi.fn()} />);
    await type('nabil');
    fireEvent.click(screen.getByRole('option', { name: /Nabil Bank/ }));
    await goOwn();
    fireEvent.change(screen.getByLabelText('Units'), { target: { value: '10' } });
    expect(add().disabled).toBe(true); // half a buy is not a buy
    expect(screen.getByText('Fill in both or leave both empty')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Price per unit'), { target: { value: '480' } });
    expect(screen.getByText('Rs 4,800')).toBeTruthy();
    fireEvent.click(add());
    expect(b.watch).toHaveBeenCalledWith('NABIL', null);
    expect(b.addLot).toHaveBeenCalledWith('NABIL', expect.objectContaining({ units: 10, price: 480 }));
    expect(b.saveNames).toHaveBeenCalledWith({ NABIL: 'Nabil Bank Limited' });
  });

  it('asks which one to swap when the card is full', async () => {
    const b = book({ symbols: ['NEPSE', 'NICA', 'INTL:AAPL'] });
    render(<StockDialog book={b} onClose={vi.fn()} />);
    await type('nabil');
    fireEvent.click(screen.getByRole('option', { name: /Nabil Bank/ }));
    expect(screen.getByText('The card is full. Swap one out or add what you own')).toBeTruthy();
    expect(add().disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'AAPL' }));
    fireEvent.click(add());
    expect(b.watch).toHaveBeenCalledWith('NABIL', 'INTL:AAPL');
  });

  it('takes a buy on a full card without touching the card', async () => {
    const b = book({ symbols: ['NEPSE', 'NICA', 'INTL:AAPL'] });
    render(<StockDialog book={b} onClose={vi.fn()} />);
    await type('nabil');
    fireEvent.click(screen.getByRole('option', { name: /Nabil Bank/ }));
    await goOwn();
    fireEvent.change(screen.getByLabelText('Units'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Price per unit'), { target: { value: '500' } });
    fireEvent.click(add());
    expect(b.watch).not.toHaveBeenCalled();
    expect(b.addLot).toHaveBeenCalled();
  });

  it('lets nobody own the market index', async () => {
    render(<StockDialog book={book({ symbols: [] })} onClose={vi.fn()} />);
    await type('nepse');
    fireEvent.click(screen.getByRole('option', { name: /The whole market/ }));
    expect(screen.getByRole('button', { name: 'I own it' }).disabled).toBe(true);
    expect(add().disabled).toBe(false);
  });

  it('says so when nothing matches, and when one market did not answer', async () => {
    render(<StockDialog book={book()} onClose={vi.fn()} />);
    await type('zzzz');
    expect(screen.getByText('No stock matches “zzzz”')).toBeTruthy();
    utils.searchInternational.mockRejectedValue(new Error('down'));
    await type('nabil');
    expect(screen.getByRole('option', { name: /Nabil Bank/ })).toBeTruthy();
    expect(screen.getByText('Could not search other markets, so this is Nepal only')).toBeTruthy();
  });

  it('offers another try when neither market answers', async () => {
    utils.fetchCompanies.mockRejectedValue(new Error('down'));
    utils.searchInternational.mockRejectedValue(new Error('down'));
    render(<StockDialog book={book()} onClose={vi.fn()} />);
    await type('nabil');
    expect(screen.getByText('Could not search')).toBeTruthy();
    utils.fetchCompanies.mockResolvedValue(COMPANIES);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await settle();
    expect(screen.getByRole('option', { name: /Nabil Bank/ })).toBeTruthy();
  });

  it('asks nobody while there is no internet', async () => {
    net.online = false;
    render(<StockDialog book={book()} onClose={vi.fn()} />);
    await type('nabil');
    expect(screen.getByText('No internet')).toBeTruthy();
    expect(utils.fetchCompanies).not.toHaveBeenCalled();
    expect(utils.searchInternational).not.toHaveBeenCalled();
  });
});

describe('StockDialog: one buy', () => {
  it('adds another buy to a stock that is known', async () => {
    const b = book({ names: { NABIL: 'Nabil Bank Limited' } });
    render(<StockDialog book={b} symbol="NABIL" onClose={vi.fn()} />);
    expect(screen.getByText('NABIL · Nabil Bank Limited')).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.change(screen.getByLabelText('Units'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Price per unit'), { target: { value: '0' } }); // free shares
    fireEvent.click(screen.getByRole('button', { name: 'Add buy' }));
    expect(b.addLot).toHaveBeenCalledWith('NABIL', expect.objectContaining({ units: 5, price: 0 }));
  });

  it('changes a buy in place and keeps its date', () => {
    const b = book();
    render(<StockDialog book={b} symbol="NABIL" lot={{ index: 1, units: 5, price: 100, date: '2026-01-10' }} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Units'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(b.editLot).toHaveBeenCalledWith('NABIL', 1, { units: 25, price: 100, date: '2026-01-10' });
  });

  it('refuses a day that is still to come', () => {
    render(<StockDialog book={book()} symbol="NABIL" lot={{ index: 0, units: 5, price: 100, date: '2999-01-01' }} onClose={vi.fn()} />);
    expect(screen.getByText('A buy cannot be in the future')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' }).disabled).toBe(true);
  });
});
