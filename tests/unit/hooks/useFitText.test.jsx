import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest';
import { render, act } from '@testing-library/react';
import { useFitText, useFitLayout } from '../../../app/hooks/useFitText.js';

// jsdom has no layout, canvas text, ResizeObserver or font set, so those four
// are stood in for. Letters are half an em wide, and twice that while the web
// font is missing, the way a fallback face is wider than a condensed one.
const observers = [];
class FakeResizeObserver {
  constructor(callback) { this.callback = callback; this.observed = new Set(); observers.push(this); }
  observe(element) { this.observed.add(element); }
  unobserve(element) { this.observed.delete(element); }
  disconnect() { this.observed.clear(); }
}
const resize = (element, width, height) => act(() => {
  observers.forEach((o) => o.observed.has(element) && o.callback([{ target: element, contentRect: { width, height } }]));
});

let letterWidth;
let measured;
const context = {
  font: '',
  letterSpacing: '0px',
  measureText(text) {
    measured.push(text);
    const size = Number(this.font.match(/([\d.]+)px/)[1]);
    return {
      width: [...text].length * (size * letterWidth + parseFloat(this.letterSpacing)),
      fontBoundingBoxAscent: size,
      fontBoundingBoxDescent: size * 0.25,
      actualBoundingBoxAscent: size * 0.75,
      actualBoundingBoxDescent: /[gjpqy]/.test(text) ? size * 0.25 : 0,
    };
  },
};

class FakeFonts extends EventTarget {
  faces = [];
  [Symbol.iterator]() { return this.faces[Symbol.iterator](); }
}
const fonts = new FakeFonts();
const loadingFace = (family) => {
  const face = { family, status: 'loading' };
  face.loaded = new Promise((resolve) => { face.finish = () => { face.status = 'loaded'; resolve(face); }; });
  return face;
};

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
});
afterAll(() => {
  vi.unstubAllGlobals();
  delete document.fonts;
});
beforeEach(() => {
  letterWidth = 0.5;
  measured = [];
  fonts.faces = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const TYPE = { family: '"Test Face", sans-serif', weight: 600, lineHeight: 1, min: 10, max: 60 };

let results;
const Card = ({ text = 'one two', type = TYPE, width = 100, height = 100, style }) => {
  const [ref, fit] = useFitText(text, type);
  results.push(fit);
  return <div ref={ref} data-testid="box" style={{ width, height, ...style }}>{fit && <p style={fit.style}>{fit.text}</p>}</div>;
};
const sizes = () => [...new Set(results.filter(Boolean).map((r) => r.fontSize))];
beforeEach(() => { results = []; });

describe('useFitText', () => {
  it('never shows a size it has to correct: the first text painted is the fitted one', () => {
    const { container } = render(<Card />);
    const p = container.querySelector('p');
    // Two lines of 43 px plus 13 px for descenders is 99 of the 100 px.
    expect(p.textContent).toBe('one\ntwo');
    expect(p.style).toMatchObject({ fontSize: '43px', lineHeight: '1', fontWeight: '600', whiteSpace: 'pre' });
    expect(sizes()).toEqual([43]);
  });

  it('leaves the padding of the box out of the room for text', () => {
    render(<Card width={120} height={120} style={{ boxSizing: 'border-box', padding: 10 }} />);
    expect(sizes()).toEqual([43]);
  });

  it('refits when its box changes size and does nothing when it does not', () => {
    const { getByTestId } = render(<Card />);
    const renders = results.length;
    resize(getByTestId('box'), 100.2, 100);
    expect(results.length).toBe(renders);
    resize(getByTestId('box'), 100, 60);
    expect(results.at(-1).fontSize).toBeLessThan(43);
  });

  it('fits a new text in the same render, without reading the layout again', () => {
    const { rerender } = render(<Card />);
    const read = vi.spyOn(window, 'getComputedStyle');
    const renders = results.length;
    rerender(<Card text="a much longer line of text" />);
    expect(results.length).toBe(renders + 1);
    expect(results.at(-1).text.replace(/\n/g, ' ')).toBe('a much longer line of text');
    expect(read).not.toHaveBeenCalled();
  });

  it('returns the same object until something changes', () => {
    const { rerender } = render(<Card />);
    const before = results.at(-1);
    rerender(<Card />);
    expect(results.at(-1)).toBe(before);
  });

  it('shares one observer between all boxes and lets go of removed ones', () => {
    const { unmount } = render(<><Card /><Card /><Card /></>);
    expect(observers).toHaveLength(1);
    expect(observers[0].observed.size).toBe(3);
    unmount();
    expect(observers[0].observed.size).toBe(0);
  });

  it('measures capitals and letter spacing the way they are painted', () => {
    const type = { ...TYPE, uppercase: true, letterSpacing: 0.1, max: 12, maxLines: 1, height: Infinity };
    const { container } = render(<Card text="bbc world" type={type} />);
    expect(measured).toContain('BBC WORLD');
    expect(container.querySelector('p').style).toMatchObject({ textTransform: 'uppercase', letterSpacing: '0.1em' });
    expect(results.at(-1).text).toBe('bbc world');
  });

  it('shows nothing while the box has no size', () => {
    const { container } = render(<Card width={0} height={0} />);
    expect(container.querySelector('p')).toBe(null);
  });
});

describe('useFitText and web fonts', () => {
  it('waits for its own face, then shows the text once at the right size', async () => {
    const face = loadingFace('"Test Face"');
    fonts.faces = [face];
    letterWidth = 1;
    const { container } = render(<Card />);
    expect(container.querySelector('p')).toBe(null);
    letterWidth = 0.5;
    await act(async () => { face.finish(); await face.loaded; });
    expect(container.querySelector('p').style.fontSize).toBe('43px');
    expect(sizes()).toEqual([43]);
  });

  it('shows the text in the fallback face when the web font takes too long, and refits when it lands', async () => {
    vi.useFakeTimers();
    const face = loadingFace('Test Face');
    fonts.faces = [face];
    letterWidth = 1;
    const { container } = render(<Card />);
    act(() => { vi.advanceTimersByTime(150); });
    expect(container.querySelector('p').style.fontSize).toBe('33px');
    letterWidth = 0.5;
    await act(async () => { face.finish(); await face.loaded; });
    expect(container.querySelector('p').style.fontSize).toBe('43px');
  });

  it('does not wait for a face that other text is loading', () => {
    fonts.faces = [loadingFace('Another Face')];
    const { container } = render(<Card />);
    expect(container.querySelector('p')).not.toBe(null);
  });

  it('refits when a face arrives that the page did not know about yet', () => {
    letterWidth = 1;
    const { container } = render(<Card />);
    expect(container.querySelector('p').style.fontSize).toBe('33px');
    letterWidth = 0.5;
    act(() => { fonts.dispatchEvent(new Event('loadingdone')); });
    expect(container.querySelector('p').style.fontSize).toBe('43px');
  });

  it('never hides a text again once it has been shown', () => {
    const { container, getByTestId } = render(<Card />);
    fonts.faces = [loadingFace('Test Face')];
    resize(getByTestId('box'), 100, 60);
    expect(container.querySelector('p')).not.toBe(null);
  });
});

describe('useFitText: a text that fills its box', () => {
  // The middle of a line is 0.375 em above its baseline here, so capitals reach
  // 0.375 em up and down from it, and a tail 0.625 em down.
  const FILL = { family: '"Test Face", sans-serif', lineHeight: [1, 1.25], min: 10, max: 40 };

  it('trims the text to its letters, which then reach from edge to edge', () => {
    render(<Card text="north wins" type={FILL} width={100} height={78} />);
    const fit = results.at(-1);
    expect(fit.text).toBe('north\nwins');
    expect(fit.fontSize).toBe(40);
    expect(fit.lineHeight).toBeCloseTo(78 / 40 - 0.75, 5);
    const trim = (0.375 - fit.lineHeight / 2) * 40;
    expect(fit.style.marginBlock.split(' ').map(parseFloat)).toEqual([expect.closeTo(trim, 1), expect.closeTo(trim, 1)]);
    expect(fit.style).toMatchObject({ whiteSpace: 'pre', fontSize: 40, lineHeight: fit.lineHeight });
  });

  it('reads the letters as they are painted: capitals have no tails', () => {
    render(<Card text="gypsy" type={{ ...FILL, max: 20, uppercase: true }} />);
    expect(parseFloat(results.at(-1).style.marginBlock.split(' ')[1])).toBeCloseTo((0.375 - 0.5) * 20, 1);
  });

  it('leaves the style of other texts alone', () => {
    render(<Card />);
    expect(results.at(-1).style).not.toHaveProperty('marginBlock');
  });
});

describe('useFitLayout', () => {
  it('lays several texts out in one box, so a face can choose what to drop', () => {
    const Tile = () => {
      const [ref, view] = useFitLayout((fit, box) => {
        const small = { ...TYPE, max: 12 };
        const title = fit('one two three', { ...small, height: box.height - 20 });
        return { title, note: title ? fit('a note', { ...small, height: 20 }) : null };
      }, []);
      return <div ref={ref} style={{ width: 100, height: 60 }}>{view && <><p style={view.title.style}>{view.title.text}</p><i>{view.note.text}</i></>}</div>;
    };
    const { container } = render(<Tile />);
    expect(container.querySelector('p').textContent).toBe('one two three');
    expect(container.querySelector('i').textContent).toBe('a note');
  });

  it('can ask for a text only if it fits whole, and takes a missing text for no text', () => {
    let seen;
    const Tile = () => {
      const [ref] = useFitLayout((fit) => {
        const line = { ...TYPE, min: 10, max: 10, maxLines: 1 };
        seen = [fit.whole('one two', line)?.text, fit.whole('one two three four five six', line), fit('one two three four five six', line).shortened, fit(undefined, line), fit.whole(null, line)];
        return seen;
      }, []);
      return <div ref={ref} style={{ width: 60, height: 40 }} />;
    };
    render(<Tile />);
    expect(seen).toEqual(['one two', null, true, null, null]);
  });
});
