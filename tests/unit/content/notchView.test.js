/**
 * DOM-level checks for the notch renderer under jsdom: where the groups are, the
 * pin, hiding with its undo, the panels with their answers and the keyboard.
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
let reply;

const mount = (snapshot = {}, settings = {}) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = host.attachShadow({ mode: 'open' });
  actions = [];
  reply = () => true;
  view = createNotchView({
    root,
    now: Date.now(),
    snapshot: { folders: [{ id: 'f1', name: 'Reading' }], topSites: [{ host: 'a.com', name: 'A' }], ...snapshot },
    settings: { behavior: { trigger: 'click' }, ...settings },
    host: 'example.com',
    onAction: (a) => {
      actions.push(a);
      return reply(a);
    },
  });
};

const open = () => click(root.querySelector('.n-tab'));
const state = () => root.querySelector('.n').getAttribute('data-view');
const byLabel = (label) => root.querySelector(`[aria-label="${label}"]`);
const panel = () => root.querySelector('.n-pop[data-show]');
const inPanel = (text) => Array.from(panel().querySelectorAll('button,a')).find((b) => b.textContent.includes(text));
const seg = (id) => root.querySelector(`[data-mod="${id}"] .n-th`);
const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });
const press = (key, init) => (root.activeElement ?? root.querySelector('.n')).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
const openWithKeys = () => {
  root.querySelector('.n-tab').focus();
  root.querySelector('.n-tab').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
};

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

describe('groups', () => {
  const names = (box) => Array.from(root.querySelector(box).querySelectorAll('button')).map((b) => b.getAttribute('aria-label'));

  it('keeps the page tools first and pin, hide and settings together at the end, on every edge', () => {
    for (const position of ['top', 'bottom', 'left', 'right']) {
      mount({ date: { ne: 'Poush 8', en: 'Dec 23' } }, { position, modules: ['date', 'actions'] });
      open();
      expect(names('.n-g--work')).toEqual(['Save to Pocket', 'Watch this page', 'Block this site']);
      expect(names('.n-tools')).toEqual(['Keep notch open', 'Hide on this site', 'Notch settings']);
      const [first, ...others] = root.querySelector('.n-row').querySelectorAll('.n-g');
      expect(first.className).toContain('n-g--work');
      expect(others.at(-1).className).toContain('n-tools');
      view.destroy();
      host.remove();
    }
  });

  it('offers the settings when there is nothing to show', () => {
    mount({}, { modules: ['tasks'] });
    open();
    expect(root.querySelector('.n-strip').textContent).toContain('Nothing to show right now');
    click(Array.from(root.querySelectorAll('.n-btn')).find((b) => b.textContent === 'Choose items'));
    expect(actions).toContainEqual({ type: 'openSettings' });
  });
});

describe('hide on this site', () => {
  it('says so, offers an undo and only then goes for good', () => {
    vi.useFakeTimers();
    mount();
    open();
    click(byLabel('Hide on this site'));
    expect(actions.at(-1)).toEqual({ type: 'hide' });
    expect(state()).toBe('bye');
    expect(root.querySelector('.n-bye').textContent).toContain('Hidden on example.com');
    vi.advanceTimersByTime(7000);
    expect(actions.at(-1)).toEqual({ type: 'hidden' });
    vi.useRealTimers();
  });

  it('comes back on Undo', () => {
    mount();
    open();
    click(byLabel('Hide on this site'));
    click(byLabel('Show the notch here again'));
    expect(actions.at(-1)).toEqual({ type: 'unhide' });
    expect(state()).toBe('open');
  });

  it('stays, with a sentence, when it could not be saved', async () => {
    mount();
    reply = () => ({ ok: false, reason: 'reload' });
    open();
    click(byLabel('Hide on this site'));
    await settle();
    expect(state()).toBe('peek');
    expect(root.querySelector('.n-tin').textContent).toContain('Reload this page to use it.');
  });
});

describe('save', () => {
  const save = () => {
    open();
    click(byLabel('Save to Pocket'));
  };

  it('saves the page into the chosen folder, says where and takes it back', async () => {
    mount();
    reply = () => ({ ok: true, status: 'added', id: 'p1' });
    save();
    click(inPanel('Reading'));
    click(inPanel('Save'));
    expect(actions).toEqual([{ type: 'save', target: 'page', folderId: 'f1', selectionText: undefined }]);
    await settle();
    expect(panel().textContent).toContain('Saved to Reading.');
    expect(root.querySelector('[data-act=save]').hasAttribute('data-on')).toBe(true);
    click(inPanel('Undo'));
    expect(actions[1]).toEqual({ type: 'save', action: 'undo', id: 'p1' });
    await settle();
    expect(panel().textContent).toContain('Removed from your Pocket.');
    expect(root.querySelector('[data-act=save]').hasAttribute('data-on')).toBe(false);
  });

  it('offers the selected text only when there is some', () => {
    mount();
    save();
    expect(inPanel('Selected text')).toBeUndefined();
    outsidePointerDown();
    vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => 'a  sentence worth keeping' });
    save();
    expect(inPanel('Selected text').getAttribute('aria-pressed')).toBe('true');
    expect(panel().textContent).toContain('a sentence worth keeping');
    click(inPanel('Save'));
    expect(actions[0]).toMatchObject({ target: 'selection', folderId: null, selectionText: 'a  sentence worth keeping' });
  });

  it('says it when the page is in the Pocket already', async () => {
    mount();
    reply = () => ({ ok: true, status: 'duplicate', id: null });
    save();
    click(inPanel('Save'));
    await settle();
    expect(panel().textContent).toContain('Already in your Pocket.');
    expect(inPanel('Undo')).toBeUndefined();
  });

  it('fails with a sentence and keeps the form, so you can try again', async () => {
    mount();
    reply = () => false;
    save();
    click(inPanel('Save'));
    await settle();
    expect(panel().textContent).toContain('Could not save it. Try again.');
    expect(inPanel('Save')).toBeDefined();
    expect(root.querySelector('[role=status]').textContent).toBe('Could not save it. Try again.');
  });
});

describe('watch', () => {
  const watch = () => {
    open();
    click(byLabel('Watch this page'));
  };

  it('starts watching for anything new right away, with an undo', async () => {
    mount();
    reply = () => ({ ok: true, id: 'w1' });
    watch();
    click(inPanel('Anything new'));
    expect(actions).toEqual([{ type: 'watch', target: 'page' }]);
    await settle();
    click(inPanel('Undo'));
    expect(actions[1]).toEqual({ type: 'watch', action: 'stop', id: 'w1' });
  });

  it('folds the notch away while you pick a part', async () => {
    mount();
    watch();
    click(inPanel('One part of the page'));
    await settle();
    expect(actions).toEqual([{ type: 'watch', target: 'element' }]);
    expect(state()).toBe('rest');
  });

  it('shows that you watch this page and stops', () => {
    mount({ watches: [{ id: 'w1', url: window.location.href.split('#')[0], lastCheckedAt: Date.now() - 5 * 60000 }] });
    watch();
    expect(root.querySelector('[data-act=watch]').getAttribute('data-tip')).toBe('You watch this page');
    expect(panel().textContent).toContain('Last look 5 min ago');
    expect(inPanel('Anything new')).toBeUndefined();
    click(inPanel('Stop watching'));
    expect(actions).toEqual([{ type: 'watch', action: 'stop', id: 'w1' }]);
  });
});

describe('block', () => {
  it('blocks for a while and offers to leave', async () => {
    mount();
    reply = () => ({ ok: true, until: null });
    open();
    click(byLabel('Block this site'));
    click(inPanel('Until I unblock it'));
    expect(actions).toEqual([{ type: 'block', time: 'always' }]);
    await settle();
    expect(panel().textContent).toContain('Blocked until you unblock it in Settings.');
    click(inPanel('Leave page'));
    expect(actions[1]).toEqual({ type: 'reload' });
  });

  it('says so when a site cannot be blocked', async () => {
    mount();
    reply = () => ({ ok: false, reason: 'cannot' });
    open();
    click(byLabel('Block this site'));
    click(inPanel('1 hour'));
    await settle();
    expect(panel().textContent).toContain('This site cannot be blocked.');
  });

  it('forgets a block that has run out', () => {
    mount({ block: { until: Date.now() - 1000 } });
    open();
    expect(root.querySelector('[data-act=block]').hasAttribute('data-on')).toBe(false);
  });
});

describe('focus timer', () => {
  it('starts a session from the same presets Note Mode offers', () => {
    mount();
    open();
    click(seg('pomodoro'));
    expect(Array.from(panel().querySelectorAll('.n-pr .n-t')).map((n) => n.textContent)).toEqual(['25 min', '30 min', '1 hr']);
    click(inPanel('30 min'));
    expect(actions).toEqual([{ type: 'pomodoro', action: 'start', seconds: 1800, label: '30 min' }]);
  });

  it('takes your own minutes and says what it accepts', () => {
    mount();
    open();
    click(seg('pomodoro'));
    const type = (value) => {
      const input = panel().querySelector('input');
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      click(inPanel('Start'));
    };
    type('500');
    expect(panel().textContent).toContain('Pick 1 to 240 minutes.');
    expect(actions).toEqual([]);
    type('50');
    expect(actions).toEqual([{ type: 'pomodoro', action: 'start', seconds: 3000, label: '50 min' }]);
  });

  it('ends only a session the notch owns, and takes it back', async () => {
    const endTime = Date.now() + 10 * 60000;
    const p = { endTime, duration: 1500, sessionType: 'focus', id: 's1' };
    mount({ pomodoro: { ...p, owner: 'app' } });
    open();
    click(seg('pomodoro'));
    expect(inPanel('End session')).toBeUndefined();
    expect(inPanel('Open new tab')).toBeDefined();
    view.update({ snapshot: { pomodoro: { ...p, owner: 'sw' } } });
    click(inPanel('End session'));
    expect(actions).toEqual([{ type: 'pomodoro', action: 'stop' }]);
    view.update({ snapshot: { pomodoro: null } });
    await settle();
    click(inPanel('Undo'));
    expect(actions[1]).toEqual({ type: 'pomodoro', action: 'resume', id: 's1', endTime });
  });
});

describe('notifications', () => {
  const feed = [
    { id: 'n1', type: 'watcher', title: 'Lens changed', message: '$249', at: Date.now() - 60000 },
    { id: 'n2', type: 'events', title: 'Design review', message: 'Starts in 15 min', at: Date.now() - 20 * 60000 },
  ];

  it('stay in the strip after opening it has marked them seen', () => {
    mount({ feed: [feed[1]], feedSeenAt: 0 });
    open();
    expect(actions).toEqual([{ type: 'markSeen' }]);
    view.update({ snapshot: { feed: [feed[1]], feedSeenAt: Date.now() } });
    expect(seg('alerts')).not.toBeNull();
  });

  it('open what they are about, and clear with an undo', async () => {
    mount({ feed, feedSeenAt: Date.now() });
    open();
    click(seg('alerts'));
    click(inPanel('Lens changed'));
    click(byLabel('Clear Lens changed'));
    await settle();
    click(byLabel('Clear Lens changed'));
    await settle();
    expect(actions.slice(0, 2)).toEqual([{ type: 'alerts', action: 'open', id: 'n1' }, { type: 'alerts', action: 'clear', id: 'n1' }]);
    click(inPanel('Clear all'));
    view.update({ snapshot: { feed: [] } });
    await settle();
    expect(panel().textContent).toContain('All cleared.');
    click(inPanel('Undo'));
    expect(actions.at(-1)).toEqual({ type: 'alerts', action: 'restore', feed });
  });

  it('a press on the one that just came opens the list', () => {
    mount({ feed: [] });
    view.update({ snapshot: { feed, feedSeenAt: 0 } });
    expect(state()).toBe('peek');
    expect(root.querySelector('.n-tab').getAttribute('aria-label')).toContain('Lens changed');
    open();
    expect(panel().getAttribute('aria-label')).toBe('Notifications');
  });
});

describe('other items', () => {
  it('rain plays and pauses, and says when there is no internet', () => {
    mount({ rain: 'idle' }, { modules: ['rain'] });
    open();
    click(byLabel('Play rain sound'));
    expect(actions).toEqual([{ type: 'rain', action: 'play' }]);
    view.update({ snapshot: { rain: 'playing' } });
    click(byLabel('Pause rain sound'));
    expect(actions[1]).toEqual({ type: 'rain', action: 'pause' });
    view.update({ snapshot: { rain: 'offline' } });
    expect(seg('rain').textContent).toContain('No internet');
  });

  it('the date copies itself and says so', async () => {
    mount({ date: { ne: 'Poush 8, 2083', en: 'Wed, Dec 23' } }, { modules: ['date'] });
    open();
    click(seg('date'));
    expect(actions).toEqual([{ type: 'copy', text: 'Poush 8, 2083' }]);
    await settle();
    expect(seg('date').textContent).toContain('Copied');
  });

  it('events link to where they are, and to the call when it is near', () => {
    const now = Date.now();
    mount({ events: [
      { id: 'e1', title: 'Standup', startMs: now + 5 * 60000, endMs: now + 20 * 60000, link: 'https://meet.example/a', join: true },
      { id: 'e2', title: 'Lunch', startMs: now + 3 * 3600000, endMs: null, link: 'https://cal.example/b', join: false },
    ] });
    open();
    click(seg('events'));
    expect(inPanel('Join').href).toBe('https://meet.example/a');
    expect(inPanel('Lunch').href).toBe('https://cal.example/b');
  });

  it('site icons stay inside their own tile (the hover-flip bug)', () => {
    mount();
    const css = root.querySelector('style').textContent;
    expect(css).toMatch(/\.n-fav\{[^}]*position:relative/);
    expect(css).toMatch(/\.n-fav img\{[^}]*position:absolute/);
  });
});

describe('keyboard', () => {
  it('opens on the first button, moves with the arrows and wraps', () => {
    mount();
    openWithKeys();
    expect(root.activeElement).toBe(byLabel('Save to Pocket'));
    press('ArrowRight');
    expect(root.activeElement).toBe(byLabel('Watch this page'));
    press('End');
    expect(root.activeElement).toBe(byLabel('Notch settings'));
    press('ArrowRight');
    expect(root.activeElement).toBe(byLabel('Save to Pocket'));
  });

  it('goes into a panel with Down, and Escape gives the focus back step by step', () => {
    mount();
    openWithKeys();
    press('ArrowDown');
    expect(panel()).not.toBeNull();
    press('ArrowDown');
    expect(panel().contains(root.activeElement)).toBe(true);
    press('Escape');
    expect(panel()).toBeNull();
    expect(root.activeElement).toBe(byLabel('Save to Pocket'));
    press('Escape');
    expect(state()).toBe('rest');
    expect(root.activeElement).toBe(root.querySelector('.n-tab'));
  });

  it('has a letter for each tool, and none reaches the page', () => {
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    mount();
    openWithKeys();
    press('b');
    expect(panel().getAttribute('aria-label')).toBe('Block example.com');
    press('b', { ctrlKey: true });
    expect(heard).not.toHaveBeenCalled();
    document.removeEventListener('keydown', heard);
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
