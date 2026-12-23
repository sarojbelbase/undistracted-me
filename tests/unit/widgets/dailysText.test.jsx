import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { stubTextLayout } from '../helpers/textLayout.js';
import { dayIndex, dailysCacheKey } from '../../../app/widgets/dailys/useDailyPicks';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext';

vi.mock('../../../app/widgets/dailys/useDailyJoke', () => ({ useDailyJoke: () => ({ joke: null, loading: true }) }));
global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

import { Widget } from '../../../app/widgets/dailys/Widget';

let shown = 0;
const flat = (el) => el.textContent.replace(/(?<=\w-)\n/g, '').replace(/\s+/g, ' ').trim();
const show = ({ text, author, shortQuote, size = { cols: 2, rows: 2, tier: 'm' } }) => {
  localStorage.setItem(dailysCacheKey(dayIndex()), JSON.stringify({
    quote: { text, author, category: 'x' }, fact: { text: 'Honey never spoils.', category: 'x' }, shortQuote,
  }));
  return render(<WidgetSizeContext.Provider value={size}><Widget id={`dailys_${++shown}`} /></WidgetSizeContext.Provider>).container;
};

beforeEach(() => {
  localStorage.clear();
  stubTextLayout({ '.dailys-text-area': [190, 120], '.dailys-info': [122, 22], '.dailys-tile': [83, 77] });
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Dailys text', () => {
  it('shows every word of a long quote, symbols included', () => {
    const text = 'First they ignore you - then they laugh at you & fight you. Then you win, and nobody remembers how long it took or who said that it could not be done.';
    const box = show({ text, author: 'Nicholas Klein' }).querySelector('.dailys-text-area');
    expect(flat(box)).toBe(text);
    // Reading matter, not a control: a swipe may start on it.
    expect(box.querySelector('button')).toBeNull();
  });

  it('shows the badge beside an author when both fit', () => {
    const box = show({ text: 'Be brief.', author: 'Plato' });
    expect(flat(box.querySelector('.dailys-author'))).toBe('Plato');
    expect(box.querySelector('.dailys-badge').textContent).toBe('Quote');
  });

  it('gives a longer author the room of the badge, and a second line if needed', () => {
    const box = show({ text: 'Be brief.', author: 'Alice Roosevelt Longworth' });
    expect(flat(box.querySelector('.dailys-author'))).toBe('Alice Roosevelt Longworth');
    expect(box.querySelector('.dailys-badge')).toBeNull();
  });

  it('keeps the badge on a line without an author', () => {
    const box = show({ text: 'Be brief.', author: 'Plato' });
    fireEvent.click(screen.getByLabelText('Switch to Fact'));
    expect(flat(box.querySelector('.dailys-text-area'))).toBe('Honey never spoils.');
    expect(box.querySelector('.dailys-badge').textContent).toBe('Fact');
  });

  it('shows a whole short quote, with its author, when today’s cannot fit', () => {
    const text = 'A long line that goes on and on. '.repeat(20);
    const card = show({ text, author: 'Long Winded', shortQuote: { text: 'Be brief.', author: 'Plato' } });
    expect(flat(card.querySelector('.dailys-text-area'))).toBe('Be brief.');
    expect(flat(card.querySelector('.dailys-author'))).toBe('Plato');
  });

  it('waits for the joke without an ellipsis', () => {
    const box = show({ text: 'Be brief.', author: 'Plato' });
    fireEvent.click(screen.getByLabelText('Switch to Joke'));
    expect(flat(box.querySelector('.dailys-text-area'))).toMatch(/fetching today/);
    expect(box.textContent).not.toMatch(/\u2026|\.\.\./);
  });
});

describe('Dailys 1x1 tile', () => {
  const tile = (text, shortQuote) => show({ text, shortQuote, author: 'Nobody', size: { cols: 1, rows: 1, tier: 'xs' } }).querySelector('.dailys-tile');

  it('keeps a long line whole', () => {
    const text = 'Be yourself, everyone else is already taken, as Oscar Wilde never said';
    expect(flat(tile(text))).toBe(text);
  });

  it('shows the day’s short quote whole rather than part of a long one', () => {
    const text = 'We hold these truths to be self-evident, that all men are created equal, that they are endowed by their Creator with certain unalienable Rights';
    const box = tile(text, { text: 'Be brief.', author: 'Plato' });
    expect(flat(box)).toBe('Be brief.');
    expect(box.querySelector('p').title).toBe('');
  });

  it('ends at a whole clause and offers the full line when nothing shorter is at hand', () => {
    const text = 'We hold these truths to be self-evident, that all men are created equal, that they are endowed by their Creator with certain unalienable Rights';
    const box = tile(text);
    expect(flat(box)).toBe('We hold these truths to be self-evident, that all men are created equal');
    expect(box.querySelector('p').title).toBe(text);
  });
});
