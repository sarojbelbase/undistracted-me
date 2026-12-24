import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const net = vi.hoisted(() => ({ online: true }));
const hub = vi.hoisted(() => ({ entry: null, write: null }));
const store = vi.hoisted(() => ({ symbols: [] }));

vi.mock('../../../app/hooks/useOnline', () => ({ useOnline: () => net.online }));
vi.mock('../../../app/hooks/useDataHub', () => ({
  useDataHub: () => ({
    data: hub.entry?.data ?? null, updatedAt: hub.entry?.updatedAt ?? null, entry: hub.entry, hydrated: true, write: hub.write,
  }),
}));
vi.mock('../../../app/store', () => ({
  useWidgetInstancesStore: (pick) => pick({
    instances: [{ id: 's', type: 'stock' }], widgetSettings: { s: { symbols: store.symbols } },
  }),
}));
vi.mock('../../../app/widgets/stock/utils', () => ({ fetchChart: vi.fn(), DEFAULT_SYMBOLS: ['NEPSE'] }));

import { useStocks } from '../../../app/widgets/stock/useStocks';
import { fetchChart } from '../../../app/widgets/stock/utils';
import { OfflineError } from '../../../app/utilities/online';

const chart = (ltp) => ({ ltp, prices: [1, ltp] });
const saved = (symbols, data, updatedAt = 1000) => ({ data, symbolsKey: JSON.stringify(symbols), updatedAt });

beforeEach(() => {
  net.online = true;
  hub.entry = null;
  hub.write = vi.fn();
  fetchChart.mockReset().mockImplementation((s) => Promise.resolve(chart(s.length)));
});

describe('useStocks', () => {
  it('asks only for the stock that was added and keeps the age of the others', async () => {
    store.symbols = ['NABIL', 'NTC'];
    hub.entry = saved(['NABIL'], [{ sym: 'NABIL', data: chart(500) }]);
    const { result } = renderHook(() => useStocks());
    expect(result.current.stocks).toEqual([{ sym: 'NABIL', data: chart(500) }, { sym: 'NTC', data: null }]);
    await waitFor(() => expect(hub.write).toHaveBeenCalled());
    expect(fetchChart.mock.calls).toEqual([['NTC']]);
    expect(hub.write).toHaveBeenCalledWith(
      [{ sym: 'NABIL', data: chart(500) }, { sym: 'NTC', data: chart(3) }],
      { symbolsKey: '["NABIL","NTC"]', updatedAt: 1000 },
    );
  });

  it('asks for nothing when a stock is taken off or moved', () => {
    store.symbols = ['NTC'];
    hub.entry = saved(['NABIL', 'NTC'], [{ sym: 'NABIL', data: chart(1) }, { sym: 'NTC', data: chart(2) }]);
    renderHook(() => useStocks());
    expect(fetchChart).not.toHaveBeenCalled();
    expect(hub.write).toHaveBeenCalledWith([{ sym: 'NTC', data: chart(2) }], { symbolsKey: '["NTC"]', updatedAt: 1000 });
  });

  it('keeps the price it has when a refresh fails', async () => {
    store.symbols = ['NABIL', 'NTC'];
    hub.entry = saved(store.symbols, [{ sym: 'NABIL', data: chart(500) }, { sym: 'NTC', data: chart(900) }]);
    fetchChart.mockImplementation((s) => (s === 'NTC' ? Promise.reject(new Error('down')) : Promise.resolve(chart(510))));
    const { result } = renderHook(() => useStocks());
    await act(() => result.current.refresh());
    expect(hub.write.mock.calls[0][0]).toEqual([{ sym: 'NABIL', data: chart(510) }, { sym: 'NTC', data: chart(900) }]);

    hub.write.mockClear();
    fetchChart.mockRejectedValue(new OfflineError());
    await act(() => result.current.refresh());
    expect(hub.write).not.toHaveBeenCalled();
  });

  it('waits for the internet, then loads', async () => {
    net.online = false;
    store.symbols = ['NABIL'];
    const { rerender } = renderHook(() => useStocks());
    expect(fetchChart).not.toHaveBeenCalled();
    net.online = true;
    rerender();
    await waitFor(() => expect(hub.write).toHaveBeenCalled());
  });

  it('asks again for a stock that failed once the internet is back', async () => {
    store.symbols = ['NABIL'];
    hub.entry = saved(store.symbols, [{ sym: 'NABIL', data: 'error' }], Date.now());
    const { rerender } = renderHook(() => useStocks());
    expect(fetchChart).not.toHaveBeenCalled(); // it has only just failed
    net.online = false;
    rerender();
    net.online = true;
    rerender();
    await waitFor(() => expect(hub.write.mock.calls[0]?.[0]).toEqual([{ sym: 'NABIL', data: chart(5) }]));
  });
});
