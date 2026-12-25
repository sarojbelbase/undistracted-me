import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { useAutoTheme } from '../../../app/hooks/useAutoTheme';
import { useLocationStore } from '../../../app/store/useLocationStore';

const at = (hour, minute = 0) => new Date(2026, 11, 25, hour, minute).getTime();

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('auto theme', () => {
  it('turns light at sunrise in a tab opened after midnight', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at(0, 30));
    useLocationStore.setState({ lat: 0, lon: 0, sunrise: at(6), sunset: at(18) });
    const { result } = renderHook(() => useAutoTheme('auto', 'Default', undefined, { apply: false }));
    expect(result.current).toBe('dark');

    act(() => { vi.advanceTimersByTime(at(6, 1) - at(0, 30)); });

    expect(result.current).toBe('light');
  });
});
