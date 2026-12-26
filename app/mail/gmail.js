/** Gmail: the number of unread mails, and the address of the inbox. */
import { GMAIL_LABELS_API, GMAIL_WEB_URL } from '../constants/urls.js';
import { isOfflineError, netFetch } from '../utilities/online';

/** Gmail's own label for each thing we count. */
const LABELS = { inbox: 'INBOX', all: 'UNREAD' };

/** A 403 with one of these says nothing about what the user allowed. */
const NOT_ABOUT_PERMISSION = /accessNotConfigured|SERVICE_DISABLED|rateLimitExceeded|RATE_LIMIT_EXCEEDED/i;

/** `code`: `signed_out`, `no_permission`, `offline` or `failed`. */
export class MailError extends Error {
  constructor(code) {
    super(code);
    this.name = 'MailError';
    this.code = code;
  }
}

async function codeOf(res) {
  if (res.status === 401) return 'signed_out';
  if (res.status !== 403) return 'failed';
  const body = await res.text().catch(() => '');
  return NOT_ABOUT_PERMISSION.test(body) ? 'failed' : 'no_permission';
}

/**
 * @param {string} token a Google access token with the mail scope
 * @param {'inbox'|'all'} scope
 * @returns {Promise<{ messages: number, threads: number }>}
 */
export async function fetchUnread(token, scope) {
  let res;
  let data;
  try {
    res = await netFetch(`${GMAIL_LABELS_API}/${LABELS[scope] ?? LABELS.inbox}?fields=messagesUnread,threadsUnread`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) data = await res.json();
  } catch (err) {
    throw new MailError(isOfflineError(err) ? 'offline' : 'failed');
  }
  if (!res.ok) throw new MailError(await codeOf(res));
  return { messages: Number(data?.messagesUnread) || 0, threads: Number(data?.threadsUnread) || 0 };
}

/** The inbox of this account, also when the browser is signed in to several. */
export const inboxUrl = (email) =>
  email ? `${GMAIL_WEB_URL}?authuser=${encodeURIComponent(email)}` : GMAIL_WEB_URL;
