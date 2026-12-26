import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { stubTextLayout, heightOf } from '../helpers/textLayout.js';
import { GlanceTile } from '../../../app/components/ui/GlanceTile.jsx';

describe('GlanceTile', () => {
  it('shows the value, label and sub line', () => {
    render(<GlanceTile value="4" label="tasks" sub="next: Pay rent" />);
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('tasks')).toBeTruthy();
    expect(screen.getByText('next: Pay rent')).toBeTruthy();
  });
  it('is a button that fires onClick when given a handler', () => {
    const onClick = vi.fn();
    render(<GlanceTile value="4" label="tasks" onClick={onClick} ariaLabel="Open tasks" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open tasks' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it('is not a button without a handler', () => {
    render(<GlanceTile value="4" label="tasks" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('marks the row layout for strips', () => {
    const { container } = render(<GlanceTile value="4" label="tasks" row />);
    expect(container.firstChild.className).toContain('um-glance--row');
  });

  it('asks for what it opens on hover and on focus', () => {
    const onPreload = vi.fn();
    render(<GlanceTile value="4" label="tasks" onClick={() => {}} onPreload={onPreload} ariaLabel="Open tasks" />);
    const button = screen.getByRole('button', { name: 'Open tasks' });
    fireEvent.pointerEnter(button);
    fireEvent.focus(button);
    expect(onPreload).toHaveBeenCalledTimes(2);
  });
});

describe('GlanceTile text', () => {
  const TILE = [84, 73];
  const STRIP = [190, 80];
  beforeEach(() => stubTextLayout({ '.um-glance--row': STRIP, '.um-glance': TILE }));
  afterEach(() => { vi.restoreAllMocks(); });

  const show = (ui) => {
    const { container } = render(ui);
    const part = (name) => container.querySelector(`.um-glance__${name}`);
    return { value: part('value'), label: part('label'), sub: part('sub') };
  };
  const flat = (el) => el.textContent.replace(/\s+/g, ' ');
  const size = (el) => parseFloat(el.style.fontSize);
  const widthOf = (el) => Math.max(...el.textContent.split('\n').map((line) => [...line].length))
    * size(el) * (0.5 + parseFloat(el.style.letterSpacing));

  const LONG = [
    'Renew the travel insurance before Friday',
    'राहदानी नवीकरणको फारम आजै बुझाउने',
    'How to build a tiny house on a small budget',
  ];

  it.each(LONG)('shows all of a long last line in the room of the tile: %s', (sub) => {
    const { value, label, sub: last } = show(<GlanceTile value="4" label="tasks left" sub={sub} />);
    expect(flat(last)).toBe(sub);
    expect(size(last)).toBeGreaterThanOrEqual(10);
    const height = heightOf([value]) + 8 + heightOf([label, last], 6);
    expect(height).toBeLessThanOrEqual(TILE[1] + 0.1);
    expect(height).toBeGreaterThan(TILE[1] * 0.85);
  });

  it.each(LONG)('shows all of it in a strip as well, beside the number: %s', (sub) => {
    const { value, label, sub: last } = show(<GlanceTile row value="4" label="days until" sub={sub} />);
    expect(flat(last)).toBe(sub);
    expect(widthOf(value) + 16 + Math.max(widthOf(label), widthOf(last))).toBeLessThanOrEqual(STRIP[0] + 0.5);
    expect(heightOf([label, last], 6)).toBeLessThanOrEqual(STRIP[1] + 0.1);
  });

  it('fills the tile up to a thin rim, with short words and with a phrase', () => {
    for (const ui of [
      <GlanceTile value="24" label="Thursday" sub="December" />,
      <GlanceTile value="4" label="tasks left" sub="Call mum" />,
      <GlanceTile phrase value="Lunch" label="11:30 PM" />,
    ]) {
      const { value, label, sub } = show(ui);
      const high = heightOf([value]) + 8 + heightOf([label, sub].filter(Boolean), 6);
      const wide = Math.max(...[value, label, sub].filter(Boolean).map(widthOf));
      expect(high).toBeLessThanOrEqual(TILE[1] - 6 + 0.1);
      expect(wide).toBeLessThanOrEqual(TILE[0] - 2 + 0.5);
      expect(Math.max(high / TILE[1], wide / TILE[0])).toBeGreaterThan(0.85);
    }
  });

  it('gives the number the room that short words leave', () => {
    const short = show(<GlanceTile value="4" label="tasks left" sub="Call mum" />);
    const long = show(<GlanceTile value="4" label="tasks left" sub={LONG[0]} />);
    expect(size(short.value)).toBeGreaterThan(size(long.value));
    expect(size(long.value)).toBeGreaterThanOrEqual(20);
  });

  it('keeps short words on one line', () => {
    const { label, sub } = show(<GlanceTile value="4" label="tasks left" sub="Call mum" />);
    expect([label.textContent, sub.textContent]).toEqual(['tasks left', 'Call mum']);
  });

  it('wraps a phrase, never a number', () => {
    expect(show(<GlanceTile phrase value="Christopher Nolan" label="next week" />).value.textContent).toBe('Christopher\nNolan');
    const time = show(<GlanceTile value="11:30 AM" label="Design review with the platform team" />);
    expect(time.value.textContent).toBe('11:30 AM');
    expect(widthOf(time.value)).toBeLessThanOrEqual(TILE[0]);
  });

  it('shrinks the number of a strip before it breaks a word', () => {
    const { value, label } = show(<GlanceTile row value="25:00" label="Internationalization" />);
    expect(label.textContent).toBe('Internationalization');
    expect(widthOf(value) + 16 + widthOf(label)).toBeLessThanOrEqual(STRIP[0] + 0.5);
  });

  it('does not move while the value ticks', () => {
    const { container, rerender } = render(<GlanceTile row value="10:59" label="Focus" />);
    const value = container.querySelector('.um-glance__value');
    const before = value.getAttribute('style');
    rerender(<GlanceTile row value="11:00" label="Focus" />);
    expect(value.textContent).toBe('11:00');
    expect(value.getAttribute('style')).toBe(before);
  });

  it('never sets the last line larger than the label above it', () => {
    for (const sub of ['Call mum', ...LONG]) {
      const { label, sub: last } = show(<GlanceTile value="4" label="tasks left" sub={sub} />);
      expect(size(last)).toBeLessThanOrEqual(size(label));
    }
  });

  it('gives a strip to the value first, as long as the words keep a good size', () => {
    const { value, label, sub } = show(<GlanceTile row value="25:00" label="Start focus" sub="25 min" />);
    expect(size(value)).toBeGreaterThan(32);
    expect([label.textContent, sub.textContent]).toEqual(['Start focus', '25 min']);
    const long = show(<GlanceTile row value="25:00" label="Focus" sub={LONG[0]} />);
    expect(flat(long.sub)).toBe(LONG[0]);
    expect(size(long.sub)).toBeGreaterThanOrEqual(12);
  });

  it('sets the words beside a value in three lines at most, if they hold them', () => {
    const { label, value } = show(<GlanceTile row value="01:58" label="touch grass in the morning" />);
    expect(flat(label)).toBe('touch grass in the morning');
    expect(label.textContent.split('\n').length).toBeLessThanOrEqual(3);
    expect(size(value)).toBeGreaterThan(32);
  });

  it('breaks the words of a narrow strip rather than make the value tiny', () => {
    stubTextLayout({ '.um-glance--row': [150, 86] });
    const clock = show(<GlanceTile row value="02:12" label="touch grass in the morning" />);
    expect(size(clock.value)).toBeGreaterThan(30);
    expect(size(clock.label)).toBeLessThan(size(clock.value) / 2);
    const timer = show(<GlanceTile row value="25:00" label="Start focus" sub="25 min" />);
    expect(timer.sub.textContent).toBe('25 min');
    expect(size(timer.value)).toBeGreaterThan(30);
  });

  it('lets short words grow into the room that the value cannot use', () => {
    const strip = show(<GlanceTile row value="4" label="days until" sub="दशैं" />);
    expect(size(strip.label)).toBeGreaterThan(15);
    expect(size(strip.sub)).toBeGreaterThan(15);
    const tile = show(<GlanceTile value="6:30 AM" label="Lunch" />);
    expect(size(tile.label)).toBeGreaterThan(12);
    expect(size(tile.label)).toBeLessThan(size(tile.value) * 0.8);
  });

  it('sets a long Nepali name smaller before it leaves a word of it out', () => {
    const name = 'सिद्धिचरणकृष्णप्रसादनारायण श्रेष्ठाचार्य';
    const { value } = show(<GlanceTile phrase value={name} label="next week" sub="Birthday" />);
    expect(value.textContent.replace(/[\s-]/g, '')).toBe(name.replace(' ', ''));
  });

  it('sets a text that is too long for the normal face in the condensed one', () => {
    const text = 'Submission deadline for the revised report and the budget';
    for (const ui of [<GlanceTile value="4" label="tasks" sub={text} />, <GlanceTile phrase value={text} label="Note 1 of 3" />]) {
      const { value, sub } = show(ui);
      expect((sub ?? value).style.fontFamily).toMatch(/League Gothic/);
    }
    expect(show(<GlanceTile value="4" label="tasks" sub={LONG[0]} />).sub.style.fontFamily).toMatch(/^"?Google Sans/);
  });

  it('puts the number and its label on one line before it leaves a word of a long title out', () => {
    stubTextLayout({ '.um-glance': [70, 75] });
    const title = 'शुक्रबारअघि राहदानी नवीकरणको फारम बुझाउने';
    const tile = show(<GlanceTile value={3} label="tasks left" sub={title} />);
    expect(flat(tile.sub)).toBe(title);
    expect(tile.value).toBeNull();
    expect(tile.label.textContent).toBe('3 tasks left');
    expect(heightOf([tile.label, tile.sub], 6)).toBeLessThanOrEqual(75.1);
    expect(show(<GlanceTile value={3} label="tasks left" sub="Buy milk" />).value.textContent).toBe('3');
  });

  it('ends a text that cannot fit early, without an ellipsis, and keeps all of it in the title', () => {
    const sub = Array(9).fill('Renew the travel insurance').join(', ');
    const { sub: last } = show(<GlanceTile value="4" label="tasks left" sub={sub} />);
    expect(last.title).toBe(sub);
    expect(last.textContent).not.toMatch(/\u2026|\.\.\./);
    expect(show(<GlanceTile value="4" label="tasks" sub="Call mum" />).sub.title).toBe('');
  });
});
