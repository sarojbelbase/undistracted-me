import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

vi.mock('../../../app/utilities/notchMirrors', () => ({ writeNotchBookmarks: vi.fn() }));
vi.mock('../../../app/components/ui/FaviconIcon', () => ({
  FaviconIcon: ({ url }) => <span data-testid="favicon" data-url={url} />,
}));
let top = [];
vi.mock('../../../app/utilities/index', () => ({ getTopSites: () => Promise.resolve(top) }));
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
      ['mail.google.com', 'top'],
    ]);
    expect(list[0].letter).toBe('M');
  });

  it(`stops at ${MAX_FOCUS_SITES}`, () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ url: `https://s${i}.com` }));
    expect(focusSites(many, [])).toHaveLength(MAX_FOCUS_SITES);
  });
});

describe('siteRowsFor', () => {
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

  it('shows letters in the theme accent with a Theme background', async () => {
    useSettingsStore.setState({ canvasBg: { type: 'theme', palette: 'nord' } });
    seed([{ url: 'https://github.com', title: 'GitHub' }]);
    const { container } = render(<Sites />);
    await flush();
    expect(screen.queryByTestId('favicon')).not.toBeInTheDocument();
    expect(container.querySelector('.fm-site__letter').textContent).toBe('G');
  });

  it('fills up with top sites and hides one from its menu', async () => {
    top = [{ url: 'https://mail.google.com/', title: 'Inbox' }];
    render(<Sites />);
    await flush();
    const tile = screen.getByRole('link', { name: 'mail.google.com' });
    fireEvent.contextMenu(tile, { clientX: 5, clientY: 5 });
    fireEvent.click(screen.getByText(SITES_COPY.hide));
    expect(screen.queryByRole('link', { name: 'mail.google.com' })).not.toBeInTheDocument();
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
});
