import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { blockSite } from '../../../app/mcp/handlers/blocking.js';
import { normalizeSubscriptionInput } from '../../../app/mcp/handlers/subscriptions.js';
import { mapPocketFoldersForMcp } from '../../../app/mcp/handlers/pocket.js';
import { syncManualRulesFromMirror } from '../../../app/utilities/siteBlocker.js';

let store;
let rules;

beforeEach(() => {
  store = {};
  rules = [];
  globalThis.chrome = {
    runtime: { id: 'x', getURL: (p) => `chrome-extension://x${p}`, sendMessage: async () => {} },
    storage: {
      local: {
        get: async (key) => ({ [key]: store[key] }),
        set: async (values) => Object.assign(store, values),
      },
    },
    declarativeNetRequest: {
      getDynamicRules: async () => rules,
      updateDynamicRules: async ({ addRules }) => {
        rules = addRules;
      },
    },
  };
});

afterEach(() => {
  delete globalThis.chrome;
});

describe('block_site takes only real site names', () => {
  it.each(['*.youtube.com', 'not a domain', '^', 'a|b.com', 'localhost', 'chrome://extensions'])(
    'refuses %s and saves nothing',
    async (site) => {
      await expect(blockSite({ site })).rejects.toThrow(/cannot be blocked/);
      expect(store.blocked_sites).toBeUndefined();
    },
  );

  it('writes a name with other letters the way the browser does', async () => {
    await blockSite({ site: 'münchen.de' });
    expect(store.blocked_sites[0].domain).toBe('xn--mnchen-3ya.de');
  });

  it('reads a bare word as a .com, like the Settings form', async () => {
    await blockSite({ site: ' youtube ' });
    expect(store.blocked_sites[0].domain).toBe('youtube.com');
  });
});

describe('a bad entry already saved', () => {
  it('does not stop the other blocks from applying', async () => {
    store.blocked_sites = [
      { domain: '*.youtube.com', infinite: true },
      { domain: 'reddit.com', infinite: true },
    ];
    await syncManualRulesFromMirror();
    expect(rules.map((r) => r.condition.urlFilter)).toEqual(['||reddit.com/']);
  });
});

describe('add_subscription dates', () => {
  it.each(['2026-13-45', '2026-02-30', '2027-02-29', 'tomorrow', 20270101])('refuses %s', (startDate) => {
    expect(() => normalizeSubscriptionInput({ name: 'A', amount: 1, startDate })).toThrow(/real date/);
  });

  it('takes a leap day', () => {
    expect(normalizeSubscriptionInput({ name: 'A', amount: 1, startDate: '2028-02-29' }).startDate).toBe('2028-02-29');
  });
});

describe('list_pocket_folders counts', () => {
  it('counts the live items in each folder', () => {
    const items = [{ folderIds: ['f1'] }, { folderIds: ['f1'], deletedAt: 5 }, { folderIds: [] }];
    expect(mapPocketFoldersForMcp([{ id: 'f1', name: 'Reading' }], items)).toEqual([
      { id: 'f1', name: 'Reading', count: 1 },
    ]);
  });
});
