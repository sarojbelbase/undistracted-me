/** Upstream answers are kept at the edge, without anything about the caller. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { makeReq, ORIGINS } from './helpers.js';
import { onRequest as favicon } from '../../../api/favicon.js';
import { makeProxy } from '../../../api/_proxy.js';
import { onRequest as chart } from '../../../api/stocks/chart.js';

let stored;
let fetchSpy;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('caches', {
    default: {
      match: async (key) => stored.get(key)?.clone(),
      put: async (key, res) => { stored.set(key, res); },
    },
  });
  fetchSpy = vi.fn(async () => new Response('{"ok":1}', { headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => vi.unstubAllGlobals());

const get = (handler, origin, query) => handler({ request: makeReq({ origin, query }), env: {} });

describe('edge caching', () => {
  it('asks upstream once and answers every caller with its own origin', async () => {
    const first = await get(favicon, ORIGINS.firefox, { domain: 'example.com' });
    const second = await get(favicon, ORIGINS.chrome, { domain: 'Example.com' });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(first.headers.get('Access-Control-Allow-Origin')).toBe(ORIGINS.firefox);
    expect(second.headers.get('Access-Control-Allow-Origin')).toBe(ORIGINS.chrome);
    expect(second.headers.get('Cache-Control')).toContain('max-age=604800');
    expect([...stored.values()][0].headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('shares one answer between neighbours', async () => {
    const forecast = makeProxy('https://upstream.example/forecast');
    await get(forecast, ORIGINS.chrome, { latitude: '27.71720', longitude: '85.32400' });
    const res = await get(forecast, ORIGINS.chrome, { latitude: '27.72049', longitude: '85.32011' });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe('https://upstream.example/forecast?latitude=27.72&longitude=85.32');
    expect(await res.json()).toEqual({ ok: 1 });
  });

  it('keeps a chart only when the provider says it is good', async () => {
    fetchSpy.mockImplementation(async () => new Response('{"s":"error"}'));
    const res = await get(chart, ORIGINS.chrome, { symbol: 'NABIL' });
    await get(chart, ORIGINS.chrome, { symbol: 'NABIL' });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.headers.get('Cache-Control')).toBeNull();

    fetchSpy.mockImplementation(async () => new Response('{"s":"ok"}'));
    await get(chart, ORIGINS.chrome, { symbol: 'NABIL' });
    await get(chart, ORIGINS.firefox, { symbol: 'NABIL' });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('keeps no failed answer', async () => {
    fetchSpy.mockImplementation(async () => new Response('no', { status: 500 }));
    const joke = makeProxy('https://upstream.example/joke');
    const res = await get(joke, ORIGINS.chrome, {});
    await get(joke, ORIGINS.chrome, {});

    expect(res.status).toBe(500);
    expect(res.headers.get('Cache-Control')).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
});
