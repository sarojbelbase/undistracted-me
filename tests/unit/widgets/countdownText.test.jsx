import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { stubTextLayout, heightOf } from '../helpers/textLayout.js';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext';

global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

import { Widget } from '../../../app/widgets/countdown/Widget';

const [WIDTH, HEIGHT] = [160, 86];
const NAMES = [
  'Birthday',
  'Trip to Pokhara',
  'Flight to Pokhara with the whole family',
  'Submission deadline for the third revision of the report',
  'दशैं',
  'पोखरा यात्रा',
  'दशैंको छुट्टीमा सपरिवार पोखरा यात्रा',
];

const show = (title, days, size = { cols: 2, rows: 2, tier: 'm' }) => {
  const target = new Date(Date.now() + days * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  const targetDate = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
  localStorage.setItem('countdown_events', JSON.stringify([{ id: 'cd', title, targetDate, targetTime: '', repeat: 'none' }]));
  return render(<WidgetSizeContext.Provider value={size}><Widget id="cdn" /></WidgetSizeContext.Provider>).container;
};
const flat = (el) => el.textContent.replace(/\s+/g, ' ');

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date(2026, 5, 10, 9), toFake: ['Date'] });
  stubTextLayout({ '.cdn-content-wrap': [WIDTH, HEIGHT] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Countdown text', () => {
  const texts = (box) => ['.cdn-title-text', '.cdn-time-hero'].map((part) => box.querySelector(part));
  const size = (el) => parseFloat(el.style.fontSize);
  const widthOf = (el) => Math.max(...el.textContent.split('\n').map((line) => [...line.replace(/\p{Mn}/gu, '')].length))
    * size(el) * (0.5 + parseFloat(el.style.letterSpacing));

  it.each(NAMES)('shows the whole event name and fills the card: %s', (title) => {
    const [name, phrase] = texts(show(title, 4));
    expect(flat(name)).toBe(title);
    expect(phrase.textContent).toBe('in 4 days');
    const height = heightOf([name, phrase], 10);
    expect(height).toBeLessThanOrEqual(HEIGHT + 0.1);
    // Up and down, or from side to side when one word cannot get any larger.
    const isAsWide = widthOf(name) > WIDTH * 0.9 && widthOf(phrase) > WIDTH * 0.9;
    expect(isAsWide || height > HEIGHT * 0.85).toBe(true);
  });

  it('keeps the name in balance with the time', () => {
    for (const title of NAMES) {
      const [name, phrase] = texts(show(title, 4));
      expect(size(name)).toBeLessThanOrEqual(size(phrase) * 1.2 + 0.25);
      localStorage.clear();
    }
  });

  it('keeps the time on one line and lets a short name grow with it', () => {
    const [name, phrase] = texts(show('Exam', 193));
    expect(phrase.textContent).toBe('in 6 months');
    expect(widthOf(phrase)).toBeGreaterThan(WIDTH * 0.95);
    expect(size(name)).toBeGreaterThan(size(phrase));
  });

  it('sets a name that is too long for the normal face in the condensed one', () => {
    stubTextLayout({ '.cdn-content-wrap': [WIDTH, HEIGHT] }, { condensed: 0.28 });
    const title = 'Submission deadline for the third revision of the annual report, with the budget annex and the signed letters from partners';
    const [name] = texts(show(title, 4));
    expect(flat(name)).toBe(title);
    expect(name.style.fontFamily).toMatch(/League Gothic/);
  });

  it('lets the phrase fill the card when the event has no name', () => {
    const box = show('', 4);
    expect(box.querySelector('.cdn-title-text')).toBeNull();
    expect(box.querySelector('.cdn-time-hero').style.visibility).toBe('');
  });

  it('offers the full name when even the smallest type cannot hold it', () => {
    const title = Array(12).fill('Submission deadline for the revision').join(' ');
    const name = show(title, 4).querySelector('.cdn-title-text');
    expect(name.title).toBe(title);
    expect(name.textContent).not.toMatch(/\u2026|\.\.\./);
  });
});
