/** A routine that opens several sites groups them without asking for more permission. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from './chromeMock';

// Monday 21 December 2026, 10:00:05 local.
const NOW = new Date(2026, 11, 21, 10, 0, 5);
const routine = {
  id: 'r1',
  enabled: true,
  trigger: { type: 'schedule', time: '10:00', days: [1] },
  actions: [{ type: 'openTabGroup', params: { urls: ['https://a.example/', 'https://b.example/'], title: 'Morning' } }],
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('a scheduled routine that opens sites', () => {
  it('groups them', async () => {
    const mock = createChromeMock({ local: { um_routines_sw: [routine] } });
    await loadWorker(mock);
    await settle();
    expect(mock.openedTabs).toHaveLength(2);
    expect(mock.chrome.tabs.group).toHaveBeenCalledTimes(1);
    expect(mock.chrome.tabs.group.mock.calls[0][0].tabIds).toHaveLength(2);
  });
});
