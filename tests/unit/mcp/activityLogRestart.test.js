import { describe, it, expect, vi, afterEach } from 'vitest';

describe('the activity log after the service worker restarts', () => {
  afterEach(() => {
    delete globalThis.chrome;
  });

  it('adds to the saved calls instead of writing over them', async () => {
    const store = { um_mcp_activity: [{ tool: 'block_site', time: 1, ok: true }] };
    globalThis.chrome = {
      storage: {
        local: {
          get: async (key) => ({ [key]: store[key] }),
          set: async (values) => Object.assign(store, values),
        },
      },
    };
    vi.resetModules(); // a fresh worker: nothing in memory
    const { logCall } = await import('../../../app/mcp/activityLog.js');

    logCall('list_profiles', true);
    logCall('search_pocket', false);
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(store.um_mcp_activity.map((e) => e.tool)).toEqual(['block_site', 'list_profiles', 'search_pocket']);
  });
});
