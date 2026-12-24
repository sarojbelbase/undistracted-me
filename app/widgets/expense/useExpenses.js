import { useState, useCallback, useMemo, useEffect } from 'react';
import {
  CupFill,
  CartFill,
  CarFrontFill,
  BagFill,
  Film,
  HeartPulseFill,
  LightningChargeFill,
  HouseFill,
  GiftFill,
  AirplaneFill,
  BriefcaseFill,
  LaptopFill,
  ShieldFill,
  GridFill,
} from '../../icons';
import { onDay, startOf, startOfDay, endOfDay } from './dates';
import { snackbar } from '../../components/ui/Snackbar';
import {
  DEFAULT_CATEGORIES as DEFAULT_CATEGORY_DATA,
  WIDGET_SETTINGS_DEFAULTS,
} from '../../constants/defaults.js';

const MAX_ENTRIES = 500;
const PREFIX = 'expense_data_';
const LEGACY_PREFIX = 'widgetSettings_';
const MIGRATED_MARKER = 'expense_migrated_';

// One-time migration: move expenses from old widgetSettings_ key to expense_data_
// Also strips expense entries from the old key so clear-all actually works.
function migrateIfNeeded(widgetId) {
  try {
    const newKey = PREFIX + widgetId;
    const oldKey = LEGACY_PREFIX + widgetId;
    const markerKey = MIGRATED_MARKER + widgetId;
    if (localStorage.getItem(markerKey)) return; // already migrated

    // If new key already has data (e.g. from CSV import before first load),
    // preserve it: just mark migration done and clean old key.
    const existingNew = localStorage.getItem(newKey);
    if (existingNew) {
      // Still strip old key so future clears don't resurrect old data
      _stripExpenseEntries(oldKey);
      localStorage.setItem(markerKey, '1');
      return;
    }

    const raw = localStorage.getItem(oldKey);
    if (!raw) {
      localStorage.setItem(markerKey, '1');
      return;
    }

    const p = JSON.parse(raw);
    if (Array.isArray(p)) {
      localStorage.setItem(newKey, JSON.stringify(p));
      localStorage.removeItem(oldKey);
      localStorage.setItem(markerKey, '1');
      return;
    }

    if (typeof p === 'object' && p !== null) {
      const expenseKeys = Object.keys(p).filter(k => /^\d+$/.test(k));
      const entries = expenseKeys.map(k => p[k]).filter(v => v && typeof v === 'object');

      if (entries.length > 0) {
        entries.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        localStorage.setItem(newKey, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
        _stripExpenseEntries(oldKey);
      }

      localStorage.setItem(markerKey, '1');
    }
  } catch { /* ignore */ }
}

// Remove numeric (expense) keys from the old mixed-format key, keep only settings
function _stripExpenseEntries(oldKey) {
  try {
    const raw = localStorage.getItem(oldKey);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (Array.isArray(p)) { localStorage.removeItem(oldKey); return; }
    if (typeof p === 'object' && p !== null) {
      const clean = {};
      for (const k of Object.keys(p)) {
        if (!/^\d+$/.test(k)) clean[k] = p[k];
      }
      localStorage.setItem(oldKey, JSON.stringify(clean));
    }
  } catch { /* ignore */ }
}

/** Newest first, the order the list and its day headings count on. */
const newestFirst = (list) => [...list].sort((a, b) => b.createdAt - a.createdAt);

const mkId = () => `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

// Category icons (React components) attached to the pure category data defined
// in constants/defaults.js. Keeping the icons here (not in defaults.js) lets the
// service worker import defaults.js without pulling in the icon registry.
const CATEGORY_ICONS = {
  bills: LightningChargeFill,
  rent: HouseFill,
  groceries: CartFill,
  health: HeartPulseFill,
  food: CupFill,
  shopping: BagFill,
  tech: LaptopFill,
  gifts: GiftFill,
  transport: CarFrontFill,
  travel: AirplaneFill,
  work: BriefcaseFill,
  insurance: ShieldFill,
  entertainment: Film,
  other: GridFill,
};

export const DEFAULT_CATEGORIES = DEFAULT_CATEGORY_DATA.map((c) => ({
  ...c,
  Icon: CATEGORY_ICONS[c.id],
}));

export function getCategoryInfo(catId) {
  return (
    DEFAULT_CATEGORIES.find((c) => c.id === catId) ??
    DEFAULT_CATEGORIES.find((c) => c.id === 'other')
  );
}

// ─── Shared settings defaults ───────────────────────────────────────────────

// Defined in constants/defaults.js (WIDGET_SETTINGS_DEFAULTS.expense).
export const DEFAULT_EXPENSE_SETTINGS = WIDGET_SETTINGS_DEFAULTS.expense;

export const RANGE_CONFIG = {
  week: { budgetKey: 'weekBudget', label: 'Weekly', periodLabel: 'This week spending' },
  month: { budgetKey: 'monthBudget', label: 'Monthly', periodLabel: 'This month spending' },
  year: { budgetKey: 'yearBudget', label: 'Yearly', periodLabel: 'This year spending' },
};

// Pure read: no side effects (safe to call during render).
function read(widgetId) {
  try {
    const raw = localStorage.getItem(PREFIX + widgetId);
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p : [];
  } catch { return []; }
}

function load(widgetId) {
  // Only run migration once: check marker before calling the function
  const markerKey = MIGRATED_MARKER + widgetId;
  if (!localStorage.getItem(markerKey)) {
    migrateIfNeeded(widgetId);
  }
  return read(widgetId);
}

function save(widgetId, list) {
  try {
    const t = list.slice(0, MAX_ENTRIES);
    localStorage.setItem(PREFIX + widgetId, JSON.stringify(t));
    return t;
  } catch { return list; }
}

// ─── Summary computation ─────────────────────────────────────────────────────

/**
 * Only entries in the shown currency can be added together. Amounts are never
 * converted, so entries saved in another currency stay in the list under their
 * own symbol and are left out of totals. Entries with no currency count.
 */
export function inCurrency(list, currency) {
  return list.filter((e) => !e.currency || !currency || e.currency === currency);
}

export function computeSummary(list, range, weekStartsOn, currency) {
  const since = startOf(range, weekStartsOn);
  const filtered = inCurrency(list, currency).filter((e) => e.createdAt >= since);
  const byCat = {};
  filtered.forEach((e) => {
    byCat[e.category] = (byCat[e.category] ?? 0) + e.amount;
  });
  const sorted = Object.entries(byCat)
    .sort(([, a], [, b]) => b - a)
    .map(([cat, total]) => ({ category: cat, total }));
  return {
    total: sorted.reduce((s, c) => s + c.total, 0),
    byCategory: sorted,
    count: filtered.length,
  };
}

// ─── Day comparison ──────────────────────────────────────────────────────────

export function computeDayComparison(rawList, currency) {
  const list = inCurrency(rawList, currency);
  const todayStart = startOfDay(0);
  const todayEnd = endOfDay(0);
  const yesterdayStart = startOfDay(1);
  const yesterdayEnd = endOfDay(1);

  const todayItems = list.filter((e) => e.createdAt >= todayStart && e.createdAt <= todayEnd);
  const yesterdayItems = list.filter((e) => e.createdAt >= yesterdayStart && e.createdAt <= yesterdayEnd);

  const todayTotal = todayItems.reduce((s, e) => s + e.amount, 0);
  const yesterdayTotal = yesterdayItems.reduce((s, e) => s + e.amount, 0);

  let pctChange = 0;
  if (yesterdayTotal > 0) {
    pctChange = ((todayTotal - yesterdayTotal) / yesterdayTotal) * 100;
  } else if (todayTotal > 0) {
    pctChange = 100;
  }

  return {
    today: { total: todayTotal, count: todayItems.length },
    yesterday: { total: yesterdayTotal, count: yesterdayItems.length },
    pctChange,
    maxForBar: Math.max(todayTotal, yesterdayTotal, 1),
  };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useExpenses(widgetId, currency = 'USD', weekStartsOn = 'monday', timeRange = 'week') {
  // Pure read during render: the one-time legacy migration (a localStorage
  // write) is deferred to an effect so the render phase stays side-effect free.
  const [expenses, setExpenses] = useState(() => read(widgetId));

  useEffect(() => {
    // One-time migration: move expenses from the legacy `widgetSettings_*` key.
    // Marker-guarded (runs once ever); if it moved data, refresh state.
    const markerKey = MIGRATED_MARKER + widgetId;
    if (localStorage.getItem(markerKey)) return;
    migrateIfNeeded(widgetId);
    setExpenses(read(widgetId));
  }, [widgetId]);

  const summary = useMemo(
    () => computeSummary(expenses, timeRange, weekStartsOn, currency),
    [expenses, timeRange, weekStartsOn, currency],
  );

  const dayComparison = useMemo(
    () => computeDayComparison(expenses, currency),
    [expenses, currency],
  );

  const isEmpty = expenses.length === 0;

  const addExpense = useCallback(
    ({ amount, category, note = '', date }) => {
      if (!amount || amount <= 0 || !category) return;
      const trimmedNote = String(note).trim().slice(0, 100);
      const entry = {
        id: mkId(),
        amount: Number.parseFloat(amount.toFixed(2)),
        currency,
        category,
        // Omit empty notes entirely (no `note: ""` in storage)
        ...(trimmedNote ? { note: trimmedNote } : {}),
        createdAt: date ? onDay(date, Date.now()) : Date.now(),
      };
      const next = newestFirst([entry, ...expenses]);
      // Persist (and truncate) OUTSIDE the state updater: setState updaters must
      // be pure; save() performs a synchronous localStorage write.
      setExpenses(save(widgetId, next));
    },
    [currency, widgetId, expenses],
  );

  const deleteExpense = useCallback(
    (expId) => {
      const removed = expenses.find((e) => e.id === expId);
      const next = expenses.filter((e) => e.id !== expId);
      setExpenses(save(widgetId, next));
      if (!removed) return;
      // Undo reads the stored list, not this closure's, so it stays correct
      // after other edits made inside the six second window.
      snackbar('Expense deleted.', {
        action: 'Undo',
        onAction: () => {
          const current = read(widgetId);
          if (current.some((e) => e.id === removed.id)) return;
          setExpenses(save(widgetId, newestFirst([...current, removed])));
        },
      });
    },
    [widgetId, expenses],
  );

  // Update an existing expense, keeping its id, currency and time of day.
  const updateExpense = useCallback(
    (expId, fields = {}) => {
      const idx = expenses.findIndex((e) => e.id === expId);
      if (idx === -1) return;
      const existing = expenses[idx];
      const nextEntry = { ...existing };

      if (fields.amount != null) {
        const nextAmount = Number.parseFloat(Number(fields.amount).toFixed(2));
        // Reject non-positive amounts (mirrors the modal's disabled button).
        if (!Number.isFinite(nextAmount) || nextAmount <= 0) return;
        nextEntry.amount = nextAmount;
      }
      if (fields.category) nextEntry.category = fields.category;
      if (fields.note !== undefined) {
        const trimmedNote = String(fields.note).trim().slice(0, 100);
        if (trimmedNote) nextEntry.note = trimmedNote;
        else delete nextEntry.note; // clearing a note removes the key
      }

      if (fields.date) nextEntry.createdAt = onDay(fields.date, existing.createdAt);

      const next = expenses.slice();
      next[idx] = nextEntry;
      setExpenses(save(widgetId, nextEntry.createdAt === existing.createdAt ? next : newestFirst(next)));
    },
    [widgetId, expenses],
  );

  const clearAll = useCallback(() => {
    setExpenses([]);
    save(widgetId, []);
  }, [widgetId]);

  // Re-read from localStorage when import/clear fires the custom event
  useEffect(() => {
    const handler = (e) => {
      if (e.detail?.widgetId === widgetId) {
        setExpenses(load(widgetId));
      }
    };
    globalThis.addEventListener('expense_data_changed', handler); // NOSONAR
    return () => globalThis.removeEventListener('expense_data_changed', handler); // NOSONAR
  }, [widgetId]);

  return {
    expenses, addExpense, deleteExpense, updateExpense, clearAll,
    summary, dayComparison, isEmpty,
  };
}
