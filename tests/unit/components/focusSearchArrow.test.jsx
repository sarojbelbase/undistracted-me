// Arrowing writes the suggestion into the input: the rows must not move under the selection.
// Uses the real useSearchCore.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../app/utilities/telemetry', () => ({ track: vi.fn(), TELEMETRY_EVENTS: {} }));
vi.mock('../../../app/utilities/index', () => ({ getTopSites: () => Promise.resolve([]) }));
vi.mock('../../../app/hooks/useSharedBookmarks', () => ({
  useSharedBookmarks: () => [{ title: 'GitHub', url: 'https://github.com' }],
}));

const { SearchBar } = await import('../../../app/components/FocusMode/panels/SearchBar');
const { useSettingsStore } = await import('../../../app/store');

let open;
beforeEach(() => {
  vi.useFakeTimers();
  open = vi.spyOn(globalThis, 'open').mockImplementation(() => null);
  useSettingsStore.setState({ focusSearchWeb: false, focusSearchTopSites: false, searchHistory: false });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  open.mockRestore();
  localStorage.clear();
});

const typeAndArrowTwice = async (text, history) => {
  localStorage.setItem('fm_search_history', JSON.stringify(history));
  render(<SearchBar />);
  const input = screen.getByPlaceholderText(/Search with/);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: text } });
  await act(() => vi.advanceTimersByTimeAsync(300));
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  return input;
};

describe('arrowing through Focus Mode suggestions', () => {
  it.each([
    ['a site row', 'git', ['git login', 'git rebase']],
    ['a "Go to" row', 'example.org', ['example.org docs', 'example.org status']],
  ])('searches what the input shows when %s is above', async (_, typed, history) => {
    const input = await typeAndArrowTwice(typed, history);
    expect(input).toHaveValue(history[0]);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(open).toHaveBeenCalledWith(expect.stringContaining(encodeURIComponent(history[0])), '_self');
  });

  it('keeps the site row while a suggestion is in the input', async () => {
    const input = await typeAndArrowTwice('git', ['git login']);
    expect(screen.getByRole('button', { name: /GitHub/ })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(open).toHaveBeenCalledWith('https://github.com', '_self');
  });
});
