/**
 * The notification switch, the per type toggles and a profile's quiet mode must
 * hold on every worker start, not only in the worker life in which the page
 * last mentioned them: Chrome stops an idle worker after about 30 seconds.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

// A Monday at 10:00 local time (after the 9 AM floor of the daily reminders).
const NOW = new Date(2026, 11, 21, 10, 0, 0);
const TODAY = '2026-12-21';

const event = { id: 'e1', title: 'Stand up', startDate: TODAY, startTime: '10:02' };
const birthday = { name: 'Asha', type: 'birthday', month: 12, day: 21 };
const subscription = { id: 's1', name: 'Music', startDate: TODAY, cycle: 'monthly', amount: 5, currency: 'USD' };
const routine = {
  id: 'r1',
  enabled: true,
  trigger: { type: 'schedule', time: '10:00', days: [1] },
  actions: [{ type: 'notify', params: { title: 'Break', body: '' } }],
};

const data = (extra) => ({
  widget_events: JSON.stringify([event]),
  occasions_manual: [birthday],
  'subscriptions:items': [subscription],
  um_profile_schedules: [{ id: 'p1', order: 0, routines: [routine] }],
  ...extra,
});

/** Everything that can raise a notification, in one go. */
async function triggerEverything(mock) {
  mock.fireAlarm('UM_TICK');
  await mock.message({ type: 'POMODORO_DONE', preset: '25 min' });
  await mock.message({ type: 'COUNTDOWN_DONE', title: 'Launch', body: 'now' });
  await mock.message({ type: 'NOTIFY', title: 'Battery low', body: 'Plug in' }); // a page routine
  await settle();
}

const ids = (mock) => mock.notifications.map((n) => n.id.replace(/(_|-)\d+.*$/, '')).sort();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('notification settings in the service worker', () => {
  it('raises reminders when nothing is switched off', async () => {
    const mock = createChromeMock({ local: data() });
    await loadWorker(mock);
    await triggerEverything(mock);
    const titles = mock.notifications.map((n) => n.id);
    expect(titles.some((id) => id.startsWith('event_'))).toBe(true);
    expect(titles.some((id) => id.startsWith('occ_'))).toBe(true);
    expect(titles.some((id) => id.startsWith('sub_'))).toBe(true);
    expect(titles).toContain('routine-r1-0');
    expect(mock.notifications.map((n) => n.title)).toContain('Battery low');
    expect(titles).toContain('pomodoro_done');
    expect(titles.some((id) => id.startsWith('countdown_done_'))).toBe(true);
  });

  it('stays silent after a restart with the master switch off', async () => {
    const mock = createChromeMock({ local: data({ notif_enabled: false }) });
    await loadWorker(mock);
    await triggerEverything(mock);
    expect(ids(mock)).toEqual([]);
  });

  it('stays silent after a restart while the active profile is quiet', async () => {
    const mock = createChromeMock({ local: data({ um_profile_active_quiet: true }) });
    await loadWorker(mock);
    await triggerEverything(mock);
    expect(ids(mock)).toEqual([]);
  });

  it('keeps one type off after a restart and lets the others through', async () => {
    const mock = createChromeMock({ local: data({ notif_types: { events: false, pomodoro: false } }) });
    await loadWorker(mock);
    await triggerEverything(mock);
    const raised = mock.notifications.map((n) => n.id);
    expect(raised.some((id) => id.startsWith('event_'))).toBe(false);
    expect(raised).not.toContain('pomodoro_done');
    expect(raised.some((id) => id.startsWith('occ_'))).toBe(true);
    expect(raised.some((id) => id.startsWith('countdown_done_'))).toBe(true);
  });

  it('follows the switches while the worker is running', async () => {
    const mock = createChromeMock();
    await loadWorker(mock);
    await mock.chrome.storage.local.set({ notif_enabled: false });
    await settle();
    await mock.message({ type: 'POMODORO_DONE' });
    await settle();
    expect(mock.notifications).toEqual([]);

    await mock.chrome.storage.local.set({ notif_enabled: true, notif_types: { countdown: false } });
    await settle();
    await mock.message({ type: 'COUNTDOWN_DONE', title: 'x' });
    await mock.message({ type: 'POMODORO_DONE' });
    await settle();
    expect(mock.notifications.map((n) => n.id)).toEqual(['pomodoro_done']);
  });

  it('a watched page change stays silent with the master switch off', async () => {
    const watch = { id: 'w1', url: 'https://shop.example/a', enabled: true, signature: 'old', value: 'old', lastCheckedAt: 0 };
    const mock = createChromeMock({ local: { notif_enabled: false, 'watcher:items': [watch] } });
    await loadWorker(mock);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve('<title>A</title><p>new</p>') })));
    mock.fireAlarm('UM_WATCHER');
    await settle();
    expect(mock.local['watcher:items'][0].status).toBe('changed');
    expect(mock.notifications).toEqual([]);
  });

  it('a quiet profile gets no break signal after a restart', async () => {
    const mock = createChromeMock({ local: { um_profile_active_quiet: true, lookaway_enabled: true } });
    await loadWorker(mock);
    mock.fireAlarm('UM_LOOKAWAY');
    await settle();
    expect(mock.local.lookaway_due).toBeUndefined();
    expect(mock.notifications).toEqual([]);
  });
});
