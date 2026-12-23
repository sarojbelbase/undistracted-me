import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { stubTextLayout, heightOf } from '../helpers/textLayout.js';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext';

global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

import { Widget } from '../../../app/widgets/dateToday/Widget';

const show = (width, language = 'en') => {
  localStorage.setItem('widgetSettings_date', JSON.stringify({ language }));
  stubTextLayout({ '.um-glance': [width, 80] });
  return render(<WidgetSizeContext.Provider value={{ cols: 2, rows: 1, tier: 's' }}><Widget id="date" /></WidgetSizeContext.Provider>).container;
};
const flat = (el) => el.textContent.replace(/\s+/g, ' ');

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: new Date(2026, 8, 30, 9), toFake: ['Date'] }); // the longest date there is
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Date Today 2x1', () => {
  it.each([130, 160, 200, 260])('shows the whole date and the week in %i px', (width) => {
    const box = show(width);
    const [day, weekday, month] = ['value', 'label', 'sub'].map((part) => box.querySelector(`.um-glance__${part}`));
    expect([day, weekday, month].map(flat)).toEqual(['30', 'Wednesday', 'September 2026']);
    expect(heightOf([weekday, month], 6) + 6 + 6).toBeLessThanOrEqual(80.1); // the dots and the gap above them
    const dots = box.querySelectorAll('.um-datestrip__dot');
    expect(dots).toHaveLength(7);
    expect([...dots].findIndex((dot) => dot.className.includes('--today'))).toBe(3);
  });

  it('is read out as one date', () => {
    const strip = show(200).querySelector('.um-glance');
    expect(strip).toHaveAttribute('role', 'img');
    expect(strip).toHaveAttribute('aria-label', 'Wednesday, September 30, 2026');
  });

  it('shows the Nepali date whole', () => {
    const box = show(130, 'ne');
    for (const part of ['label', 'sub']) {
      const text = box.querySelector(`.um-glance__${part}`);
      expect(text.title).toBe('');
      expect(text.style.visibility).toBe('');
    }
  });
});
