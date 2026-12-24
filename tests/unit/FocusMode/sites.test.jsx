import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

vi.mock('../../../app/utilities/notchMirrors', () => ({ writeNotchBookmarks: vi.fn() }));
const fillOf = {};
vi.mock('../../../app/components/ui/FaviconIcon', async () => {
  const { useEffect } = await import('react');
  return {
    FaviconIcon: ({ url, onColor }) => {
      useEffect(() => { onColor?.(fillOf[url] ?? null); }, [url, onColor]);
      return <span data-testid="favicon" data-url={url} />;
    },
  };
});
let top = [];
vi.mock('../../../app/utilities/index', async (orig) => ({ ...(await orig()), getTopSites: () => Promise.resolve(top) }));
const blocked = new Set();
vi.mock('../../../app/utilities/siteBlocker', () => ({ isBlocked: (url) => blocked.has(url) }));

const { Sites, SITES_COPY } = await import('../../../app/components/FocusMode/panels/Sites');
const { focusSites, MAX_FOCUS_SITES } = await import('../../../app/components/FocusMode/panels/siteList');
const { siteRowsFor } = await import('../../../app/components/FocusMode/panels/siteRows');
const { loadBookmarks } = await import('../../../app/data/sharedBookmarks');
const { useSettingsStore } = await import('../../../app/store');

const seed = (list) => localStorage.setItem('um_bookmarks', JSON.stringify(list));
const flush = () => act(async () => { await Promise.resolve(); });

describe('focusSites', () => {
  it('puts bookmarks first, fills with top sites, skips repeats and hidden ones', () => {
    const list = focusSites(
      [{ url: 'https://github.com/me', title: 'My GitHub' }],
      [
        { url: 'https://www.github.com/', title: 'GitHub: Let us build' },
        { url: 'https://mail.google.com/', title: 'Inbox (3)' },
        { url: 'https://news.ycombinator.com/', title: 'Hacker News' },
      ],
      ['https://news.ycombinator.com/'],
    );
    expect(list.map((s) => [s.name, s.kind])).toEqual([
      ['My GitHub', 'bookmark'],
      ['Mail', 'top'],
    ]);
  });

  it('names a site like Top sites does when nobody gave it a name', () => {
    const list = focusSites(
      [{ url: 'https://www.youtube.com', title: '' }, { url: 'https://github.com', title: 'github.com' }, { url: 'figma.com', title: 'Drawings' }, { url: 'reddit.com' }],
      [{ url: 'https://claude.ai/new', title: 'New chat' }],
    );
    expect(list.map((s) => s.name)).toEqual(['Youtube', 'Github', 'Drawings', 'Reddit', 'Claude']);
  });

  it('shows one tile for an address saved with or without scheme and trailing slash', () => {
    const list = focusSites(
      [{ url: 'https://github.com', title: 'A' }, { url: 'https://github.com/', title: 'B' }, { url: 'http://github.com', title: 'C' }],
      [{ url: 'http://github.com/' }],
    );
    expect(list.map((s) => s.url)).toEqual(['https://github.com']);
  });

  it(`stops at ${MAX_FOCUS_SITES}`, () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ url: `https://s${i}.com` }));
    expect(focusSites(many, [])).toHaveLength(MAX_FOCUS_SITES);
  });
});

describe('focusSites repeats', () => {
  it('keeps every bookmarked page, even on one host, and only repeats of a top site go', () => {
    const list = focusSites(
      [{ url: 'https://github.com/me', title: 'Me' }, { url: 'https://github.com/work', title: 'Work' }, { url: 'https://github.com/me', title: 'Again' }],
      [{ url: 'https://github.com/' }, { url: 'https://a.com/1' }, { url: 'https://www.a.com/2' }],
    );
    expect(list.map((s) => s.url)).toEqual(['https://github.com/me', 'https://github.com/work', 'https://a.com/1']);
  });
});

describe('siteRowsFor', () => {
  it('matches anywhere in the address, not only the host', () => {
    const rows = siteRowsFor('pulls', {
      bookmarks: [{ url: 'https://github.com/me/pulls', title: 'Mine' }],
      topSites: [{ url: 'https://gitlab.com/pulls', title: 'Lab' }],
      pages: [{ url: 'https://a.com/x?tab=pulls', title: 'Page' }],
    });
    expect(rows.map((r) => r.title)).toEqual(['Mine', 'Lab', 'Page']);
  });

  it('does not match on the scheme every address has', () => {
    expect(siteRowsFor('http', { bookmarks: [{ url: 'https://a.com', title: 'A' }] })).toEqual([]);
  });

  it('finds a bookmark from a pasted address with its scheme', () => {
    const rows = siteRowsFor('https://github.com/me', { bookmarks: [{ url: 'https://github.com/me', title: 'Mine' }] });
    expect(rows.map((r) => r.title)).toEqual(['Mine']);
  });

  it('matches nothing for a bare scheme, pasted alone', () => {
    const bookmarks = [{ url: 'https://a.com', title: 'A' }];
    expect(siteRowsFor('https://', { bookmarks })).toEqual([]);
    expect(siteRowsFor('http://', { bookmarks })).toEqual([]);
  });

  it('lists an address saved in two forms once', () => {
    const rows = siteRowsFor('github', {
      bookmarks: [{ url: 'https://github.com', title: 'GitHub' }],
      topSites: [{ url: 'http://github.com/' }],
    });
    expect(rows.map((r) => r.pill)).toEqual(['Bookmark']);
  });

  it('matches bookmarks, top sites and visited pages in that order, once each', () => {
    const rows = siteRowsFor('git', {
      bookmarks: [{ url: 'https://github.com/me', title: 'Repos' }],
      topSites: [{ url: 'https://github.com/me', title: 'GitHub' }, { url: 'https://gitlab.com/', title: 'GitLab' }],
      pages: [{ url: 'https://git-scm.com/docs', title: 'Git docs' }],
    });
    expect(rows.map((r) => [r.title, r.pill])).toEqual([
      ['Repos', 'Bookmark'], ['GitLab', 'Visit'], ['Git docs', 'History'],
    ]);
  });

  it('shows nothing for an empty query', () => {
    expect(siteRowsFor('  ', { bookmarks: [{ url: 'https://a.com' }] })).toEqual([]);
  });
});

describe('Focus Mode site tiles', () => {
  beforeEach(() => {
    localStorage.clear();
    blocked.clear();
    top = [];
    useSettingsStore.setState({ canvasBg: { type: 'solid', orbId: 'accent', url: null } });
  });

  it('shows site icons, opening in this tab', async () => {
    seed([{ url: 'https://github.com', title: 'GitHub' }]);
    render(<Sites />);
    await flush();
    const link = screen.getByRole('link', { name: 'GitHub' });
    expect(link).toHaveAttribute('href', 'https://github.com');
    expect(link).not.toHaveAttribute('target');
    expect(screen.getByTestId('favicon')).toBeInTheDocument();
  });

  it.each([
    ['a plain background', { type: 'solid', orbId: 'accent', url: null }],
    ['a Theme background', { type: 'theme', palette: 'nord' }],
  ])('paints the whole tile with the color of its icon on %s', async (_, canvasBg) => {
    useSettingsStore.setState({ canvasBg });
    fillOf['https://github.com'] = '#ff0000';
    seed([{ url: 'https://github.com', title: 'GitHub' }]);
    const { container } = render(<Sites />);
    await flush();
    expect(screen.getByTestId('favicon')).toBeInTheDocument();
    expect(container.querySelector('.fm-site__tile').style.backgroundColor).toBe('rgb(255, 0, 0)');
  });

  it('paints a letter tile with the accent', async () => {
    seed([{ url: 'https://github.com', title: 'GitHub', iconMode: 'letter' }]);
    const { container } = render(<Sites />);
    await flush();
    expect(container.querySelector('.fm-site__tile').style.backgroundColor).toBe('var(--w-accent)');
  });

  it('fills up with top sites and hides one from its menu', async () => {
    top = [{ url: 'https://mail.google.com/', title: 'Inbox' }];
    render(<Sites />);
    await flush();
    const tile = screen.getByRole('link', { name: 'Mail' });
    fireEvent.contextMenu(tile, { clientX: 5, clientY: 5 });
    fireEvent.click(screen.getByText(SITES_COPY.hide));
    expect(screen.queryByRole('link', { name: 'Mail' })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('hidden_top_sites'))).toEqual(['https://mail.google.com/']);
  });

  it('removes a bookmark from its menu', async () => {
    seed([{ url: 'https://github.com', title: 'GitHub' }]);
    render(<Sites />);
    await flush();
    fireEvent.contextMenu(screen.getByRole('link', { name: 'GitHub' }), { clientX: 5, clientY: 5 });
    fireEvent.click(screen.getByText(SITES_COPY.remove));
    expect(loadBookmarks()).toEqual([]);
  });

  it('dims a site that is blocked now', async () => {
    seed([{ url: 'https://reddit.com', title: 'Reddit' }]);
    blocked.add('https://reddit.com');
    render(<Sites />);
    await flush();
    expect(screen.getByRole('link', { name: SITES_COPY.blocked('Reddit') })).toHaveClass('is-blocked');
  });

  it('offers to add a site while there is room', async () => {
    render(<Sites />);
    await flush();
    expect(screen.getByRole('button', { name: SITES_COPY.add })).toBeInTheDocument();
  });

  it('keeps the + tile by showing 9 sites while there is room for a bookmark', async () => {
    top = Array.from({ length: 12 }, (_, i) => ({ url: `https://s${i}.com/` }));
    render(<Sites />);
    await flush();
    expect(screen.getAllByRole('link')).toHaveLength(MAX_FOCUS_SITES - 1);
    expect(screen.getByRole('button', { name: SITES_COPY.add })).toBeInTheDocument();
  });

  it('shows 10 sites and no + tile once 10 bookmarks are saved', async () => {
    seed(Array.from({ length: 10 }, (_, i) => ({ url: `https://s${i}.com`, title: `S${i}` })));
    render(<Sites />);
    await flush();
    expect(screen.getAllByRole('link')).toHaveLength(MAX_FOCUS_SITES);
    expect(screen.queryByRole('button', { name: SITES_COPY.add })).not.toBeInTheDocument();
  });

  const openMenuOn = (name) => {
    const tile = screen.getByRole('link', { name });
    tile.focus();
    fireEvent.contextMenu(tile, { clientX: 5, clientY: 5 });
    return tile;
  };
  const two = [{ url: 'https://a.com', title: 'A' }, { url: 'https://b.com', title: 'B' }];

  it('gives focus back to its tile when the menu closes', async () => {
    seed(two);
    render(<Sites />);
    await flush();
    const tile = openMenuOn('B');
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    await flush();
    expect(document.activeElement).toBe(tile);
  });

  it('gives focus to the next tile after a removal', async () => {
    seed(two);
    render(<Sites />);
    await flush();
    openMenuOn('A');
    fireEvent.click(screen.getByText(SITES_COPY.remove));
    await flush();
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'B' }));
  });
});
