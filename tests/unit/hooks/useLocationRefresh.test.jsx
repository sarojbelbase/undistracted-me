import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';
import { useLocation } from '../../../app/hooks/useLocation';
import { useLocationStore } from '../../../app/store/useLocationStore';

const HOUR = 60 * 60 * 1000;

function mount(lastUpdated) {
  const refresh = vi.fn();
  const refreshSunTimes = vi.fn();
  useLocationStore.setState({ refresh, refreshSunTimes, lastUpdated, source: 'ip', lat: 27.7, lon: 85.3 });
  renderHook(() => useLocation());
  return { refresh, refreshSunTimes };
}

describe('useLocation on a new tab', () => {
  afterEach(cleanup);

  it('reuses a fresh location and only recalculates the sun', () => {
    const { refresh, refreshSunTimes } = mount(Date.now() - 60_000);
    expect(refresh).not.toHaveBeenCalled();
    expect(refreshSunTimes).toHaveBeenCalled();
  });

  it('looks the location up again once it is old', () => {
    const { refresh } = mount(Date.now() - 48 * HOUR);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('tries again after a lookup that fell back to the built-in place', () => {
    const refresh = vi.fn();
    useLocationStore.setState({ refresh, refreshSunTimes: vi.fn(), lastUpdated: Date.now(), source: 'default' });
    renderHook(() => useLocation());
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('looks it up when there has never been one', () => {
    const { refresh } = mount(null);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
