/**
 * Local MCP handlers for the "subscriptions" tool group.
 *
 * Runs in the service worker (`app/bg.js` context). `subscriptionsStore` is the
 * single access point for subscription state and is SW-safe (it hydrates from
 * `chrome.storage.local`). Results are plain objects with no sensitive fields.
 *
 * @since 4.14.0
 */

import {
  getSnapshot,
  whenHydrated,
  saveSub,
  flush,
} from '../../widgets/subscriptions/subscriptionsStore';
import { nextRenewalDate } from '../../widgets/subscriptions/renewalDate';
import { CYCLE_MAP } from '../../widgets/subscriptions/constants';
import { todayStr } from '../../utilities/date';

const VALID_CURRENCIES = new Set(['USD', 'NPR', 'INR', 'EUR', 'GBP']);
const VALID_CYCLES = new Set(['weekly', 'monthly', 'quarterly', 'yearly']);

/** A subscription as a plain MCP result (adds the computed next renewal). */
export function mapSubForMcp(sub) {
  if (!sub) return null;
  return {
    id: sub.id,
    name: sub.name,
    amount: sub.amount,
    currency: sub.currency,
    cycle: sub.cycle,
    startDate: sub.startDate,
    paused: !!sub.paused,
    nextRenewal: nextRenewalDate(sub.startDate, sub.cycle, todayStr()),
  };
}

/** True for a `YYYY-MM-DD` that is on the calendar: not 2026-02-30. */
function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Validate an add_subscription payload, returning a normalised sub or throwing. */
export function normalizeSubscriptionInput(args) {
  const name = (args?.name ?? '').trim();
  if (!name) throw new Error('A subscription name is required.');
  const amount = Number(args?.amount);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('A non-negative amount is required.');
  }
  const currency = args?.currency ?? 'USD';
  if (!VALID_CURRENCIES.has(currency)) {
    throw new Error(`Unknown currency: ${currency}`);
  }
  const cycle = args?.cycle ?? 'monthly';
  if (!VALID_CYCLES.has(cycle)) {
    throw new Error(`Unknown cycle: ${cycle}`);
  }
  // Default the anchor to the next occurrence from today when not provided.
  const startDate = args?.startDate ?? todayStr();
  if (!isRealDate(startDate)) {
    throw new Error('startDate must be a real date as YYYY-MM-DD.');
  }
  return {
    id: crypto.randomUUID(),
    presetId: null,
    name,
    amount,
    currency,
    cycle,
    startDate,
    paused: false,
  };
}

/**
 * `list_subscriptions`: every tracked subscription, mapped for MCP.
 * @since 4.14.0
 */
export async function listSubscriptions() {
  await whenHydrated();
  const items = getSnapshot().items;
  return (Array.isArray(items) ? items : []).map(mapSubForMcp).filter(Boolean);
}

/**
 * `add_subscription`: add a subscription, returning the created record.
 * @since 4.14.0
 */
export async function addSubscription(args = {}) {
  const sub = normalizeSubscriptionInput(args);
  await whenHydrated();
  saveSub(sub);
  await flush();
  return mapSubForMcp(sub);
}

// Re-export the cycle map so tests have one import surface.
export { CYCLE_MAP };
