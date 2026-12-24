import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { stubTextLayout } from '../helpers/textLayout.js';

global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

const FEEDS = [
  { label: 'One', url: 'https://one.test/rss' },
  { label: 'Two', url: 'https://two.test/rss' },
];
const KEY = FEEDS.map((f) => f.url).join('|');
const SETTINGS = { sourceMode: 'all', activeFeedIds: [], customFeeds: FEEDS.map((f) => ({ ...f, active: true })) };
const story = (title, minutes = 5) => ({
  title, source: 'One', link: `https://one.test/${encodeURIComponent(title)}`, isoDate: new Date(Date.now() - minutes * 60_000).toISOString(),
});

/** A new tab: fresh modules, so nothing is left in memory from the tab before. */
async function newTab({ saved, answer }) {
  vi.resetModules();
  cleanup();
  vi.stubGlobal('fetch', vi.fn(answer));
  if (saved) localStorage.setItem('um_datahub', JSON.stringify({ rss: saved }));
  vi.doMock('../../../app/widgets/useWidgetSettings', () => ({ useWidgetSettings: () => [SETTINGS, () => {}] }));
  const hub = await import('../../../app/data/dataHub');
  const { Widget } = await import('../../../app/widgets/rss/Widget');
  const { WidgetSizeContext } = await import('../../../app/widgets/WidgetSizeContext');
  const open = () => render(<WidgetSizeContext.Provider value={{ cols: 2, rows: 2, tier: 'm' }}><Widget id="rss" /></WidgetSizeContext.Provider>);
  return { hub, open };
}
const ok = (items) => Promise.resolve(new Response(JSON.stringify({ items }), { status: 200 }));
const never = () => new Promise(() => {});

beforeEach(() => {
  localStorage.clear();
  stubTextLayout({ '.rss-marquee__title': [200, 129], '.rss-marquee__source': [120, 20] });
});
afterEach(async () => {
  await new Promise((done) => { setTimeout(done, 120); }); // the store saves after 100 ms
  vi.unstubAllGlobals();
  vi.doUnmock('../../../app/widgets/useWidgetSettings');
  vi.restoreAllMocks();
});

describe('News in a new tab', () => {
  it('shows the saved headlines when another widget has already read the store', async () => {
    const { hub, open } = await newTab({ saved: { data: [story('Saved headline')], feedsKey: KEY, updatedAt: Date.now() }, answer: never });
    await hub.readEntry('weather'); // the weather widget was first
    open();
    await waitFor(() => expect(screen.getByLabelText('Saved headline')).toBeTruthy());
    expect(screen.queryByText('No headlines yet')).toBeNull();
  });

  it('shows the saved headlines when it reads the store itself', async () => {
    const { open } = await newTab({ saved: { data: [story('Saved headline')], feedsKey: KEY, updatedAt: Date.now() }, answer: never });
    open();
    await waitFor(() => expect(screen.getByLabelText('Saved headline')).toBeTruthy());
  });

  it('asks again when the saved list is empty', async () => {
    const { open } = await newTab({ saved: { data: [], feedsKey: KEY, updatedAt: Date.now() }, answer: () => ok([story('Fresh headline')]) });
    open();
    await waitFor(() => expect(screen.getByLabelText('Fresh headline')).toBeTruthy());
  });

  it('shows old headlines at once and loads new ones behind them', async () => {
    const saved = { data: [story('From Two', 1400), story('Yesterday', 1500)], feedsKey: KEY, updatedAt: Date.now() - 24 * 3_600_000 };
    let answer;
    const { hub, open } = await newTab({
      saved,
      // The second feed is down: its saved story stays.
      answer: (url) => (String(url).includes('two.test') ? Promise.resolve(new Response('{}', { status: 502 })) : new Promise((done) => { answer = done; })),
    });
    open();
    await waitFor(() => expect(screen.getByLabelText('From Two')).toBeTruthy());
    await waitFor(() => expect(answer).toBeTruthy());
    answer(new Response(JSON.stringify({ items: [story('This minute', 1)] }), { status: 200 }));
    await waitFor(() => expect(screen.getByLabelText('This minute')).toBeTruthy());
    expect(hub.getEntrySnapshot('rss').data.map((s) => s.title)).toEqual(['This minute', 'From Two', 'Yesterday']);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('leaves fresh headlines alone', async () => {
    const { open } = await newTab({ saved: { data: [story('Saved headline')], feedsKey: KEY, updatedAt: Date.now() - 60_000 }, answer: never });
    open();
    await waitFor(() => expect(screen.getByLabelText('Saved headline')).toBeTruthy());
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says it when no feed answers and saves nothing', async () => {
    const { hub, open } = await newTab({ answer: () => Promise.resolve(new Response('{}', { status: 502 })) });
    open();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy());
    expect(hub.getEntrySnapshot('rss')).toBeUndefined();
  });
});
