/**
 * Calendar events and contacts are kept in chrome.storage only. The website has
 * none, so the time of an earlier visit must not count as "still fresh" there:
 * events and birthdays stayed away after a reload.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const realChrome = globalThis.chrome;
const load = async () => ({
  ...(await import('../../../app/utilities/googleCalendar')),
  ...(await import('../../../app/utilities/googleContacts')),
});

beforeEach(() => {
  vi.resetModules();
  localStorage.setItem('gcal_synced_at', String(Date.now()));
  localStorage.setItem('contacts_birthdays_synced_at', String(Date.now()));
});
afterEach(() => { globalThis.chrome = realChrome; localStorage.clear(); });

describe('Google data after a reload', () => {
  it('counts as never read on the website', async () => {
    delete globalThis.chrome;
    const google = await load();
    expect(google.loadGcalSyncedAt()).toBeNull();
    expect(google.loadContactsSyncedAt()).toBeNull();
  });

  it('keeps its time in the extension, where the data is kept too', async () => {
    globalThis.chrome = { storage: { local: { get: async () => ({}), set: async () => {} } } };
    const google = await load();
    expect(google.loadGcalSyncedAt()).toEqual(expect.any(Number));
    expect(google.loadContactsSyncedAt()).toEqual(expect.any(Number));
  });
});
