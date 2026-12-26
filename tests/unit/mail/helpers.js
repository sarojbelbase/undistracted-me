/** A browser with profiles, sign-ins and a Gmail that answers as told. */
import { vi } from 'vitest';
import { createChromeMock } from '../bg/chromeMock';
import { homeProfile, writeRegistry } from '../../../app/profiles/registry';

export const WORK = { id: 'w', name: 'Work', color: 'Blueberry', icon: 'briefcase', account: { email: 'ravi@example.com' } };
export const HOUR = 3_600_000;

export const tokens = (who, expiresAt = Date.now() + HOUR) =>
  ({ access_token: `at-${who}`, refresh_token: `rt-${who}`, expires_at: expiresAt });

export const settings = (mailUnread) => JSON.stringify({ state: { mailUnread }, version: 5 });

export const parked = (who, mail, expiresAt) =>
  ({ v: 1, ls: { undistracted_settings: settings(mail) }, cl: { google_tokens: tokens(who, expiresAt) } });

const reply = (status, body) => ({
  ok: status < 300,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

/**
 * `fetch` for Gmail and our token endpoint. `gmail(token, url)` returns a number
 * of conversations, a status or `[status, body]`.
 */
export function stubNetwork({ gmail = () => 2, renew = () => [200, { access_token: 'at-new', expires_in: 3600 }] } = {}) {
  const fetch = vi.fn(async (input, init) => {
    const url = String(input);
    if (url.includes('/auth/google/token')) return reply(...await renew(JSON.parse(init.body)));
    const said = await gmail(init.headers.Authorization.replace('Bearer ', ''), url);
    if (Array.isArray(said)) return reply(...said);
    if (said >= 100) return reply(said, {});
    return reply(200, { messagesUnread: said + 1, threadsUnread: said });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

export async function browser({ local = {}, profiles = [WORK], live = 'me', activeId = 'home' } = {}) {
  const mock = createChromeMock({ local: { ...(live ? { google_tokens: tokens(live) } : {}), ...local } });
  mock.chrome.identity = { launchWebAuthFlow: () => {} };
  vi.stubGlobal('chrome', mock.chrome);
  await writeRegistry({ items: [homeProfile(), ...profiles], activeId });
  return mock;
}
