/** What a routine brought back: data as text, a page in a frame, a problem in words. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ResultModal } from '../../../app/components/settings/routines/ResultModal';

const show = (...previews) => render(<ResultModal result={{ name: 'Morning look', previews }} onClose={vi.fn()} />);
const page = { type: 'embedUrl', ok: true, url: 'https://example.com/' };

afterEach(() => vi.restoreAllMocks());

describe('the result of a routine', () => {
  it('is one step per result', async () => {
    show({ type: 'fetchJson', ok: true, url: 'https://data.example.com/a.json', data: { rate: 133 } }, page);
    expect(screen.getByText(/"rate": 133/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next: example.com' }));
    expect(await screen.findByTitle('Web page')).toHaveAttribute('src', 'https://example.com/');
  });

  it('says in words why data did not load', () => {
    show({ type: 'fetchJson', ok: false, url: 'https://data.example.com/a.json', detail: 'status', status: 500 });
    expect(screen.getByText('Could not load this: the site answered with error 500')).toBeInTheDocument();
  });

  it('tells to run it again when there was no internet', () => {
    show({ type: 'fetchJson', ok: false, url: 'https://data.example.com/a.json', detail: 'offline' });
    expect(screen.getByText('Run the routine again when you are back online.')).toBeInTheDocument();
  });

  it('never opens an unsafe link', () => {
    show({ type: 'embedUrl', ok: true, url: 'javascript:alert(1)' });
    expect(screen.getByText("This link can't be opened here")).toBeInTheDocument();
    expect(screen.queryByTitle('Web page')).toBeNull();
  });

  it('shows a page once there is internet', () => {
    const line = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    globalThis.dispatchEvent(new Event('offline'));
    show(page);
    expect(screen.queryByTitle('Web page')).toBeNull();
    line.mockReturnValue(true);
    act(() => { globalThis.dispatchEvent(new Event('online')); });
    expect(screen.getByTitle('Web page')).toBeInTheDocument();
  });
});
