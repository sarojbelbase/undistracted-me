import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const search = vi.fn();
let query = '= 1920/2';

vi.mock('../../../app/components/Search', () => ({
  useSearchCore: () => ({
    query,
    setQuery: () => {},
    engineId: 'google',
    engine: { id: 'google', label: 'Google' },
    handleCycleEngine: () => {},
    suggestions: [],
    setSuggestions: () => {},
    tabResults: [],
    urlTarget: null,
    navigate: vi.fn(),
    search,
    skipNextFetch: () => {},
  }),
}));
vi.mock('../../../app/utilities/telemetry', () => ({ track: vi.fn(), TELEMETRY_EVENTS: {} }));
vi.mock('../../../app/utilities/index', () => ({ getTopSites: () => Promise.resolve([]) }));

const { SearchBar } = await import('../../../app/components/FocusMode/panels/SearchBar');

describe('Focus Mode search bar calculator', () => {
  const writeText = vi.fn(() => Promise.resolve());
  beforeEach(() => {
    search.mockClear();
    writeText.mockClear();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  it('shows the answer and copies it on Enter after "="', async () => {
    query = '= 1920/2';
    render(<SearchBar />);
    const input = screen.getByPlaceholderText('Search with Google…');
    fireEvent.focus(input);
    expect(screen.getByText('960')).toBeInTheDocument();
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(writeText).toHaveBeenCalledWith('960');
    expect(search).not.toHaveBeenCalled();
    expect(screen.getByText('Copied')).toBeInTheDocument();
  });

  it('still searches on Enter when the sum has no "="', () => {
    query = '1200*3';
    render(<SearchBar />);
    const input = screen.getByPlaceholderText('Search with Google…');
    fireEvent.focus(input);
    expect(screen.getByText('3,600')).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(search).toHaveBeenCalledTimes(1);
    expect(writeText).not.toHaveBeenCalled();
  });
});
