import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPostHogProvider, uuidv7 } from '../../../app/utilities/telemetry/posthog';

const HOST = 'https://us.i.posthog.com';

let fetchMock;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  fetchMock = vi.fn(() => Promise.resolve({ ok: true }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const sentBatch = (call = 0) => JSON.parse(fetchMock.mock.calls[call][1].body);

describe('PostHog lite provider', () => {
  it('batches events to /batch/ as text/plain with key, distinct id and session', async () => {
    const p = createPostHogProvider();
    await p.init({ key: 'phc_k', host: HOST });
    p.identify('abc-123');
    p.register({ app_version: '9.9.9' });
    p.capture('widget_added', { widget_type: 'clock' });
    p.capture('app_opened', {});
    expect(fetchMock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1100);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe(`${HOST}/batch/`);
    expect(opts.headers['Content-Type']).toBe('text/plain');
    const body = sentBatch();
    expect(body.api_key).toBe('phc_k');
    expect(body.batch).toHaveLength(2);
    const [e1, e2] = body.batch;
    expect(e1.event).toBe('widget_added');
    expect(e1.properties).toMatchObject({
      widget_type: 'clock', app_version: '9.9.9', distinct_id: 'abc-123', $lib: 'web',
    });
    expect(e1.properties.$session_id).toBe(e2.properties.$session_id);
    expect(e1.uuid).not.toBe(e2.uuid);
  });

  it('never sends which site was blocked or being opened', async () => {
    vi.stubGlobal('location', {
      href: 'chrome-extension://abc/blocked.html?d=youtube.com#top',
      protocol: 'chrome-extension:', host: 'abc', pathname: '/blocked.html', search: '?d=youtube.com',
    });
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://news.example/');
    const p = createPostHogProvider();
    await p.init({ key: 'k', host: HOST });
    p.capture('block_page_shown', {});
    vi.advanceTimersByTime(1100);
    const sent = JSON.stringify(sentBatch());
    expect(sent).not.toContain('youtube.com');
    expect(sent).not.toContain('news.example');
    expect(sentBatch().batch[0].properties.$current_url).toBe('chrome-extension://abc/blocked.html');
  });

  it('keeps the identified id across loads', async () => {
    const a = createPostHogProvider();
    await a.init({ key: 'k', host: HOST });
    a.identify('install-1');
    const b = createPostHogProvider();
    await b.init({ key: 'k', host: HOST });
    b.capture('early', {});
    vi.advanceTimersByTime(1100);
    expect(sentBatch().batch[0].properties.distinct_id).toBe('install-1');
  });

  it('sends nothing before init or after opt out', async () => {
    const p = createPostHogProvider();
    p.capture('early', {});
    await p.init({ key: 'k', host: HOST });
    p.optOut();
    p.capture('late', {});
    vi.advanceTimersByTime(2000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('flushes right away over sendBeacon when asked', async () => {
    const beacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon, userAgent: navigator.userAgent });
    const p = createPostHogProvider();
    await p.init({ key: 'k', host: HOST });
    p.capture('session_engaged', { s: 1 }, { transport: 'sendBeacon' });
    expect(beacon).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('starts a new session after 30 idle minutes', async () => {
    const p = createPostHogProvider();
    await p.init({ key: 'k', host: HOST });
    p.capture('a', {});
    vi.advanceTimersByTime(1100);
    vi.setSystemTime(Date.now() + 31 * 60 * 1000);
    p.capture('b', {});
    vi.advanceTimersByTime(1100);
    const s1 = sentBatch(0).batch[0].properties.$session_id;
    const s2 = sentBatch(1).batch[0].properties.$session_id;
    expect(s1).not.toBe(s2);
  });

  it('makes valid time-ordered v7 uuids', () => {
    const a = uuidv7(1000);
    const b = uuidv7(2000);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
  });
});
