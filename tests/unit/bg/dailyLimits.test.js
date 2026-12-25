/**
 * Daily time limits count the time a site is really watched, although Chrome
 * stops the worker between the one-minute ticks.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const NOW = new Date(2026, 11, 21, 10, 0, 0).getTime();
const limited = { domain: 'youtube.com', dailyLimitMinutes: 5, dailyAnchor: NOW - 3_600_000 };
const video = { id: 1, active: true, url: 'https://www.youtube.com/watch?v=a', audible: false };

const used = (mock) => mock.local.um_daily_usage?.['youtube.com']?.usedMs ?? 0;
const dailyRules = (mock) => mock.rules().filter((r) => r.id >= 3000).map((r) => r.condition.urlFilter);

/** Let `minutes` pass: each tick arrives at a worker that has just started. */
async function pass(mock, minutes) {
  for (let i = 0; i < minutes; i += 1) {
    vi.setSystemTime(Date.now() + 60_000);
    await loadWorker(mock);
    mock.fireAlarm('UM_DAILY_TICK');
    await settle(30);
  }
}

async function start(tab = video) {
  const mock = createChromeMock({ local: { blocked_sites: [limited] }, tabs: [tab] });
  await loadWorker(mock);
  return mock;
}

const answers = (value) => (...args) => {
  const cb = args.find((a) => typeof a === 'function');
  if (!cb) return Promise.resolve(value);
  queueMicrotask(() => cb(value));
  return undefined;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('daily time limits', () => {
  it('counts every minute across worker restarts and blocks at the cap', async () => {
    const mock = await start();

    await pass(mock, 4);
    expect(used(mock)).toBe(4 * 60_000);
    expect(dailyRules(mock)).toEqual([]);

    await pass(mock, 1);
    expect(dailyRules(mock)).toEqual(['||youtube.com/']);
  });

  it('counts the time on every address the block covers', async () => {
    const mock = await start({ ...video, url: 'https://m.youtube.com/watch?v=a' });

    await pass(mock, 5);

    expect(used(mock)).toBe(5 * 60_000);
    expect(dailyRules(mock)).toEqual(['||youtube.com/']);
  });

  it('does not count a site whose name only ends the same way', async () => {
    const mock = await start({ ...video, url: 'https://notyoutube.com/' });

    await pass(mock, 3);

    expect(used(mock)).toBe(0);
  });

  it('does not count while another program is in front', async () => {
    const mock = await start();
    mock.chrome.windows.getLastFocused.mockImplementation(answers({ id: 1, focused: false }));

    await pass(mock, 3);

    expect(used(mock)).toBe(0);
  });

  it('stops counting when the person is away', async () => {
    const mock = await start();
    mock.chrome.idle.queryState.mockImplementation(answers('idle'));

    await pass(mock, 3);

    expect(used(mock)).toBe(0);
  });

  it('keeps counting a video that plays without anyone touching the mouse', async () => {
    const mock = await start({ ...video, audible: true });
    mock.chrome.idle.queryState.mockImplementation(answers('idle'));

    await pass(mock, 3);

    expect(used(mock)).toBe(3 * 60_000);
  });

  it('never counts a locked screen', async () => {
    const mock = await start({ ...video, audible: true });
    mock.chrome.idle.queryState.mockImplementation(answers('locked'));

    await pass(mock, 3);

    expect(used(mock)).toBe(0);
  });
});
