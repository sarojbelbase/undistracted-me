import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const search = vi.fn();
const navigate = vi.fn();

vi.mock('../../../app/components/Search', () => ({
  useSearchCore: () => ({
    query: 'bikram sambat',
    setQuery: () => {},
    engineId: 'google',
    engine: { id: 'google', label: 'Google' },
    handleCycleEngine: () => {},
    suggestions: [],
    setSuggestions: () => {},
    tabResults: [],
    urlTarget: null,
    navigate,
    search,
    skipNextFetch: () => {},
  }),
}));
vi.mock('../../../app/utilities/telemetry', () => ({ track: vi.fn(), TELEMETRY_EVENTS: {} }));
vi.mock('../../../app/utilities/index', () => ({ getTopSites: () => Promise.resolve([]) }));

const { SearchBar } = await import('../../../app/components/FocusMode/panels/SearchBar');

describe('Focus Mode search bar', () => {
  it('runs the search when Enter is pressed', () => {
    render(<SearchBar />);
    const input = screen.getByPlaceholderText('Search with Google…');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(search).toHaveBeenCalledTimes(1);
  });
});
