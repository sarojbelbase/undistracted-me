import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { stubTextLayout } from '../helpers/textLayout.js';

const feed = vi.hoisted(() => ({ items: [], loading: false, error: null, refreshedAt: null, refresh: () => {} }));
vi.mock('../../../app/widgets/rss/useRssMulti', () => ({ useRssMulti: () => feed }));
global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

import { Widget } from '../../../app/widgets/rss/Widget';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext';

const story = (title, source = 'BBC World', i = 0) => ({ title, source, link: `https://example.com/${i}/${encodeURIComponent(title)}`, isoDate: new Date(Date.now() - 14 * 60_000).toISOString() });
const flat = (el) => el.textContent.replace(/\s+/g, ' ').trim();
/** Headlines arrive after the first render, as they do from the cache. */
const renderFeed = (items, size = { cols: 2, rows: 2, tier: 'm' }) => {
  const widget = () => <WidgetSizeContext.Provider value={size}><Widget id="rss" /></WidgetSizeContext.Provider>;
  feed.items = [];
  const view = render(widget());
  feed.items = items;
  view.rerender(widget());
  return view;
};

beforeEach(() => {
  stubTextLayout({ '.rss-marquee__title': [200, 129], '.rss-marquee__source': [120, 20], '.rss-tile': [79, 73] });
});
afterEach(() => { vi.restoreAllMocks(); });

describe('RSS Spotlight', () => {
  it('paints the headline as the feed wrote it, symbols included', () => {
    const { container } = renderFeed([story('Johnson & Johnson - profits up | Retail')]);
    expect(flat(container.querySelector('.rss-marquee__title'))).toBe('Johnson & Johnson - profits up | Retail');
  });

  it('keeps its controls, and the keyboard focus on them, when the story changes', () => {
    const { container } = renderFeed([story('First story', 'BBC World', 1), story('Second story', 'The Guardian', 2), story('Third story', 'BBC World', 3)]);
    const next = screen.getByLabelText('Next story');
    next.focus();
    fireEvent.click(next);
    expect(flat(container.querySelector('.rss-marquee__title'))).toBe('Second story');
    expect(screen.getByLabelText('Next story')).toBe(next);
    expect(document.activeElement).toBe(next);
  });

  it('shortens a long source to whole words and keeps the full name in its tooltip', () => {
    const source = 'Benita Kolovos Victorian state correspondent';
    renderFeed([story('First story', source)]);
    const pill = screen.getByTitle(source);
    expect(source.startsWith(flat(pill))).toBe(true);
    expect(flat(pill)).toBe('Benita Kolovos');
  });
});

describe('RSS 1x1 tile', () => {
  const tile = (title, source) => {
    const { container } = renderFeed([story(title, source)], { cols: 1, rows: 1, tier: 'xs' });
    const button = container.querySelector('.rss-tile');
    return { button, meta: button.querySelector('.rss-tile__meta')?.textContent, title: flat(button.querySelector('.rss-tile__title')) };
  };

  it('names the feed and the time while both fit on their line', () => {
    expect(tile('Nepal wins', 'BBC')).toMatchObject({ meta: 'BBC \u00b7 14m ago', title: 'Nepal wins' });
  });

  it('drops the time first, then a feed name that is too long', () => {
    expect(tile('Nepal wins', 'The Guardian').meta).toBe('The Guardian');
    expect(tile('Nepal wins', 'Benita Kolovos Victorian state correspondent').meta).toBe('14m ago');
  });

  it('gives a long headline the whole tile before it leaves out a word', () => {
    const title = "Nepal wins the toss and bats first in the final at Lord's";
    expect(tile(title, 'BBC World')).toMatchObject({ meta: undefined, title });
  });

  it('offers the full headline when even the whole tile is too small', () => {
    const title = 'Government unveils sweeping plan to overhaul the national rail network after years of delays, cost overruns and mounting public frustration';
    const { button, title: shown } = tile(title, 'BBC World');
    expect(title.startsWith(shown)).toBe(true);
    expect(shown.length).toBeLessThan(title.length);
    expect(button.title).toBe(title);
    expect(button.getAttribute('aria-label')).toContain(title);
  });
});
