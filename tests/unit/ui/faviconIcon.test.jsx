import { describe, it, expect, vi } from 'vitest';
import { act, render, fireEvent } from '@testing-library/react';
import { FaviconIcon } from '../../../app/components/ui/FaviconIcon';

describe('FaviconIcon', () => {
  it('falls back to the letter after every source fails, without breaking hook order', () => {
    const { container } = render(<FaviconIcon url="https://example.org" />);
    for (let img = container.querySelector('img'); img; img = container.querySelector('img')) {
      fireEvent.error(img);
    }
    expect(container.textContent).toBe('E');
  });

  it('asks for the icon again when the internet is back', () => {
    const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    globalThis.dispatchEvent(new Event('offline'));
    const { container } = render(<FaviconIcon url="https://example.com" />);
    for (let img = container.querySelector('img'); img; img = container.querySelector('img')) {
      fireEvent.error(img);
    }
    expect(container.textContent).toBe('E');

    line.mockReturnValue(true);
    act(() => { globalThis.dispatchEvent(new Event('online')); });
    expect(container.querySelector('img')).not.toBeNull();
    line.mockRestore();
  });

  it('switches between letter and icon mode', () => {
    const { container, rerender } = render(<FaviconIcon url="https://example.net" iconMode="letter" />);
    expect(container.textContent).toBe('E');
    rerender(<FaviconIcon url="https://example.net" />);
    expect(container.querySelector('img')).not.toBeNull();
  });
});
