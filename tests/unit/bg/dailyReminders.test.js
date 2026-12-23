/** Birthdays and renewals are looked at once a day, and again when they change. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

const NOW = new Date(2026, 11, 21, 10, 0, 0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tick = async (mock) => {
  mock.fireAlarm('UM_TICK');
  await settle(30);
};

describe('birthday and renewal reminders', () => {
  it('reads the lists once a day and again after a change', async () => {
    const mock = createChromeMock({
      local: { occasions_manual: [{ name: 'Asha', type: 'birthday', month: 12, day: 21 }] },
    });
    const get = vi.spyOn(mock.chrome.storage.local, 'get');
    const listReads = () => get.mock.calls.filter(([keys]) => Array.isArray(keys) && keys.includes('occasions_fired')).length;
    await loadWorker(mock);

    await tick(mock);
    await tick(mock);
    expect(listReads()).toBe(1);
    expect(mock.notifications).toHaveLength(1);

    await mock.chrome.storage.local.set({
      occasions_manual: [
        { name: 'Asha', type: 'birthday', month: 12, day: 21 },
        { name: 'Bina', type: 'birthday', month: 12, day: 21 },
      ],
    });
    await settle(30);
    await tick(mock);
    expect(listReads()).toBe(2);
    expect(mock.notifications).toHaveLength(2);

    vi.setSystemTime(new Date(2026, 11, 22, 10, 0, 0));
    await tick(mock);
    expect(listReads()).toBe(3);
  });
});
