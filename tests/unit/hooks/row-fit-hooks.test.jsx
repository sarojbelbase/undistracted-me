import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { useRef } from 'react';
import { useWholeRows } from '../../../app/widgets/useWholeRows.js';
import { useFitRows } from '../../../app/widgets/events/useFitRows.js';

// jsdom has no layout and no ResizeObserver, so both are stood in for: boxes come
// from `data-top` / `data-bottom` attributes and every ResizeObserver is recorded.
let observers;
class FakeResizeObserver {
  constructor(cb) { this.cb = cb; this.observed = []; observers.push(this); }
  observe(el) { this.observed.push(el); }
  disconnect() { this.observed = []; }
}
const boxOf = (el) => ({
  top: Number(el.dataset.top ?? 0),
  bottom: Number(el.dataset.bottom ?? 0),
  height: Number(el.dataset.bottom ?? 0) - Number(el.dataset.top ?? 0),
});

const WholeRowsList = ({ rows }) => {
  const ref = useRef(null);
  useWholeRows(ref, true, [rows.length]);
  return (
    <ul ref={ref} data-top="0" data-bottom="100">
      {rows.map((r) => <li key={r.id} data-top={r.top} data-bottom={r.bottom}>{r.id}</li>)}
    </ul>
  );
};

const FitRowsList = ({ rows }) => {
  const ref = useRef(null);
  useFitRows(ref, rows.length, undefined, true);
  return (
    <ul ref={ref} data-height="100">
      {rows.map((r) => <li key={r.id} data-top={r.top} data-height={r.bottom - r.top}>{r.id}</li>)}
    </ul>
  );
};

beforeEach(() => {
  observers = [];
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    const b = boxOf(this);
    return { ...b, left: 0, right: 0, width: 0, x: 0, y: b.top, toJSON() {} };
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return Number(this.dataset.height ?? 0); } });
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get() { return Number(this.dataset.top ?? 0); } });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return Number(this.dataset.height ?? 0); } });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete HTMLElement.prototype.clientHeight;
  delete HTMLElement.prototype.offsetTop;
  delete HTMLElement.prototype.offsetHeight;
});

const rowsFit = [
  { id: 'a', top: 0, bottom: 40 },
  { id: 'b', top: 40, bottom: 80 },
  { id: 'c', top: 80, bottom: 120 },
];

describe('useWholeRows', () => {
  it('hides the rows that would be cut by the bottom edge', () => {
    const { container } = render(<WholeRowsList rows={rowsFit} />);
    const li = container.querySelectorAll('li');
    expect(li[0].style.display).toBe('');
    expect(li[1].style.display).toBe('');
    expect(li[2].style.display).toBe('none');
  });

  it('watches every row, so a row that grows later hides the rows it pushes out', () => {
    const rows = [
      { id: 'a', top: 0, bottom: 40 },
      { id: 'b', top: 40, bottom: 80 },
      { id: 'c', top: 80, bottom: 100 },
    ];
    const { container } = render(<WholeRowsList rows={rows} />);
    const li = [...container.querySelectorAll('li')];
    expect(li.every((el) => el.style.display === '')).toBe(true);
    // Every row is under observation, not just the list box.
    expect(observers.some((o) => li.every((el) => o.observed.includes(el)))).toBe(true);
    // Row b wraps to more lines (for example a button appears beside its title).
    li[1].dataset.bottom = '95';
    li[2].dataset.top = '95';
    li[2].dataset.bottom = '115';
    act(() => { observers.forEach((o) => o.cb([])); });
    expect(li[1].style.display).toBe('');
    expect(li[2].style.display).toBe('none');
  });
});

describe('useFitRows', () => {
  it('keeps the first row even when it is taller than the box', () => {
    const rows = [
      { id: 'a', top: 0, bottom: 130 },
      { id: 'b', top: 130, bottom: 170 },
    ];
    const { container } = render(<FitRowsList rows={rows} />);
    const li = container.querySelectorAll('li');
    expect(li[0].style.display).toBe('');
    expect(li[1].style.display).toBe('none');
  });

  it('hides the rows that would be cut by the bottom edge', () => {
    const { container } = render(<FitRowsList rows={rowsFit} />);
    const li = container.querySelectorAll('li');
    expect(li[1].style.display).toBe('');
    expect(li[2].style.display).toBe('none');
  });

  it('watches every row, so a row that grows later hides the rows it pushes out', () => {
    const rows = [
      { id: 'a', top: 0, bottom: 40 },
      { id: 'b', top: 40, bottom: 80 },
      { id: 'c', top: 80, bottom: 100 },
    ];
    const { container } = render(<FitRowsList rows={rows} />);
    const li = [...container.querySelectorAll('li')];
    expect(li.every((el) => el.style.display === '')).toBe(true);
    expect(observers.some((o) => li.every((el) => o.observed.includes(el)))).toBe(true);
    li[1].dataset.height = '55';
    li[2].dataset.top = '95';
    act(() => { observers.forEach((o) => o.cb([])); });
    expect(li[2].style.display).toBe('none');
  });
});

describe('a list that stops being fitted', () => {
  it.each([['useWholeRows', useWholeRows], ['useFitRows', useFitRows]])('%s shows every row again', (name, hook) => {
    const List = ({ on }) => {
      const ref = useRef(null);
      if (hook === useWholeRows) useWholeRows(ref, on);
      else useFitRows(ref, 2, undefined, on);
      return (
        <ul ref={ref} data-bottom="100">
          <li data-bottom="50">a</li>
          <li data-top="150" data-bottom="200">b</li>
        </ul>
      );
    };
    const { container, rerender } = render(<List on />);
    const last = () => container.querySelectorAll('li')[1].style.display;
    Object.defineProperty(container.querySelector('ul'), 'clientHeight', { value: 100 });
    Object.defineProperties(container.querySelectorAll('li')[1], { offsetTop: { value: 150 }, offsetHeight: { value: 50 } });
    act(() => { observers.at(-1).cb([]); });
    expect(last()).toBe('none');
    rerender(<List on={false} />);
    expect(last()).toBe('');
  });
});
