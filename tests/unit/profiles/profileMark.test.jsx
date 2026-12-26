/** The mark of a profile: its glyph, or the picture of its Google account. */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfileMark } from '../../../app/components/ui/ProfileMark';

const PIC = 'https://example.com/asha.png';
const show = (props) => render(<ProfileMark icon="picture" hex="#123456" {...props} />);
const goOffline = (off) => act(() => { window.dispatchEvent(new Event(off ? 'offline' : 'online')); });
const mark = (view) => view.container.firstChild;

afterEach(() => {
  cleanup();
  goOffline(false);
});

describe('ProfileMark', () => {
  it('is a square of the glyph size, hidden from screen readers', () => {
    for (const [size, px] of [['sm', 16], ['md', 20], ['lg', 32]]) {
      const el = mark(show({ icon: 'book', size }));
      expect(el.getAttribute('aria-hidden')).toBe('true');
      expect([el.style.width, el.style.height]).toEqual([`${px}px`, `${px}px`]);
      expect(el.querySelector('svg').getAttribute('width')).toBe(String(px));
      cleanup();
    }
  });

  it('shows the picture without telling Google which page asked', () => {
    const img = mark(show({ picture: PIC })).querySelector('img');
    expect(img.getAttribute('src')).toBe(PIC);
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it('shows a glyph without a picture and for any other icon', () => {
    for (const props of [{ picture: null }, { icon: 'book', picture: PIC }]) {
      const el = mark(show(props));
      expect(el.querySelector('img')).toBeNull();
      expect(el.querySelector('svg')).toBeTruthy();
      cleanup();
    }
  });

  it('falls back when the picture will not load and tries a new one', () => {
    const view = show({ picture: PIC });
    fireEvent.error(view.container.querySelector('img'));
    expect(view.container.querySelector('img')).toBeNull();
    expect(view.container.querySelector('svg')).toBeTruthy();
    view.rerender(<ProfileMark icon="picture" hex="#123456" picture={`${PIC}?2`} />);
    expect(view.container.querySelector('img').getAttribute('src')).toBe(`${PIC}?2`);
  });

  it('shows the glyph offline and the picture again once back', () => {
    const view = show({ picture: PIC });
    goOffline(true);
    expect(view.container.querySelector('img')).toBeNull();
    goOffline(false);
    expect(view.container.querySelector('img')).toBeTruthy();
  });
});
