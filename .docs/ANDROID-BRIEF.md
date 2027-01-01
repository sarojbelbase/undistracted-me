# Android app: handoff brief

Written on 2027-01-01. Nothing is built and no approach is chosen.

## The product

Undistracted Me: a Manifest V3 extension that replaces the new tab page with a
Nepali date dashboard. It also runs as a website (`app.undistracted.me`) and in
phone browsers. Preact, Vite, Tailwind v4, Zustand, Bun. Backend: Cloudflare
Pages Functions in `api/`. Start with `AGENTS.md` and `.docs/CONTEXT.md`.

Goal: an Android app of the same product.

## What a phone already gets

The table in `app/constants/env.js` is the source of truth. In short:

- Works: date, clock, Nepali calendar, most widgets, Focus Mode, Note Mode,
  Look Away and photo backgrounds.
- Works until the tab closes: Google and Spotify sign-in, unread mail count.
- Needs the extension: sync, Notch, notifications, blocked sites, Flows, AI
  access, profiles, top sites, Page Watcher, saving to Pocket from any page,
  media in other tabs and routines while the page is closed.

`getPlatform()` already returns `phone` on Android. A widget says what is left
of it with `outside` in its `config.js` (`app/widgets/runsHere.js`).

## Touch rules

- Same widget styles as desktop. Add touch support without changing what
  desktop users know.
- A hold opens a widget's options. No always visible options button.
- Text is unselectable, except fields, the editor and things meant to be copied.
- Details: `.docs/WIDGETS.md`, "Touch".

## Gaps today

- The website has no web app manifest and no service worker, so it cannot be
  installed or started offline. `public/manifest.json` is the extension's.
- Sign-in on the website lasts until the tab closes. An app needs to keep it.
- Data lives on the device. Sync is extension only, so an app starts empty.
- Phone layouts were checked in desktop Chromium emulation, not on a real
  Android phone.

## Ways to build it

| Way | Good | Bad |
|---|---|---|
| Trusted Web Activity (installable website in Play) | Smallest. One codebase. Runs in Chrome | Needs the manifest, service worker and a site link file first. No native widgets or app blocking |
| Capacitor (web app inside a native shell) | One UI. Native notifications and storage | Google blocks sign-in inside web views, so it needs a native sign-in. Native features are plugins |
| Native (Kotlin) | Best widgets, blocking and background work | A second app to build and keep in step |

Suggested start, to be agreed: Trusted Web Activity if the goal is the same
dashboard in the Play Store. Capacitor if notifications matter in version one.
Check current Play and Google sign-in rules before choosing.

## Decide first

1. What is the app for: the dashboard, blocking distracting apps or home screen
   widgets? The last two need native code.
2. Must it work offline?
3. Must data sync with the extension? Through Google Drive as today
   (`.docs/sync-architecture.md`) or not at all?
4. Play Store only or also a plain APK?
5. Phones only or tablets too?
