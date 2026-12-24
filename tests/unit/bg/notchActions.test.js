/**
 * What the worker does for the notch on a website: every action answers with what
 * happened, or why not, so the notch can say it where you pressed.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const TAB = { id: 7, url: 'https://www.shop.example/lens?a=1#reviews', title: 'A lens' };
const NEW_TAB = 'chrome-extension://test-ext/entries/index.html';

afterEach(() => vi.unstubAllGlobals());

async function worker(local = {}) {
  const mock = createChromeMock({ local });
  await loadWorker(mock);
  const act = async (msg, tab = TAB) => {
    const res = await mock.message({ type: 'NOTCH_ACTION', ...msg }, { id: 'test-ext', tab });
    await settle();
    return res;
  };
  return { ...mock, act, read: async (key) => (await mock.chrome.storage.local.get(key))[key] };
}

describe('save', () => {
  it('answers with the saved item, shows no notice on the page and can be undone', async () => {
    const { act, read, chrome } = await worker();
    const res = await act({ action: 'save', target: 'page' });
    expect(res).toMatchObject({ ok: true, status: 'added', id: expect.any(String) });
    expect(chrome.scripting.executeScript).not.toHaveBeenCalled();

    expect(await act({ action: 'save-undo', id: res.id })).toEqual({ ok: true });
    expect((await read('pocket:items')).find((i) => i.id === res.id).deletedAt).toEqual(expect.any(Number));
  });

  it('does not save an empty selection', async () => {
    const { act } = await worker();
    expect(await act({ action: 'save', target: 'selection', selectionText: '  ' })).toEqual({ ok: false });
  });
});

describe('watch', () => {
  it('starts watching for anything new without leaving the page, and stops', async () => {
    const { act, read, openedTabs } = await worker();
    const res = await act({ action: 'watch', target: 'page' });
    expect(res).toEqual({ ok: true, id: expect.any(String) });
    expect((await read('watcher:items'))[0]).toMatchObject({ id: res.id, url: 'https://www.shop.example/lens?a=1', title: 'A lens' });
    expect(openedTabs).toEqual([]);

    expect(await act({ action: 'watch-stop', id: res.id })).toEqual({ ok: true });
    expect(await read('watcher:items')).toEqual([]);
    expect(await act({ action: 'watch-stop', id: res.id })).toEqual({ ok: false });
  });

  it('asks for a price or a word in a new tab', async () => {
    const { act, read, openedTabs } = await worker();
    expect(await act({ action: 'watch', target: 'choose' })).toEqual({ ok: true });
    expect(openedTabs.map((t) => t.url)).toEqual([NEW_TAB]);
    expect(await read('watcher:pending_draft')).toMatchObject({ title: 'A lens' });
  });
});

describe('block', () => {
  it('blocks for the time you chose and says until when', async () => {
    const { act, read } = await worker();
    const { ok, until } = await act({ action: 'block', time: 60 });
    expect(ok).toBe(true);
    expect(Math.round((until - Date.now()) / 60_000)).toBe(60);
    expect(await read('blocked_sites')).toMatchObject([{ domain: 'shop.example' }]);
    expect(await act({ action: 'block', time: 'always' })).toEqual({ ok: true, until: null });
  });

  it('says so when the site cannot be blocked, and knows no other times', async () => {
    const { act } = await worker();
    expect(await act({ action: 'block', time: 60 }, { id: 1, url: 'http://localhost:3000/' })).toEqual({ ok: false, reason: 'cannot' });
    expect(await act({ action: 'block', time: 'toString' })).toEqual({ ok: false, reason: 'cannot' });
  });
});

describe('focus timer', () => {
  it('ends a session and takes that back, without leaving a record', async () => {
    const { act, read, alarms } = await worker();
    await act({ action: 'pomodoro-start', seconds: 1500, label: '25 min' });
    const { id, endTime } = await read('um_notch_pomodoro');
    expect(await act({ action: 'pomodoro-start', seconds: 60 })).toEqual({ ok: false, reason: 'running' });

    await act({ action: 'pomodoro-stop' });
    expect(await read('um_pomo_inbox')).toHaveLength(1);
    expect(await act({ action: 'pomodoro-resume', id, endTime })).toEqual({ ok: true });
    expect(await read('um_notch_pomodoro')).toMatchObject({ id, endTime, running: true, owner: 'sw', duration: 1500 });
    expect(await read('um_pomo_inbox')).toEqual([]);
    expect(alarms.get('UM_POMODORO').scheduledTime).toBe(endTime);
  });

  it('does not resume into the past or for longer than the session was', async () => {
    const { act, read } = await worker();
    await act({ action: 'pomodoro-start', seconds: 1500 });
    const { id } = await read('um_notch_pomodoro');
    await act({ action: 'pomodoro-stop' });
    expect(await act({ action: 'pomodoro-resume', id, endTime: Date.now() - 1 })).toEqual({ ok: false });
    expect(await act({ action: 'pomodoro-resume', id, endTime: Date.now() + 9e6 })).toEqual({ ok: false });
  });
});

describe('opening things', () => {
  it('opens the watched page an alert is about, else the new tab', async () => {
    const { act, openedTabs } = await worker({
      'watcher:items': [{ id: 'w1', url: 'https://shop.example/a', enabled: false }],
      um_notch_feed: [{ id: 'n1', type: 'watcher', target: 'watcher_w1' }, { id: 'n2', type: 'events' }],
    });
    await act({ action: 'alert-open', id: 'n1' });
    await act({ action: 'alert-open', id: 'n2' });
    await act({ action: 'open-settings' });
    expect(openedTabs.map((t) => t.url)).toEqual(['https://shop.example/a', NEW_TAB, `${NEW_TAB}?open=notch`]);
  });

  it('only goes to a tab that said it plays', async () => {
    const { act, chrome } = await worker({ chrome_media_sessions: [{ tabId: 12, title: 'Weightless' }] });
    chrome.tabs.update.mockClear();
    expect(await act({ action: 'media-focus', tabId: 99 })).toEqual({ ok: false });
    expect(chrome.tabs.update).not.toHaveBeenCalled();
    expect(await act({ action: 'media-focus', tabId: 12 })).toEqual({ ok: true });
    expect(chrome.tabs.update).toHaveBeenCalledWith(12, { active: true });
  });
});

describe('events for the notch', () => {
  const at = (ms) => {
    const d = new Date(ms);
    const two = (n) => String(n).padStart(2, '0');
    return { startDate: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, startTime: `${two(d.getHours())}:${two(d.getMinutes())}` };
  };

  it('drops an event without an end a quarter of an hour after it began, and keeps its link', async () => {
    const { message, read } = await worker();
    const now = Date.now();
    await message({ type: 'EVENTS_UPDATED', events: [
      { id: 'old', title: 'Long over', ...at(now - 40 * 60_000) },
      { id: 'call', title: 'Standup', ...at(now - 5 * 60_000), meetLink: 'https://meet.example/a', htmlLink: 'https://cal.example/a' },
      { id: 'day', title: 'Holiday', startDate: at(now).startDate, startTime: '' },
      { id: 'bad', title: 'Odd link', ...at(now + 60 * 60_000), htmlLink: 'javascript:alert(1)' },
    ] });
    await settle();
    const list = await read('um_notch_events');
    expect(list.map((e) => e.id).sort()).toEqual(['bad', 'call', 'day']);
    expect(list.find((e) => e.id === 'call')).toMatchObject({ link: 'https://meet.example/a', join: true, allDay: false });
    expect(list.find((e) => e.id === 'day')).toMatchObject({ allDay: true, link: null });
    expect(list.find((e) => e.id === 'bad').link).toBeNull();
  });
});
