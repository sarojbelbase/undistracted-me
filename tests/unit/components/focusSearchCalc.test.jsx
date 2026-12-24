import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const search = vi.fn();
let query = '= 1920/2';
let suggestions = [];

vi.mock('../../../app/components/Search', () => ({
  useSearchCore: () => ({
    query,
    setQuery: () => {},
    engineId: 'google',
    engine: { id: 'google', label: 'Google' },
    handleCycleEngine: () => {},
    suggestions,
    setSuggestions: () => {},
    tabResults: [],
    pageResults: [],
    urlTarget: null,
    hasQuery: true,
    navigate: vi.fn(),
    search,
    skipNextFetch: () => {},
  }),
}));
vi.mock('../../../app/utilities/telemetry', () => ({ track: vi.fn(), TELEMETRY_EVENTS: {} }));
vi.mock('../../../app/utilities/index', () => ({ getTopSites: () => Promise.resolve([]) }));

const { SearchBar } = await import('../../../app/components/FocusMode/panels/SearchBar');

const { CommandPalette } = await import('../../../app/components/CommandPalette');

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
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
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

  it('lets an arrowed row win over an "=" sum', async () => {
    query = '= 1920/2';
    suggestions = ['sum help'];
    render(<SearchBar />);
    const input = screen.getByPlaceholderText('Search with Google…');
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(search).toHaveBeenCalledWith('sum help');
    expect(writeText).not.toHaveBeenCalled();
    suggestions = [];
  });

  it('copies once on a click, from a pointer, keyboard or assistive tech', async () => {
    query = '1200*3';
    render(<SearchBar />);
    fireEvent.focus(screen.getByPlaceholderText('Search with Google…'));
    const row = screen.getByRole('button', { name: /equals 3,600/ });
    // mousedown is cancelled so the input keeps focus, and it does not copy.
    expect(fireEvent.mouseDown(row)).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(row); });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('3600');
  });

  it('copies the full value, not the rounded display', async () => {
    query = '= 123456789.12*1';
    render(<SearchBar />);
    const input = screen.getByPlaceholderText('Search with Google…');
    fireEvent.focus(input);
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(writeText).toHaveBeenCalledWith('123456789.12');
  });

  it('announces the answer and "Copied" politely without moving focus', async () => {
    query = '= 1920/2';
    render(<SearchBar />);
    const input = screen.getByPlaceholderText('Search with Google…');
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toBeEmptyDOMElement();
    act(() => input.focus());
    expect(status).toHaveTextContent('1920/2 equals 960');
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(status).toHaveTextContent('Copied');
    expect(input).toHaveFocus();
  });
});

describe('command palette calculator', () => {
  const writeText = vi.fn(() => Promise.resolve());
  beforeEach(() => {
    search.mockClear();
    writeText.mockClear();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });
  const enter = () => act(async () => {
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Search the web' }), { key: 'Enter' });
  });

  it('copies on Enter after "=" and stays open', async () => {
    query = '= 1920/2';
    const onClose = vi.fn();
    render(<CommandPalette onClose={onClose} />);
    await enter();
    expect(writeText).toHaveBeenCalledWith('960');
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('searches on Enter when the sum has no "="', async () => {
    query = '1200*3';
    render(<CommandPalette onClose={() => {}} />);
    expect(screen.getByText('3,600')).toBeInTheDocument();
    await enter();
    expect(search).toHaveBeenCalledTimes(1);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies the full value', async () => {
    query = '= 1000000000000000*2';
    render(<CommandPalette onClose={() => {}} />);
    await enter();
    expect(writeText).toHaveBeenCalledWith('2000000000000000');
  });

  it('gives the answer row the menuitem role and announces it', async () => {
    query = '1200*3';
    render(<CommandPalette onClose={() => {}} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('1200*3 equals 3,600');
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: /equals 3,600/ })); });
    expect(status).toHaveTextContent('Copied');
  });
});
