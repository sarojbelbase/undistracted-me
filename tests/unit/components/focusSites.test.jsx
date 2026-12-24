import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

vi.mock('../../../app/utilities/notchMirrors', () => ({ writeNotchBookmarks: vi.fn() }));
vi.mock('../../../app/components/ui/FaviconIcon', () => ({
  FaviconIcon: ({ url }) => <span data-testid="favicon" data-url={url} />,
}));

const blocked = new Set();
vi.mock('../../../app/utilities/siteBlocker', () => ({
  isBlocked: (url) => blocked.has(url),
}));

const { Sites, MAX_FOCUS_SITES, SITES_COPY } = await import('../../../app/components/FocusMode/panels/Sites');
const { loadBookmarks, addBookmark } = await import('../../../app/data/sharedBookmarks');

const seed = (list) => localStorage.setItem('um_bookmarks', JSON.stringify(list));

describe('Focus Mode bookmarked sites', () => {
  beforeEach(() => {
    localStorage.clear();
    blocked.clear();
  });

  it('shows only the add tile when there are no bookmarks', () => {
    render(<Sites />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByRole('button', { name: SITES_COPY.add })).toBeInTheDocument();
  });

  it('links each bookmark in this tab, with its name', () => {
    seed([
      { url: 'https://github.com', title: 'GitHub' },
      { url: 'https://news.ycombinator.com', title: '' },
    ]);
    render(<Sites />);
    const gh = screen.getByRole('link', { name: 'GitHub' });
    expect(gh).toHaveAttribute('href', 'https://github.com');
    expect(gh).not.toHaveAttribute('target');
    // A bookmark with no title falls back to its host name.
    expect(screen.getByRole('link', { name: 'news.ycombinator.com' })).toBeInTheDocument();
  });

  it(`caps the row at ${MAX_FOCUS_SITES} icons`, () => {
    seed(Array.from({ length: 12 }, (_, i) => ({ url: `https://site${i}.com`, title: `Site ${i}` })));
    render(<Sites />);
    expect(screen.getAllByRole('link')).toHaveLength(MAX_FOCUS_SITES);
  });

  it('marks a site that is blocked right now', () => {
    seed([{ url: 'https://reddit.com', title: 'Reddit' }]);
    blocked.add('https://reddit.com');
    render(<Sites />);
    expect(screen.getByRole('link', { name: SITES_COPY.blocked('Reddit') })).toBeInTheDocument();
  });

  it('removes a site from the right-click menu', () => {
    seed([{ url: 'https://github.com', title: 'GitHub' }]);
    render(<Sites />);
    fireEvent.contextMenu(screen.getByRole('link', { name: 'GitHub' }), { clientX: 10, clientY: 10 });
    fireEvent.click(screen.getByText(SITES_COPY.remove));
    expect(loadBookmarks()).toEqual([]);
    expect(screen.queryByRole('link', { name: 'GitHub' })).not.toBeInTheDocument();
  });

  it('picks up a bookmark added elsewhere', () => {
    render(<Sites />);
    act(() => { addBookmark({ url: 'https://example.com', title: 'Example' }); });
    expect(screen.getByRole('link', { name: 'Example' })).toBeInTheDocument();
  });

  it('hides the add tile once the shared list is full', () => {
    seed(Array.from({ length: 20 }, (_, i) => ({ url: `https://s${i}.com`, title: `S${i}` })));
    render(<Sites />);
    expect(screen.queryByRole('button', { name: SITES_COPY.add })).not.toBeInTheDocument();
  });

  it('opens the add dialog from the + tile', async () => {
    render(<Sites />);
    fireEvent.click(screen.getByRole('button', { name: SITES_COPY.add }));
    expect(await screen.findByText(SITES_COPY.addSubtitle)).toBeInTheDocument();
  });
});
