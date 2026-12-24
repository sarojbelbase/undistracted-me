import { describe, it, expect, vi } from 'vitest';
import {
  isDevHost,
  isDevInstall,
  isTelemetryEnvironment,
} from '../../../app/utilities/telemetry/environment';

const mgmt = (installType) => ({
  management: { getSelf: vi.fn(async () => ({ installType })) },
});

describe('isDevHost', () => {
  it.each([
    'localhost',
    '127.0.0.1',
    '127.10.0.4',
    '0.0.0.0',
    '[::1]',
    'tree.localhost',
    'app.test',
    'mybox.local',
    '192.168.1.20',
    '10.0.0.5',
    '172.20.3.4',
    'undistracted-me-landing.pages.dev',
    'abc123.undistracted-me.pages.dev',
    'LOCALHOST',
    'localhost.',
  ])('treats %s as a dev host', (host) => {
    expect(isDevHost(host)).toBe(true);
  });

  it.each([
    'app.undistracted.me',
    'undistracted.me',
    'www.undistracted.me',
    'dfgbijakkhepoonhaelocdmcleeehmef',
    '1d40f318-02eb-4074-8d2c-50f68ddf4777',
    'localhost.example.com',
    'test.undistracted.me',
    '172.32.0.1',
    '',
    undefined,
  ])('treats %s as a real host', (host) => {
    expect(isDevHost(host)).toBe(false);
  });
});

describe('isDevInstall', () => {
  it('is true for an unpacked / temporary extension', async () => {
    expect(await isDevInstall(mgmt('development'))).toBe(true);
  });

  it('is false for a store install', async () => {
    expect(await isDevInstall(mgmt('normal'))).toBe(false);
  });

  it('works with the callback form of getSelf', async () => {
    const api = { management: { getSelf: (cb) => { cb({ installType: 'development' }); } } };
    expect(await isDevInstall(api)).toBe(true);
  });

  it('is false without the API, on error or on a slow answer', async () => {
    expect(await isDevInstall(null)).toBe(false);
    expect(await isDevInstall({ management: { getSelf: () => Promise.reject(new Error('x')) } })).toBe(false);
    expect(await isDevInstall({ management: { getSelf: () => new Promise(() => {}) } }, 10)).toBe(false);
  });
});

describe('isTelemetryEnvironment', () => {
  const prod = { dev: false, inDev: false, api: null };

  it('sends from a production build on a real host', async () => {
    expect(await isTelemetryEnvironment({ ...prod, hostname: 'app.undistracted.me' })).toBe(true);
    expect(await isTelemetryEnvironment({ ...prod, hostname: 'dfgbijakkhepoonhaelocdmcleeehmef', api: mgmt('normal') })).toBe(true);
  });

  it('never sends in dev mode', async () => {
    expect(await isTelemetryEnvironment({ ...prod, dev: true, hostname: 'app.undistracted.me' })).toBe(false);
  });

  it('never sends from a production build served on localhost', async () => {
    expect(await isTelemetryEnvironment({ ...prod, hostname: 'localhost' })).toBe(false);
  });

  it('never sends from an unpacked extension that shares the store id', async () => {
    expect(
      await isTelemetryEnvironment({ ...prod, hostname: 'dfgbijakkhepoonhaelocdmcleeehmef', api: mgmt('development') }),
    ).toBe(false);
  });

  it('VITE_TELEMETRY_IN_DEV=true sends from dev anyway', async () => {
    expect(await isTelemetryEnvironment({ dev: true, inDev: true, hostname: 'localhost', api: null })).toBe(true);
  });

  it('reads the env flags by default', async () => {
    vi.stubEnv('VITE_TELEMETRY_IN_DEV', 'true');
    try {
      expect(await isTelemetryEnvironment({ hostname: 'localhost', api: null })).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
