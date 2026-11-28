# Changelog

Release history for the store listings. Keep the latest at the top.

---

## 5.0.0: 2026-11-28

- **New: Profiles.** Turn the new tab into focused workspaces. Five presets
  (Work, Study, Personal, Research, Quiet) and a Studio editor let you set the
  name, colour, icon, blocked sites, widgets, focus panels, look-away, schedule
  and strict mode. Switch with one tap, undo a switch, or let a schedule switch
  profiles on chosen days and times. Strict mode locks a profile until you type
  the disable word.
- **New: MCP.** A remote, read-only MCP server serves Nepali dates, conversion,
  a monthly calendar, holidays and NEPSE quotes to AI apps. An opt-in local
  bridge (Beta) pairs AI assistants such as Claude and Cursor to your device so
  they can read your blocklist, Pocket and events, block a site, save a clip and
  switch profiles, all on-device.
- **Improved: cross-device sync** now shards settings, widgets, focus mode,
  pocket and profiles into separate files, with a one-time automatic migration.
- The service worker stays lean: the MCP SDK never enters the extension bundle,
  and profile tokens and MCP pairing stay in chrome.storage.local.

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
