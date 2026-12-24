// SVG filters and CSS blur on full-screen layers cost tens of MB on every tab.
import { render, renderHook } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { OrbBackground } from '../../../app/components/ui/OrbBackground';
import { useCanvasBg } from '../../../app/hooks/useCanvasBg';

const plain = (cardStyle) =>
  renderHook(() => useCanvasBg({ canvasBg: { type: 'solid' }, isDark: true, accent: 'Cocoa', cardStyle })).result.current.solidBg;

describe('canvas backgrounds', () => {
  it('paint without SVG filters or blur', () => {
    const { container } = render(<OrbBackground />);
    const painted = [container.innerHTML, plain('glass'), plain('comic'), plain('paper')];

    expect(painted.join('')).not.toMatch(/feTurbulence|blur\(/);
    expect(plain('glass')).toContain('/textures/grain-dark.webp');
  });
});
