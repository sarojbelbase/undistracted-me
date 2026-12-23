import { describe, it, expect } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { FaviconIcon } from '../../../app/components/ui/FaviconIcon';

describe('FaviconIcon', () => {
  it('falls back to the letter after every source fails, without breaking hook order', () => {
    const { container } = render(<FaviconIcon url="https://example.org" />);
    for (let img = container.querySelector('img'); img; img = container.querySelector('img')) {
      fireEvent.error(img);
    }
    expect(container.textContent).toBe('E');
  });

  it('switches between letter and icon mode', () => {
    const { container, rerender } = render(<FaviconIcon url="https://example.net" iconMode="letter" />);
    expect(container.textContent).toBe('E');
    rerender(<FaviconIcon url="https://example.net" />);
    expect(container.querySelector('img')).not.toBeNull();
  });
});
