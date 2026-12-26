# Changelog

Release history for the store listings. Keep the latest at the top.

---

## 5.3.0: 2026-12-26

Everything new since 4.5.0.

- **New: Profiles.** One for each Google account, with its own widgets, notes,
  tasks and settings. Each syncs by itself. An unread mail count is optional.
- **New: the Notch.** A small bar on web pages with your timer, next event and
  quick save. It is on after the update. Turn it off in Settings.
- **New widgets:** Tasks, Page Watcher and Subscriptions. All widgets resize.
- **New looks:** Solid color themes, Retro in place of Comic and a hand drawn
  Paper style.
- **New:** Routines and Flows for repeat work, daily limits for blocked sites
  and AI access (Beta).
- **Improved:** Look Away breaks cover any website. Weather, events, news,
  stocks, notes and Settings are reworked.
- **Faster** new tab with less memory use, and fixes for sync, backup, import,
  notes and privacy.

## 4.5.0: 2026-11-21

- **New**: Pocket widget saves links, text and code snippets into colour-coded
  folders, with quick actions and a full expanded view.
- **New**: Note Mode, a full-screen notepad with an ambient clock, weather and a
  running focus-timer chip.
- **New**: site blocker (block distracting sites from the new tab) and a web
  clipper that saves pages to Pocket.
- **New**: five new accents and a reworked Appearance panel with canvas
  backgrounds, depth-lit toggles and unified segmented controls.
- Pin any event or custom countdown to a countdown face.
- Anonymous, provider-agnostic usage analytics (disclosed in the privacy
  policy); third-party calls now route through api.undistracted.me.
- Faster rendering and a lighter build, plus an accessibility pass (focus
  traps, keyboard navigation and labelled controls).

## 4.0.2: 2026-11-15

- **New**: international stock support: search and track stocks on global
  exchanges (via Yahoo Finance) alongside NEPSE. Add international tickers from
  the Stock widget's new "International" tab.
- The extension new-tab page title now reads "New Tab" (matching the browser's
  native new-tab page) instead of "Undistracted Me".

## 4.0.1: 2026-11-14

- **Chrome**: corrected the manifest `key` so the built package derives the same
  extension ID as the live item (`dfgbijakkhepoonhaelocdmcleeehmef`). Previous
  key produced a mismatched ID, which blocked the store upload with
  "key field value in the manifest doesn't match the current item."
- **Firefox**: submitted v4.0.1 to AMO (listed): v4.0.0 was already present on
  AMO, so a version bump was required for re-submission.
- No user-facing feature changes (version bump + packaging fix only).

## 4.0.0: 2026-11-14

- feat(calendar): add skeleton loading state for Google Calendar events
  (commit `14540c4`).
- Tagged `v4.0.0`; first packaged store release at this version.

---

## Tag history (for reference)

`v4.0.0`, `v.2.3.3`, `v2.3.2`, `v2.3.1`, `v2.2.0`, `v2.1.2`, `v2.1.0`,
`2.0.0`, `v1.0.3`, `v1.0.2`, `v1.0.0.2`, `v1.0.0`

> Full commit history lives in git (`git log`). This file records only
> store-facing release notes.
