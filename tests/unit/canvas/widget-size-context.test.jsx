/**
 * useWidgetSize: a widget reads its size in cells and its content tier from
 * context. Outside a grid it falls back to the standard 2x2 card so a widget
 * rendered alone (tests, previews) behaves like today.
 */
import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { WidgetSizeContext, useWidgetSize } from '../../../app/widgets/WidgetSizeContext.jsx';

describe('useWidgetSize', () => {
  it('defaults to the standard 2x2 card outside a grid', () => {
    const { result } = renderHook(() => useWidgetSize());
    expect(result.current).toEqual({ cols: 2, rows: 2, tier: 'm' });
  });

  it('returns what the grid provides', () => {
    const wrapper = ({ children }) => (
      <WidgetSizeContext.Provider value={{ cols: 1, rows: 1, tier: 'xs' }}>
        {children}
      </WidgetSizeContext.Provider>
    );
    const { result } = renderHook(() => useWidgetSize(), { wrapper });
    expect(result.current).toEqual({ cols: 1, rows: 1, tier: 'xs' });
  });
});
