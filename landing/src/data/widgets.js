// Taken from the app itself by `node scripts/widget-shots.mjs --landing`.
const shots = import.meta.glob("../assets/screenshots/widgets/*.webp", { eager: true, import: "default" });
const shot = (file) => shots[`../assets/screenshots/widgets/${file}.webp`];

/** The widget styles of the app, in the order the dots show them. */
export const STYLES = ["Paper", "Glass", "Retro", "Solid"];
const card = (name) => STYLES.map((style) => shot(`${name}-${style.toLowerCase()}`));

/**
 * The masonry cell catalog.
 *
 * `slot` is the single switch that controls placement:
 *   - "lead"    → the full-width canvas hero at the top.
 *   - "visible" → the 7 widgets shown up top (the "top part").
 *   - "hidden"  → everything else, revealed by the "Also inside" fold.
 *
 * `images` holds one picture per widget style, and the dots move between them.
 * `tooltip` is the widget's name in the app.
 *
 * Top-part order (visible): expenses, calendar, progress, top sites, countdown,
 * events, stocks, weather.
 */
export const widgets = [
  // ── Lead ────────────────────────────────────────────────────────────────
  {
    kind: "lead",
    slot: "lead",
    title: "Every widget, one glance.",
    text: "Clock, notes, events, weather, stocks, news and more. All optional, all rearrangeable and none of them pulling you in.",
    tooltip: "Canvas Mode",
    alt: "The Undistracted Me dashboard canvas: an editable grid of widgets on one calm page.",
    images: [shot("canvas")],
  },

  // ── Top part (visible) ──────────────────────────────────────────────────
  {
    kind: "shot",
    slot: "visible",
    title: "Expenses",
    text: "Track daily expenses against a monthly budget.",
    tooltip: "Expenses",
    alt: "The expenses widget with this month's spending and budget.",
    images: card("expenses"),
  },
  {
    kind: "shot",
    slot: "visible",
    title: "Two calendars, one glance.",
    text: "The Bikram Sambat and Gregorian dates side by side, with Nepal's festivals woven in and a month view that scrolls ahead.",
    tooltip: "Calendar",
    alt: "The calendar widget showing a Bikram Sambat month view.",
    images: card("calendar"),
  },
  {
    kind: "shot",
    slot: "visible",
    title: "Small, glanceable, quiet.",
    text: "Day progress, countdowns, stocks and weather. Each a quick look, never a rabbit hole.",
    tooltip: "Progress",
    alt: "Day progress, a countdown and a stock index card.",
    images: card("progress"),
  },
  {
    kind: "shot",
    slot: "visible",
    title: "Your day's dock.",
    text: "Top sites and bookmarks, one tap from your new tab.",
    tooltip: "Top sites",
    alt: "The top sites widget: your most visited sites in one row.",
    images: card("topsites"),
  },
  {
    kind: "shot",
    slot: "visible",
    title: "Countdown",
    text: "Count down to events or track time since milestones.",
    tooltip: "Countdown",
    alt: "A countdown widget.",
    images: card("countdown"),
  },
  {
    kind: "shot",
    slot: "visible",
    title: "Events",
    text: "Today's events from your calendar, at a glance.",
    tooltip: "Events",
    alt: "The events widget with today's meetings.",
    images: card("events"),
  },
  {
    kind: "shot",
    slot: "visible",
    title: "Stocks",
    text: "A live NEPSE watchlist.",
    tooltip: "Stocks",
    alt: "The NEPSE stock watchlist widget.",
    images: card("stocks"),
  },
  {
    kind: "shot",
    slot: "visible",
    title: "Weather",
    text: "Local weather and forecast in one small card.",
    tooltip: "Weather",
    alt: "The weather widget, compact view.",
    images: card("weather"),
  },

  // ── "Also inside" (hidden) ──────────────────────────────────────────────
  {
    kind: "shot",
    slot: "hidden",
    title: "A thought, captured.",
    text: "A sticky note on your new tab: quick to jot, quick to dismiss.",
    tooltip: "Notes",
    alt: "The notes widget in its compact mode.",
    images: card("notes"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "World clock",
    text: "Up to two extra timezones alongside your local time.",
    tooltip: "Clock",
    alt: "The clock widget showing 24-hour time.",
    images: card("clock"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Date",
    text: "Today in the English or the Nepali calendar.",
    tooltip: "Date",
    alt: "The date widget showing today in Gregorian and Bikram Sambat.",
    images: card("date"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Focus timer",
    text: "A Pomodoro timer with breaks and rain sounds built in.",
    tooltip: "Focus timer",
    alt: "The focus timer widget part way through 25 minutes.",
    images: card("focustimer"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Now playing",
    text: "Spotify and browser media controls.",
    tooltip: "Now playing",
    alt: "The now playing widget with a track and its controls.",
    images: card("nowplaying"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Special days",
    text: "Birthdays, anniversaries and other days to remember.",
    tooltip: "Special days",
    alt: "The special days widget with the next birthdays.",
    images: card("specialdays"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Daily read",
    text: "A daily quote, joke or fact to start your tab.",
    tooltip: "Daily read",
    alt: "The daily read widget with a quote, joke or fact.",
    images: card("dailyread"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "News",
    text: "RSS headlines, local and international.",
    tooltip: "News",
    alt: "The news widget with headlines from a feed.",
    images: card("news"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Tasks",
    text: "A short list for today, with Google Tasks if you connect it.",
    tooltip: "Tasks",
    alt: "The tasks widget with a few things to do.",
    images: card("tasks"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Subscriptions",
    text: "What renews next and what it costs a month.",
    tooltip: "Subscriptions",
    alt: "The subscriptions widget with upcoming renewals.",
    images: card("subscriptions"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Page Watcher",
    text: "Get told when a price or a page changes.",
    tooltip: "Page Watcher",
    alt: "The page watcher widget with watched pages.",
    images: card("watcher"),
  },
  {
    kind: "shot",
    slot: "hidden",
    title: "Pocket",
    text: "Save text and links now, use them later.",
    tooltip: "Pocket",
    alt: "The pocket widget with saved snippets.",
    images: card("pocket"),
  },
];

export const visibleWidgets = widgets.filter((w) => w.slot === "visible");
export const hiddenWidgets = widgets.filter((w) => w.slot === "hidden");
export const leadWidget = widgets.find((w) => w.slot === "lead");
