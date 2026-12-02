/**
 * Subscriptions widget: pure constants and storage keys.
 *
 * This module is imported by the service worker (bg.js) and the MCP handler,
 * so keep it free of React / DOM / icon / dayjs imports: only data.
 */

export const MAX_ROWS = 3;

export const CURRENCIES = Object.freeze(['USD', 'NPR', 'INR', 'EUR', 'GBP']);

// perMonth converts any cycle to a monthly cost for the totals.
export const CYCLES = Object.freeze([
  { id: 'weekly', label: 'Weekly', per: 'wk', unit: 'week', step: 1, perMonth: 52 / 12 },
  { id: 'monthly', label: 'Monthly', per: 'mo', unit: 'month', step: 1, perMonth: 1 },
  { id: 'quarterly', label: 'Quarterly', per: 'qtr', unit: 'month', step: 3, perMonth: 1 / 3 },
  { id: 'yearly', label: 'Yearly', per: 'yr', unit: 'year', step: 1, perMonth: 1 / 12 },
]);

export const CYCLE_MAP = Object.freeze(Object.fromEntries(CYCLES.map((c) => [c.id, c])));

/** Storage keys (chrome.storage.local). Never read these directly from UI code. */
export const SUBSCRIPTIONS_KEYS = Object.freeze({
  items: 'subscriptions:items',
  meta: 'subscriptions:meta',
});
