import { describe, it, expect } from 'vitest';
import { buildPortfolio, canOwn, currencyOf, position, todayISO } from '../../../app/widgets/stock/portfolio';

const TODAY = '2026-12-23';
const chart = (ltp, prevClose) => ({ ltp, prevClose, prices: [prevClose, ltp] });
const lot = (units, price, date = '2026-01-10') => ({ units, price, date });

describe('currencyOf', () => {
  it('reads the currency from where a stock is traded', () => {
    expect(currencyOf('NABIL')).toBe('NPR');
    expect(currencyOf('INTL:AAPL')).toBe('USD');
    expect(currencyOf('INTL:BRK-B')).toBe('USD');
    expect(currencyOf('INTL:RELIANCE.NS')).toBe('INR');
    expect(currencyOf('INTL:SAP.DE')).toBe('EUR');
    expect(currencyOf('INTL:BP.L')).toBe('GBX');
  });
});

describe('canOwn', () => {
  it('is false for the index only', () => {
    expect(canOwn('NEPSE')).toBe(false);
    expect(canOwn('NABIL')).toBe(true);
  });
});

describe('position', () => {
  it('adds up buys and works out the average, the value and the gain', () => {
    const p = position('NABIL', [lot(10, 100), lot(30, 140)], chart(150, 145), TODAY);
    expect(p).toMatchObject({ units: 40, cost: 5200, avgCost: 130, price: 150, value: 6000, gain: 800, today: 200 });
    expect(p.gainPct).toBeCloseTo(15.3846, 3);
    expect(p.todayPct).toBeCloseTo(3.448, 3);
  });

  it('has no value, gain or change without a price, never zero', () => {
    for (const missing of [null, undefined, chart(0, 0), { prices: [] }]) {
      const p = position('NABIL', [lot(10, 100)], missing, TODAY);
      expect(p).toMatchObject({ units: 10, cost: 1000, avgCost: 100, price: null, value: null, gain: null, gainPct: null, today: null, todayPct: null });
    }
  });

  it('knows the gain when only the price of the day before is missing', () => {
    const p = position('NABIL', [lot(10, 100)], { ltp: 110, prevClose: null, prices: [110] }, TODAY);
    expect(p).toMatchObject({ gain: 100, today: null, todayPct: null });
  });

  it('counts a buy of today from its own price', () => {
    const p = position('NABIL', [lot(10, 100), lot(10, 148, TODAY)], chart(150, 140), TODAY);
    expect(p.today).toBe(10 * 10 + 10 * 2);
  });

  it('takes free shares: a buy may cost nothing', () => {
    const paid = position('NABIL', [lot(10, 100), lot(10, 0)], chart(60, 60), TODAY);
    expect(paid).toMatchObject({ units: 20, avgCost: 50, gain: 200 });
    const free = position('NABIL', [lot(10, 0)], chart(60, 60), TODAY);
    expect(free).toMatchObject({ gain: 600, gainPct: null });
  });

  it('leaves out buys without units or price and keeps where each buy is saved', () => {
    const p = position('NABIL', [lot('', 100), lot(5, 100, '2026-01-01'), lot(5, 200, '2026-03-01'), lot(3, null)], chart(150, 150), TODAY);
    expect(p.units).toBe(10);
    expect(p.lots.filter((l) => l.units === 5).map((l) => l.index)).toEqual([2, 1]);
    expect(position('NABIL', [lot(0, 100)], chart(150, 150), TODAY)).toBeNull();
    expect(position('NABIL', undefined, chart(150, 150), TODAY)).toBeNull();
  });
});

describe('buildPortfolio', () => {
  const holdings = {
    NABIL: { lots: [lot(10, 100)] },
    NICA: { lots: [lot(10, 300)] },
    'INTL:AAPL': { lots: [lot(1, 200)] },
    NTC: { lots: [] },
  };

  it('never adds two currencies together', () => {
    const { totals } = buildPortfolio({
      symbols: [], holdings, today: TODAY,
      charts: { NABIL: chart(110, 100), NICA: chart(290, 300), 'INTL:AAPL': chart(250, 240) },
    });
    expect(totals.map((t) => t.currency)).toEqual(['NPR', 'USD']);
    expect(totals[0]).toMatchObject({ count: 2, value: 4000, gain: 0, today: 0, missing: [] });
    expect(totals[1]).toMatchObject({ count: 1, value: 250, gain: 50, gainPct: 25, today: 10 });
  });

  it('leaves a stock without a price out of the total and names it', () => {
    const { totals } = buildPortfolio({
      symbols: [], holdings, today: TODAY,
      charts: { NABIL: chart(110, 100), NICA: null, 'INTL:AAPL': null },
    });
    expect(totals[0]).toMatchObject({ value: 1100, gain: 100, gainPct: 10, missing: ['NICA'] });
    expect(totals[1]).toMatchObject({ value: null, paid: 200, gain: null, gainPct: null, today: null, missing: ['AAPL'] });
  });

  it('keeps a stock that is owned and not watched, largest value first', () => {
    const { positions, watching } = buildPortfolio({
      symbols: ['NEPSE', 'NABIL'], holdings, today: TODAY,
      charts: { NABIL: chart(110, 100), NICA: chart(290, 300), 'INTL:AAPL': chart(9000, 240) },
    });
    expect(positions.map((p) => p.symbol)).toEqual(['NICA', 'NABIL', 'INTL:AAPL']);
    expect(watching).toEqual(['NEPSE']);
  });

  it('is empty without holdings', () => {
    expect(buildPortfolio({ symbols: ['NEPSE'], holdings: undefined, charts: {}, today: TODAY }))
      .toEqual({ positions: [], totals: [], watching: ['NEPSE'] });
  });
});

describe('todayISO', () => {
  it('follows the clock of the person, not UTC', () => {
    expect(todayISO(new Date(2026, 0, 5, 0, 10))).toBe('2026-01-05');
  });
});
