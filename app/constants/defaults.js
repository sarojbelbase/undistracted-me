/**
 * ─── Defaults: Single Source of Truth ────────────────────────────────────────
 *
 * Every default value in the app lives here so it can be read and modified from
 * one place. Components, stores and hooks import from this module instead of
 * hardcoding fallbacks inline.
 *
 * ⚠️  Keep this file PURE: no React / bootstrap-icons / DOM imports. It is
 *     transitively imported by the service worker (`bg.js` via
 *     `constants/notifications.js`), which must stay lean. UI-only decorations
 *     (e.g. expense category icons) live in their own feature module and are
 *     attached to the data defined here.
 *
 * Sections:
 *   • APP_SETTINGS_DEFAULTS   : global settings store (useSettingsStore)
 *   • WIDGET_SETTINGS_DEFAULTS: per-widget-type default settings
 *   • NOTIFICATION_TYPES      : notification type registry + enabled defaults
 *   • Widget constants         : default symbols, periods, categories, etc.
 */

import { DEFAULT_MODULES, DEFAULT_BEHAVIOR } from "./notch";

// ─── App settings (useSettingsStore) ──────────────────────────────────────────

export const APP_SETTINGS_DEFAULTS = Object.freeze({
  accent: "Cocoa",
  mode: "light",
  defaultView: "canvas",
  dateFormat: "gregorian",
  lookAwayEnabled: false,
  lookAwayInterval: 20, // minutes between eye-break reminders
  canvasBg: { type: "solid", orbId: "accent", url: null },
  cardStyle: "paper",
  palette: "nord", // the colors of the Solid style, see theme/palettes.js
  widgetDim: false,
  // How widgets settle after a move or resize: 'free' leaves them where dropped,
  // 'compact' keeps them packed together (like window snapping).
  layoutArrange: "free",
  notchEnabled: true,
  notchPosition: "top",
  notchModules: DEFAULT_MODULES,
  notchOptions: {},
  notchBehavior: { ...DEFAULT_BEHAVIOR },
  modePrefs: {
    light: { cardStyle: "paper" },
    dark: { cardStyle: "paper" },
  },
  notificationsEnabled: true,
  quickTourSeenVersion: null,
  whatsNewSeenVersion: null,
  strictBlocking: false,
  // The unread mail count of a profile: 'off' | 'inbox' | 'all'.
  mailUnread: "off",

  // Focus Mode
  clockFormat: "24h",
  /** A date written in the name of something sets it (ui/TitleWithDate.jsx). */
  titleDates: true,
  focusSearchBar: true,
  focusTasks: true,
  focusSearchTopSites: true,
  focusSearchWeb: true,
  // Bookmarks and top sites as tiles under the Focus Mode search bar.
  focusSites: true,
  // Pages from the browser's history in search. Off until the person turns it
  // on, which asks the browser for the optional history permission.
  searchHistory: false,
  // A small heap-memory chip in the Focus Mode top bar (Chrome only).
  focusHeap: false,
  focusBg: { type: "same", url: null }, // follows the widgets, see utilities/wallpaper.js
  focusPanels: {
    pomodoro: true,
    event: true,
    occasion: true,
    stock: true,
    spotify: true,
  },
});

/** A stored value we do not know counts as off. */
export const cleanMailUnread = (value) => (value === "inbox" || value === "all" ? value : "off");

// ─── Widget settings defaults (keyed by widget type) ──────────────────────────

// Frozen (shallow) so callers can't accidentally mutate the shared defaults by
// reference: `useWidgetSettings` returns a copy, and any in-place mutation of
// a default would otherwise corrupt the value for every widget instance.
export const WIDGET_SETTINGS_DEFAULTS = Object.freeze({
  clock: { format: "system", timezones: [] },
  dateToday: { language: "system" },
  calendar: { calendarType: "bs", showHolidays: true, showOtherDate: false },
  progress: { period: "day", calendar: "system" },
  stock: { symbols: ["NEPSE"], holdings: {} },
  notes: { notes: [""], idx: 0, showClock: true, showWeather: true, dateFormat: "system" },
  bookmark: { url: "", name: "", iconMode: "favicon" },
  pomodoro: {
    soundEnabled: true,
    autoBreak: false,
    breakDuration: 5, // minutes
    rainSound: false,
  },
  dailys: { mode: "quote", autoSlide: true },
  rss: {
    activeFeedIds: ["hn", "bbc", "guardian"],
    customFeeds: [], // [{ label, url, active: boolean }]
    sourceMode: "presets", // "all" once a source was changed, "presets" and "custom" are from before
    viewMode: "marquee",
  },
  weather: {
    location: null,
    unit: "metric",
    style: "minimal",
    showAQI: true,
    showSunTimes: true,
  },
  expense: {
    currency: "USD",
    weekStartsOn: "monday",
    timeRange: "week",
    weekBudget: "",
    monthBudget: "",
    yearBudget: "",
  },
  tasks: {
    // Max pending tasks shown on the compact card face.
    widgetItems: 4,
  },
});

// ─── Notification type registry ───────────────────────────────────────────────

// Ids only: names and hints are settings words
// (components/settings/copy/notifications.js), kept out of the service worker.
export const NOTIFICATION_TYPES = [
  { id: "events" },
  { id: "occasion" },
  { id: "countdown" },
  { id: "pomodoro" },
  { id: "lookaway" },
  { id: "watcher" },
  { id: "subscriptions" },
];

export const DEFAULT_NOTIFICATION_TYPES = {
  events: true,
  occasion: true,
  countdown: true,
  pomodoro: true,
  lookaway: true,
  watcher: true,
  subscriptions: true,
};

// ─── Widget constants (defaults) ──────────────────────────────────────────────

/** Default NEPSE watchlist symbol(s). */
export const DEFAULT_SYMBOLS = ["NEPSE"];

/** Default active RSS feeds. */
export const DEFAULT_RSS_ACTIVE_IDS = ["hn", "bbc", "guardian"];

/** Default progress widget period + calendar. */
export const DEFAULT_PROGRESS_PERIOD = "day";
export const DEFAULT_PROGRESS_CALENDAR = "system";

/**
 * Default expense categories: pure identity data (id / label / description).
 * Icons are React components and are attached in `widgets/expense/useExpenses.js`
 * to keep this module importable from the service worker.
 */
export const DEFAULT_CATEGORIES = [
  { id: "bills", label: "Bills & Utilities", description: "Electricity, water, internet, phone, subscriptions" },
  { id: "rent", label: "Rent", description: "Monthly rent, housing loan, property tax" },
  { id: "groceries", label: "Groceries", description: "Supermarket, household supplies, pantry" },
  { id: "health", label: "Health", description: "Doctor, pharmacy, gym, wellness" },
  { id: "food", label: "Food & Drinks", description: "Meals, coffee, snacks, dining out" },
  { id: "shopping", label: "Shopping", description: "Clothes, accessories, retail purchases" },
  { id: "tech", label: "Gadgets", description: "Gadgets, accessories, repairs, software" },
  { id: "gifts", label: "Gifts", description: "Presents, donations, celebrations" },
  { id: "transport", label: "Transport", description: "Bus, train, fuel, parking, rideshare" },
  { id: "travel", label: "Travel", description: "Flights, hotels, tours, holidays" },
  { id: "work", label: "Work/Study", description: "Office supplies, printing, freelancing costs" },
  { id: "insurance", label: "Insurance", description: "Health, car, life, home insurance" },
  { id: "entertainment", label: "Entertainment", description: "Movies, games, concerts, hobbies" },
  { id: "other", label: "Other", description: "Anything else that doesn't fit above" },
];
