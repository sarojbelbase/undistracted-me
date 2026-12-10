/**
 * DOM-level checks for the notch renderer under jsdom: the explicit pin, the
 * Save / Watch / Start focus menus, and the top-site tile positioning rule.
 * (Layout and animation are not measurable here; those stay in the Playwright harness.)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createNotchView } from '../../../app/content/notchView';

const click = (node) => node.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
const outsidePointerDown = () =>
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));

let host;
let root;
let view;
let actions;

const mount = (snapshot = {}, settings = {}) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = host.attachShadow({ mode: 'open' });
  actions = [];
  view = createNotchView({
    root,
    mode: 'live',
    now: Date.now(),
    snapshot: { folders: [{ id: 'f1', name: 'Reading' }], topSites: [{ host: 'a.com', name: 'A' }], ...snapshot },
    settings: { behavior: { trigger: 'click' }, ...settings },
    host: 'example.com',
    onAction: (a) => {
      actions.push(a);
      return true;
    },
  });
};

const open = () => click(root.querySelector('.n-tab'));
const state = () => root.querySelector('.n').getAttribute('data-view');
const byLabel = (label) => root.querySelector(`[aria-label="${label}"]`);
const menuItems = () => Array.from(root.querySelectorAll('.n-menu .n-mi'));
const menuItem = (text) => menuItems().find((b) => b.textContent.includes(text));

beforeEach(() => {
  window.matchMedia = () => ({
    matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  });
});

afterEach(() => {
  view?.destroy();
  host?.remove();
  vi.restoreAllMocks();
});

describe('pin', () => {
  it('folds away on an outside click when only opened by the tab', () => {
    mount();
    open();
    expect(state()).toBe('open');
    outsidePointerDown();
    expect(state()).not.toBe('open');
  });

  it('stays open through clicks on the page once pinned', () => {
    mount();
    open();
    click(byLabel('Keep notch open'));
    expect(byLabel('Unpin notch').getAttribute('aria-pressed')).toBe('true');
    outsidePointerDown();
    outsidePointerDown();
    expect(state()).toBe('open');
  });

  it('closes again on Escape and unpins', () => {
    mount();
    open();
    click(byLabel('Keep notch open'));
    root.querySelector('.n').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(state()).not.toBe('open');
  });
});

describe('save menu', () => {
  beforeEach(() => {
    mount();
    open();
  });

  it('offers this page and selected text, and lists folders', () => {
    click(byLabel('Save to Pocket'));
    expect(menuItems().map((b) => b.querySelector('.n-v').textContent)).toEqual(['This page', 'Selected text']);
    expect(menuItem('Selected text').getAttribute('aria-disabled')).toBe('true');
    expect(Array.from(root.querySelectorAll('.n-chipb')).map((c) => c.textContent)).toEqual(['Default', 'Reading']);
  });

  it('saves the page into the chosen folder', () => {
    click(byLabel('Save to Pocket'));
    click(Array.from(root.querySelectorAll('.n-chipb')).find((c) => c.textContent === 'Reading'));
    click(menuItem('This page'));
    expect(actions).toEqual([{ type: 'save', target: 'page', folderId: 'f1', selectionText: undefined }]);
  });

  it('saves the selected text when there is one', () => {
    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'a  sentence worth keeping' });
    click(byLabel('Save to Pocket'));
    expect(menuItem('Selected text').getAttribute('aria-disabled')).toBeNull();
    expect(menuItem('Selected text').textContent).toContain('a sentence worth keeping');
    click(menuItem('Selected text'));
    expect(actions[0]).toMatchObject({ type: 'save', target: 'selection', folderId: null });
    expect(actions[0].selectionText).toBe('a  sentence worth keeping');
  });

  it('does not act on a disabled item', () => {
    click(byLabel('Save to Pocket'));
    click(menuItem('Selected text'));
    expect(actions).toEqual([]);
  });
});

describe('watch menu', () => {
  it('offers the whole page or an element', () => {
    mount();
    open();
    click(byLabel('Watch this page'));
    expect(menuItems().map((b) => b.querySelector('.n-v').textContent)).toEqual(['Whole page', 'Pick an element']);
    click(menuItem('Whole page'));
    expect(actions).toEqual([{ type: 'watch', target: 'page' }]);
  });

  it('folds the notch away while an element is picked', () => {
    mount();
    open();
    click(byLabel('Watch this page'));
    click(menuItem('Pick an element'));
    expect(actions).toEqual([{ type: 'watch', target: 'element' }]);
    expect(state()).not.toBe('open');
  });
});

describe('focus timer', () => {
  it('starts a session from the same presets Note Mode offers', () => {
    mount();
    open();
    click(root.querySelector('.n-start'));
    expect(menuItems().map((b) => b.querySelector('.n-v').textContent)).toEqual(['25 min', '30 min', '1 hr']);
    click(menuItem('30 min'));
    expect(actions).toEqual([{ type: 'pomodoro', action: 'start', seconds: 1800, label: '30 min' }]);
  });

  it('shows the end button only for a session the notch owns', () => {
    const endTime = Date.now() + 10 * 60000;
    mount({ pomodoro: { endTime, duration: 1500, sessionType: 'focus', owner: 'sw' } });
    open();
    expect(byLabel('End session').hidden).toBe(false);
    view.update({ snapshot: { pomodoro: { endTime, duration: 1500, sessionType: 'focus', owner: 'app' } } });
    expect(byLabel('End session').hidden).toBe(true);
  });
});

describe('rain', () => {
  it('toggles from the rain module', () => {
    mount({ rain: 'idle' }, { modules: ['rain'] });
    open();
    click(byLabel('Play rain sound'));
    expect(actions).toEqual([{ type: 'rain', action: 'play' }]);
    view.update({ snapshot: { rain: 'playing', folders: [] } });
    click(byLabel('Pause rain sound'));
    expect(actions[1]).toEqual({ type: 'rain', action: 'pause' });
  });
});

describe('top sites', () => {
  it('positions favicons inside their own tile (the hover-flip bug)', () => {
    mount();
    const css = root.querySelector('style').textContent;
    expect(css).toMatch(/\.n-site\{[^}]*position:relative/);
    expect(css).toMatch(/\.n-site img,\.n-fav img\{[^}]*position:absolute/);
  });
});

describe('Look Away break', () => {
  const owed = (shownAt = null) => ({ lookaway: { dueAt: Date.now() - 1000, shownAt } });

  it('replaces the bar with the break in a visible tab and stamps its start', () => {
    mount(owed());
    expect(state()).toBe('break');
    expect(actions).toContainEqual({ type: 'lookaway', action: 'shown', at: expect.any(Number) });
    expect(root.querySelector('.n-ring b').textContent).toBe('60');
  });

  it('counts down from the start another tab stamped', () => {
    mount(owed(Date.now() - 20_000));
    expect(state()).toBe('break');
    expect(root.querySelector('.n-ring b').textContent).toBe('40');
    expect(actions.some((a) => a.action === 'shown')).toBe(false);
  });

  it('reports skip and snooze to the boot script', () => {
    mount(owed(Date.now()));
    click(byLabel('Skip this break'));
    click(byLabel('Snooze the break for 10 minutes'));
    expect(actions).toContainEqual({ type: 'lookaway', action: 'skip' });
    expect(actions).toContainEqual({ type: 'lookaway', action: 'snooze', mins: 10 });
  });

  it('finishes on its own once the minute is up', () => {
    mount(owed(Date.now() - 61_000));
    expect(actions).toContainEqual({ type: 'lookaway', action: 'done' });
  });

  it('stays out of a hidden tab', () => {
    const spy = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    mount(owed());
    expect(state()).toBe('rest');
    spy.mockRestore();
  });

  it('returns to the bar once the break is cleared everywhere', () => {
    mount(owed(Date.now()));
    expect(state()).toBe('break');
    view.update({ snapshot: { lookaway: null }, now: Date.now() });
    expect(state()).toBe('rest');
  });

  it('announces the break once and keeps the announcement across ticks', () => {
    mount(owed());
    const status = root.querySelector('[role="status"]');
    expect(status.textContent).toContain('Look away break');
    // A later tick must not wipe the announcement before the hold expires.
    view.update({ now: Date.now() + 1000 });
    expect(status.textContent).toContain('Look away break');
  });

  it('restores focus to the tab when a focused break ends', () => {
    mount(owed(Date.now()));
    const skip = byLabel('Skip this break');
    skip.focus();
    expect(root.activeElement).toBe(skip);
    view.update({ snapshot: { lookaway: null }, now: Date.now() });
    expect(state()).toBe('rest');
    expect(root.activeElement).toBe(root.querySelector('.n-tab'));
  });
});

describe('theme', () => {
  it('follows the app: light when the app is light, with its accent', () => {
    mount({ theme: { dark: false, accent: '#111111', fg: '#ffffff' } });
    const n = root.querySelector('.n');
    expect(n.getAttribute('data-theme')).toBe('light');
    expect(n.style.getPropertyValue('--accent')).toBe('#111111');
    expect(n.style.getPropertyValue('--on-accent')).toBe('#ffffff');
  });

  it('stays dark until the app has written a theme', () => {
    mount();
    expect(root.querySelector('.n').getAttribute('data-theme')).toBe('dark');
  });
});
