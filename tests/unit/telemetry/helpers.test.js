import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { detectBrowser } from '../../../app/utilities/telemetry/browser';
import {
  buildUninstallUrl,
  buildWelcomeUrl,
  isoWeek,
  daysSince,
} from '../../../app/utilities/telemetry/uninstallUrl';
import { isTelemetryAllowed } from '../../../app/utilities/telemetry/consent';
import { getInstallId, ensureInstallInfo } from '../../../app/utilities/telemetry/installInfo';
import { deriveTourOutcome } from '../../../app/utilities/telemetry/usageSnapshot';

const FF = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' };
const CH = { userAgent: 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36' };

describe('detectBrowser', () => {
  it('detects each browser', () => {
    expect(detectBrowser({ ...CH, brave: {} })).toBe('brave');
    expect(detectBrowser({ userAgent: CH.userAgent, userAgentData: { brands: [{ brand: 'Microsoft Edge' }] } })).toBe('edge');
    expect(detectBrowser({ userAgent: CH.userAgent, userAgentData: { brands: [{ brand: 'Opera' }] } })).toBe('opera');
    expect(detectBrowser({ userAgent: CH.userAgent + ' Vivaldi/6.0' })).toBe('vivaldi');
    expect(detectBrowser({ userAgent: CH.userAgent + ' Edg/130.0' })).toBe('edge');
    expect(detectBrowser({ userAgent: CH.userAgent + ' OPR/110' })).toBe('opera');
    expect(detectBrowser(FF)).toBe('firefox');
    expect(detectBrowser(CH)).toBe('chrome');
    expect(detectBrowser({ userAgent: 'curl/8' })).toBe('other');
    expect(detectBrowser(null)).toBe('other');
  });
});

describe('uninstall + welcome URLs', () => {
  const base = { iid: 'abc-123', version: '5.2.0', browser: 'chrome', days: 12, opens: 40, widgets: 7, tour: 'done' };

  it('has the contract param set in order', () => {
    expect(buildUninstallUrl(base)).toBe(
      'https://undistracted.me/uninstalled?iid=abc-123&v=5.2.0&b=chrome&d=12&o=40&w=7&t=done',
    );
  });
  it('omits iid/o/w/t without consent', () => {
    expect(buildUninstallUrl({ ...base, consent: false })).toBe(
      'https://undistracted.me/uninstalled?v=5.2.0&b=chrome&d=12',
    );
  });
  it('stays under 1023 chars and coerces bad tour', () => {
    const url = buildUninstallUrl({ ...base, iid: 'x'.repeat(5000), tour: 'bogus' });
    expect(url.length).toBeLessThanOrEqual(1023);
    expect(buildUninstallUrl({ ...base, tour: 'bogus' })).toContain('&t=none');
  });
  it('builds welcome URLs, no iid without consent', () => {
    expect(buildWelcomeUrl({ iid: 'abc', version: '5.2.0', browser: 'chrome' })).toBe(
      'https://undistracted.me/welcome?iid=abc&v=5.2.0&b=chrome',
    );
    expect(buildWelcomeUrl({ iid: 'abc', version: '5.2.0', browser: 'firefox', consent: false })).toBe(
      'https://undistracted.me/welcome?v=5.2.0&b=firefox',
    );
  });
  it('computes iso week and days', () => {
    expect(isoWeek(Date.UTC(2026, 11, 11))).toBe('2026-W50');
    expect(isoWeek(Date.UTC(2021, 0, 1))).toBe('2020-W53');
    expect(daysSince(0)).toBe(0);
    expect(daysSince(1000, 1000 + 3 * 86400000 + 5)).toBe(3);
  });
  it('marks unpacked builds with dev=1 so the landing page sends nothing', () => {
    expect(buildUninstallUrl({ ...base, dev: true })).toMatch(/&dev=1$/);
    expect(buildUninstallUrl(base)).not.toContain('dev=');
    expect(buildWelcomeUrl({ iid: 'abc', version: '5.2.0', browser: 'chrome', dev: true })).toBe(
      'https://undistracted.me/welcome?iid=abc&v=5.2.0&b=chrome&dev=1',
    );
  });
});

describe('usage snapshot tour outcome', () => {
  it('derives done|skip|seen|none', () => {
    expect(deriveTourOutcome({ outcome: 'done', seenVersion: '5' })).toBe('done');
    expect(deriveTourOutcome({ outcome: 'skip', seenVersion: '5' })).toBe('skip');
    expect(deriveTourOutcome({ outcome: null, seenVersion: '5' })).toBe('seen');
    expect(deriveTourOutcome({ outcome: null, seenVersion: null })).toBe('none');
  });
});

describe('consent gate', () => {
  afterEach(() => { delete globalThis.chrome; });
  it('is always true off Firefox', async () => {
    expect(await isTelemetryAllowed(CH)).toBe(true);
  });
  it('requires technicalAndInteraction on Firefox', async () => {
    globalThis.chrome = { runtime: {}, permissions: { getAll: async () => ({ data_collection: ['technicalAndInteraction'] }) } };
    expect(await isTelemetryAllowed(FF)).toBe(true);
    globalThis.chrome.permissions.getAll = async () => ({ data_collection: [] });
    expect(await isTelemetryAllowed(FF)).toBe(false);
    globalThis.chrome.permissions.getAll = async () => ({});
    expect(await isTelemetryAllowed(FF)).toBe(false);
  });
  it('fails closed on Firefox, open elsewhere', async () => {
    globalThis.chrome = { runtime: {}, permissions: { getAll: async () => { throw new Error('x'); } } };
    expect(await isTelemetryAllowed(FF)).toBe(false);
    expect(await isTelemetryAllowed(CH)).toBe(true);
  });
});

describe('install id', () => {
  let data;
  beforeEach(() => {
    localStorage.clear();
    data = {};
    globalThis.chrome = {
      runtime: { id: 'x' },
      storage: {
        local: {
          get: async (keys) => Object.fromEntries([].concat(keys).filter((k) => k in data).map((k) => [k, data[k]])),
          set: async (o) => { Object.assign(data, o); },
        },
      },
    };
  });
  afterEach(() => { delete globalThis.chrome; });

  it('migrates a legacy localStorage id into chrome.storage', async () => {
    localStorage.setItem('um_install_id', 'legacy-1');
    expect(await getInstallId()).toBe('legacy-1');
    expect(data.um_install_id).toBe('legacy-1');
  });
  it('prefers chrome.storage and mirrors to localStorage', async () => {
    data.um_install_id = 'canon-1';
    expect(await getInstallId()).toBe('canon-1');
    expect(localStorage.getItem('um_install_id')).toBe('canon-1');
  });
  it('creates and writes both when neither exists', async () => {
    const id = await getInstallId();
    expect(id).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
    expect(data.um_install_id).toBe(id);
    expect(localStorage.getItem('um_install_id')).toBe(id);
  });
  it('flags estimated date for existing installs only', async () => {
    await ensureInstallInfo();
    expect(data.um_install_date_estimated).toBe(true);
    data = {};
    await ensureInstallInfo({ fresh: true });
    expect(data.um_install_date).toBeTypeOf('number');
    expect(data.um_install_date_estimated).toBeUndefined();
  });
});

describe('ensureInstallInfo concurrency', () => {
  it('mints one id when the SW startup refresh and onInstalled race', async () => {
    const data = {};
    globalThis.chrome = {
      storage: {
        local: {
          get: async (keys) => {
            await new Promise((r) => setTimeout(r, 5));
            const out = {};
            for (const k of [].concat(keys)) if (k in data) out[k] = data[k];
            return out;
          },
          set: async (patch) => { Object.assign(data, patch); },
        },
      },
    };
    const { ensureInstallInfo } = await import('../../../app/utilities/telemetry/installInfo.js');
    const [a, b] = await Promise.all([ensureInstallInfo(), ensureInstallInfo({ fresh: true })]);
    expect(a.id).toBe(b.id);
    expect(data.um_install_id).toBe(a.id);
    expect(b.estimated).toBe(false);
    expect(data.um_install_date_estimated).toBe(false);
    delete globalThis.chrome;
  });
});

describe('welcome url ext param', () => {
  it('adds x only when an extension id is given', () => {
    expect(buildWelcomeUrl({ iid: 'abc', version: '5.2.0', browser: 'chrome', ext: 'abcdefghijklmnopabcdefghijklmnop' })).toBe(
      'https://undistracted.me/welcome?iid=abc&v=5.2.0&b=chrome&x=abcdefghijklmnopabcdefghijklmnop',
    );
    expect(buildWelcomeUrl({ iid: 'abc', version: '5.2.0', browser: 'firefox' })).not.toContain('x=');
  });
});

describe('takeLandingId', () => {
  it('returns a valid ph_did and strips it from the url', async () => {
    const { takeLandingId } = await import('../../../app/utilities/telemetry/installInfo.js');
    const hist = { state: null, replaceState: vi.fn() };
    const loc = { search: '?utm_source=reddit&ph_did=0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b', pathname: '/', hash: '' };
    expect(takeLandingId(loc, hist)).toBe('0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b');
    expect(hist.replaceState).toHaveBeenCalledWith(null, '', '/?utm_source=reddit');
  });
  it('rejects junk ids but still strips the param', async () => {
    const { takeLandingId } = await import('../../../app/utilities/telemetry/installInfo.js');
    const hist = { state: null, replaceState: vi.fn() };
    expect(takeLandingId({ search: '?ph_did=<script>', pathname: '/', hash: '' }, hist)).toBeNull();
    expect(hist.replaceState).toHaveBeenCalledWith(null, '', '/');
    expect(takeLandingId({ search: '', pathname: '/', hash: '' }, hist)).toBeNull();
  });
});
