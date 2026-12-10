/**
 * Tests for app/hooks/useDevicePixelRatio.js
 *
 * Strategy: the hook is a thin wrapper over getDevicePixelRatio plus a
 * matchMedia resolution listener and a resize fallback. The risk is silent
 * staleness: if the hook stops listening, a canvas sized from it goes blurry
 * the moment the window is dragged to a differently scaled monitor. The tests
 * pin the initial read and both update paths.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDevicePixelRatio } from '../../../app/hooks/useDevicePixelRatio';

describe('useDevicePixelRatio', () => {
  let mqlHandlers;
  let winHandlers;

  beforeEach(() => {
    mqlHandlers = {};
    winHandlers = {};

    vi.stubGlobal('devicePixelRatio', 1);
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: (type, cb) => { mqlHandlers[type] = cb; },
      removeEventListener: () => {},
    })));
    vi.stubGlobal('addEventListener', (type, cb) => { winHandlers[type] = cb; });
    vi.stubGlobal('removeEventListener', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the current device pixel ratio', () => {
    const { result } = renderHook(() => useDevicePixelRatio());
    expect(result.current).toBe(1);
  });

  it('updates when the resolution media query changes', () => {
    const { result } = renderHook(() => useDevicePixelRatio());
    vi.stubGlobal('devicePixelRatio', 1.5);
    act(() => { mqlHandlers.change(); });
    expect(result.current).toBe(1.5);
  });

  it('updates on window resize as a fallback', () => {
    const { result } = renderHook(() => useDevicePixelRatio());
    vi.stubGlobal('devicePixelRatio', 2);
    act(() => { winHandlers.resize(); });
    expect(result.current).toBe(2);
  });
});
