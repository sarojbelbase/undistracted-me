/** When Google is asked for the mail permission. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GMAIL_SCOPE, GOOGLE_SCOPES } from '../../../app/constants/urls';

const google = vi.hoisted(() => ({ signInToGoogle: vi.fn(), storeGoogleTokens: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test');
  localStorage.clear();
});
afterEach(() => {
  vi.doUnmock('../../../app/utilities/googleAuth');
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('the request to Google', () => {
  const asked = async (options) => {
    let url;
    vi.stubGlobal('chrome', {
      identity: {
        getRedirectURL: () => 'https://x.chromiumapp.org/',
        launchWebAuthFlow: (details, done) => { url = new URL(details.url); done('https://x.chromiumapp.org/?code=c'); },
      },
      runtime: {},
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ email: 'asha@example.com' }) })));
    const { signInToGoogle } = await import('../../../app/utilities/googleAuth');
    await signInToGoogle(options);
    return url.searchParams;
  };

  it('does not ask for mail at sign-in', async () => {
    const params = await asked();
    expect(params.get('scope')).toBe(GOOGLE_SCOPES);
    expect(params.get('scope')).not.toContain('gmail');
    expect(params.has('include_granted_scopes')).toBe(false);
  });

  it('adds what it is given and keeps what was allowed before', async () => {
    const params = await asked({ email: 'asha@example.com', extra: [GMAIL_SCOPE] });
    expect(params.get('scope')).toBe(`${GOOGLE_SCOPES} ${GMAIL_SCOPE}`);
    expect(params.get('include_granted_scopes')).toBe('true');
    expect(params.get('login_hint')).toBe('asha@example.com');
  });
});

describe('connect', () => {
  const connect = async (argument, mail = 'off') => {
    vi.doMock('../../../app/utilities/googleAuth', async (original) => ({
      ...(await original()), ...google, isGoogleAuthAvailable: () => true,
    }));
    google.signInToGoogle.mockReset().mockRejectedValue(new Error('Sign-in cancelled'));
    const { useSettingsStore } = await import('../../../app/store/useSettingsStore');
    const { useGoogleAccountStore } = await import('../../../app/store/useGoogleAccountStore');
    useSettingsStore.setState({ mailUnread: mail });
    await useGoogleAccountStore.getState().connect(argument);
    return google.signInToGoogle.mock.calls[0][0];
  };

  it.each([
    ['nothing', undefined],
    ['a click event', { type: 'click', target: {}, preventDefault: () => {} }],
  ])('with %s asks for no mail', async (_name, argument) => {
    expect((await connect(argument)).extra).toBeUndefined();
  });

  it('asks for it when told to', async () => {
    expect((await connect({ mail: true })).extra).toEqual([GMAIL_SCOPE]);
  });

  it('keeps it on a later sign-in while the count is on', async () => {
    expect((await connect(undefined, 'all')).extra).toEqual([GMAIL_SCOPE]);
  });
});

describe('the stored setting', () => {
  it('counts anything unknown as off', async () => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { mailUnread: 'loud' }, version: 5 }));
    const { useSettingsStore } = await import('../../../app/store/useSettingsStore');
    expect(useSettingsStore.getState().mailUnread).toBe('off');
    useSettingsStore.getState().setMailUnread('all');
    expect(useSettingsStore.getState().mailUnread).toBe('all');
    useSettingsStore.setState({ mailUnread: true });
    expect(useSettingsStore.getState().mailUnread).toBe('off');
  });
});
