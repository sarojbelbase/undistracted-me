// SVG filters and CSS blur on full-screen layers cost tens of MB on every tab.
import { render, renderHook } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { OrbBackground } from '../../../app/components/ui/OrbBackground';
import { useCanvasBg } from '../../../app/hooks/useCanvasBg';

const page = (type, cardStyle) =>
  renderHook(() => useCanvasBg({ canvasBg: { type }, isDark: true, accent: 'Cocoa', cardStyle })).result.current.pageBg;

describe('canvas backgrounds', () => {
  it('paint without SVG filters or blur', () => {
    const { container } = render(<OrbBackground />);
    const painted = [container.innerHTML, page('solid', 'glass'), page('solid', 'comic'), page('solid', 'paper')];

    expect(painted.join('')).not.toMatch(/feTurbulence|blur\(/);
    expect(page('solid', 'glass')).toContain('/textures/grain-dark.webp');
  });
});
