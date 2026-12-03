/**
 * Tests for app/components/ui/IconTile.jsx (5.1.0).
 *
 * The tile is purely presentational and aria-hidden, so it is asserted through
 * its class list, its custom property and its forwarded attributes rather than
 * through a role query.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { IconTile } from '../../../app/components/ui/IconTile';

const tile = (props = {}, children = 'A') => {
  const { container } = render(<IconTile {...props}>{children}</IconTile>);
  return container.firstElementChild;
};

afterEach(cleanup);

describe('IconTile', () => {
  it('renders an aria-hidden span with the default md neutral classes', () => {
    const el = tile();
    expect(el.tagName).toBe('SPAN');
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el).toHaveClass('um-tile', 'um-tile--md', 'um-tile--neutral');
  });

  it('maps each size prop to its modifier', () => {
    expect(tile({ size: 'sm' })).toHaveClass('um-tile--sm');
    expect(tile({ size: 'md' })).toHaveClass('um-tile--md');
    expect(tile({ size: 'lg' })).toHaveClass('um-tile--lg');
  });

  it('maps each tone prop to its modifier', () => {
    ['neutral', 'favicon', 'accent', 'solid'].forEach((tone) => {
      expect(tile({ tone })).toHaveClass(`um-tile--${tone}`);
    });
  });

  it('sets --tile-color only when color is given', () => {
    const solid = tile({ tone: 'solid', color: '#1d4ed8' }, 'U');
    expect(solid.style.getPropertyValue('--tile-color')).toBe('#1d4ed8');

    const plain = tile({ tone: 'solid' }, 'U');
    expect(plain.style.getPropertyValue('--tile-color')).toBe('');
  });

  it('keeps a caller-provided style alongside --tile-color', () => {
    const el = tile({ tone: 'solid', color: '#1d4ed8', style: { marginTop: '2px' } }, 'U');
    expect(el.style.getPropertyValue('--tile-color')).toBe('#1d4ed8');
    expect(el.style.marginTop).toBe('2px');
  });

  it('appends className and forwards the rest props', () => {
    const el = tile({ className: 'wt-row__tile', 'data-testid': 'tile' }, 'A');
    expect(el).toHaveClass('um-tile', 'wt-row__tile');
    expect(el).toHaveAttribute('data-testid', 'tile');
    expect(el).toHaveTextContent('A');
  });
});
