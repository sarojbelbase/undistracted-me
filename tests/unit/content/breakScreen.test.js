/**
 * The Look Away break over a web page: when it comes, what it leaves usable
 * while the fog is in, and that it always goes again.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createBreakScreen } from '../../../app/content/breakScreen';
import { BREAK_READY, BREAK_FOG_MS, BREAK_STALE_MS } from '../../../app/constants/notch';

const URL_OF = (path) => `chrome-extension://test/${path}`;

let shadow;
let screens;

const host = () => document.getElementById('um-break');
const frame = () => shadow?.querySelector('iframe') ?? null;
const owed = (shownAt = null) => ({ dueAt: Date.now() - 1000, shownAt });
const stamped = () => chrome.storage.local.set.mock.calls.map(([v]) => v.lookaway_shown_at).filter(Boolean);
const cleared = () => chrome.storage.local.remove.mock.calls.length > 0;

/** The screen says it has drawn itself. */
const ready = () => window.dispatchEvent(new MessageEvent('message', { data: { type: BREAK_READY }, source: frame().contentWindow }));

const make = () => {
  const s = createBreakScreen();
  screens.push(s);
  return s;
};

beforeEach(() => {
  vi.useFakeTimers();
  screens = [];
  shadow = null;
  const attach = Element.prototype.attachShadow;
  vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function spy(init) {
    shadow = attach.call(this, init);
    return shadow;
  });
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  globalThis.chrome = {
    runtime: { id: 'test', getURL: URL_OF },
    storage: { local: { set: vi.fn(() => Promise.resolve()), remove: vi.fn(() => Promise.resolve()) } },
  };
});

afterEach(() => {
  screens.forEach((s) => s.destroy());
  document.body.innerHTML = '';
  delete document.fullscreenElement;
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete globalThis.chrome;
});

describe('break screen on a web page', () => {
  it('adds nothing while no break is owed', () => {
    make().sync(null);
    expect(host()).toBeNull();
  });

  it('frames the Look Away screen and stamps a start that leaves room for the fog', () => {
    make().sync(owed());
    expect(frame().getAttribute('src')).toBe(URL_OF('entries/lookaway.html'));
    expect(frame().getAttribute('allow')).toBe('fullscreen');
    expect(stamped()).toEqual([Date.now() + BREAK_FOG_MS]);
  });

  it('keeps the start another surface stamped', () => {
    make().sync(owed(Date.now() - 5000));
    expect(frame()).not.toBeNull();
    expect(stamped()).toEqual([]);
  });

  it('leaves the page usable while the fog comes in, then takes it over', () => {
    const input = document.body.appendChild(document.createElement('input'));
    make().sync(owed(Date.now() + BREAK_FOG_MS));
    ready();
    expect(host().style.pointerEvents).toBe('none');
    expect(frame().style.pointerEvents).toBe('none');
    input.focus();
    vi.advanceTimersByTime(BREAK_FOG_MS);
    expect(host().style.pointerEvents).toBe('auto');
    expect(frame().style.pointerEvents).toBe('auto');
    expect(shadow.activeElement).toBe(frame());
  });

  it('takes over as soon as it has drawn when the break is already on screen elsewhere', () => {
    make().sync(owed(Date.now() - 5000));
    vi.advanceTimersByTime(0);
    ready();
    expect(frame().style.pointerEvents).toBe('auto');
  });

  it('never takes the page before the screen has drawn', () => {
    const page = document.body.appendChild(document.createElement('main'));
    make().sync(owed(Date.now() - 5000));
    vi.advanceTimersByTime(4000);
    expect(host().style.pointerEvents).toBe('none');
    expect(document.body.inert || page.inert).toBeFalsy();
  });

  it.each([
    ['hidden', () => vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)],
    ['unfocused', () => document.hasFocus.mockReturnValue(false)],
    ['full screen', () => Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => document.body })],
  ])('waits while the tab is %s', (_name, block) => {
    block();
    make().sync(owed());
    vi.advanceTimersByTime(3000);
    expect(host()).toBeNull();
    expect(stamped()).toEqual([]);
    vi.restoreAllMocks();
    delete document.fullscreenElement;
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    vi.advanceTimersByTime(1000);
    expect(host()).not.toBeNull();
  });

  it('waits for a pause while you type', () => {
    const input = document.body.appendChild(document.createElement('input'));
    input.focus();
    make().sync(owed());
    for (let i = 0; i < 5; i += 1) {
      vi.advanceTimersByTime(1000);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    }
    expect(stamped()).toEqual([]);
    vi.advanceTimersByTime(4000);
    expect(host()).not.toBeNull();
  });

  it('comes at once when a field has focus but nothing is being typed for a while', () => {
    const input = document.body.appendChild(document.createElement('input'));
    input.focus();
    make().sync(owed());
    vi.advanceTimersByTime(4000);
    expect(host()).not.toBeNull();
  });

  it('goes and gives focus back once the break is cleared', () => {
    const input = document.body.appendChild(document.createElement('input'));
    const s = make();
    s.sync(owed(Date.now() - 5000));
    input.focus();
    ready();
    vi.advanceTimersByTime(0);
    s.sync(null);
    expect(host()).toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('keeps Tab out of the page while it is up, and hands the page back after', () => {
    const page = document.body.appendChild(document.createElement('main'));
    const already = document.body.appendChild(document.createElement('aside'));
    already.inert = true;
    const s = make();
    s.sync(owed(Date.now() + BREAK_FOG_MS));
    expect(document.body.inert).toBeFalsy(); // the page stays usable in the fog
    ready();
    vi.advanceTimersByTime(BREAK_FOG_MS);
    expect(document.body.inert).toBe(true);
    expect(document.head.inert).toBeFalsy();
    expect(host().inert).toBeFalsy();
    s.sync(null);
    expect(document.body.inert).toBe(false);
    expect(already.inert).toBe(true);
    expect(page.inert).toBeFalsy();
  });

  it('goes inside a dialog the page holds open, so it can still be clicked', () => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    const rest = dialog.appendChild(document.createElement('button'));
    const query = document.querySelectorAll.bind(document);
    vi.spyOn(document, 'querySelectorAll').mockImplementation((sel) => (sel === 'dialog:modal' ? [dialog] : query(sel)));
    const s = make();
    s.sync(owed(Date.now() - 5000));
    expect(host().parentElement).toBe(dialog);
    ready();
    vi.advanceTimersByTime(0);
    expect(dialog.inert).toBeFalsy();
    expect(rest.inert).toBe(true);
    s.sync(null);
    expect(rest.inert).toBe(false);
  });

  /** A page with a modal dialog that it can close again. */
  const withModal = () => {
    const page = document.body.appendChild(document.createElement('main'));
    const dialog = document.body.appendChild(document.createElement('dialog'));
    const open = [dialog];
    const query = document.querySelectorAll.bind(document);
    vi.spyOn(document, 'querySelectorAll').mockImplementation((sel) => (sel === 'dialog:modal' ? [...open] : query(sel)));
    return { page, dialog, shut: () => open.splice(0) };
  };

  it('comes out of a page dialog that closed while the fog came in', () => {
    const { page, shut } = withModal();
    make().sync(owed(Date.now() + BREAK_FOG_MS));
    ready();
    shut();
    vi.advanceTimersByTime(BREAK_FOG_MS);
    expect(host().parentElement).toBe(document.documentElement);
    expect(document.body.inert).toBe(true);
    expect(page.inert).toBeFalsy();
  });

  it('comes out when the page closes its dialog during the break', () => {
    const { dialog, shut } = withModal();
    const s = make();
    s.sync(owed(Date.now() - 5000));
    vi.advanceTimersByTime(0);
    ready();
    shut();
    vi.advanceTimersByTime(1000);
    expect(host().parentElement).toBe(document.documentElement);
    s.sync(null);
    expect(document.body.inert).toBe(false);
    expect(dialog.inert).toBeFalsy();
  });

  it('steps aside for a full screen video started during the fog, then comes back', () => {
    make().sync(owed(Date.now() + BREAK_FOG_MS));
    ready();
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => document.body });
    vi.advanceTimersByTime(BREAK_FOG_MS);
    expect(host()).toBeNull();
    expect(document.body.inert).toBeFalsy();
    delete document.fullscreenElement;
    vi.advanceTimersByTime(1000);
    expect(host()).not.toBeNull();
  });

  const extensionGone = () => {
    const gone = () => { throw new Error('Extension context invalidated.'); };
    chrome.storage.local.remove.mockImplementation(gone);
    chrome.storage.local.set.mockImplementation(gone);
    delete chrome.runtime.id;
  };

  it('frees the page at once when the extension is switched off during a break', () => {
    make().sync(owed(Date.now() - 5000));
    vi.advanceTimersByTime(0);
    ready();
    expect(document.body.inert).toBe(true);
    extensionGone();
    vi.advanceTimersByTime(1000);
    expect(host()).toBeNull();
    expect(document.body.inert).toBe(false);
  });

  it('never takes the page once the extension is gone', () => {
    make().sync(owed(Date.now() + BREAK_FOG_MS));
    ready();
    extensionGone();
    vi.advanceTimersByTime(BREAK_FOG_MS);
    expect(host()).toBeNull();
    expect(document.body.inert).toBeFalsy();
  });

  it('frees the page even when the end of the break cannot be saved', () => {
    make().sync(owed());
    ready();
    vi.advanceTimersByTime(BREAK_FOG_MS);
    chrome.storage.local.remove.mockImplementation(() => { throw new Error('quota'); });
    vi.advanceTimersByTime(63_000);
    expect(host()).toBeNull();
    expect(document.body.inert).toBe(false);
  });

  it('waits while you type in a field inside a page component', () => {
    const widget = document.body.appendChild(document.createElement('div'));
    const input = widget.attachShadow({ mode: 'open' }).appendChild(document.createElement('input'));
    input.focus();
    make().sync(owed());
    for (let i = 0; i < 5; i += 1) {
      vi.advanceTimersByTime(1000);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, composed: true }));
    }
    expect(stamped()).toEqual([]);
  });

  it('clears a break whose minute has passed instead of showing it', () => {
    make().sync(owed(Date.now() - 90_000));
    expect(host()).toBeNull();
    expect(cleared()).toBe(true);
  });

  it('drops a break nobody came to in time', () => {
    make().sync({ dueAt: Date.now() - BREAK_STALE_MS - 1000, shownAt: null });
    expect(host()).toBeNull();
    expect(cleared()).toBe(true);
  });

  it('clears the break itself if the screen never reports the end', () => {
    make().sync(owed());
    ready();
    vi.advanceTimersByTime(BREAK_FOG_MS + 63_000);
    expect(cleared()).toBe(true);
    expect(host()).toBeNull();
  });

  it('leaves nothing behind when the screen cannot load, and does not try again', () => {
    const s = make();
    const due = owed();
    s.sync(due);
    vi.advanceTimersByTime(6000);
    expect(host()).toBeNull();
    s.sync(due);
    vi.advanceTimersByTime(3000);
    expect(host()).toBeNull();
  });

  it('stops listening to a screen it took away', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const s = make();
    s.sync(owed());
    s.sync(null);
    const heard = add.mock.calls.filter(([type]) => type === 'message').map(([, fn]) => fn);
    expect(heard).toHaveLength(1);
    expect(remove).toHaveBeenCalledWith('message', heard[0]);
  });

  it('keeps one screen however often it is told', () => {
    const s = make();
    const due = owed();
    s.sync(due);
    s.sync(due);
    s.sync({ ...due, shownAt: Date.now() + BREAK_FOG_MS });
    expect(document.querySelectorAll('#um-break')).toHaveLength(1);
  });
});
