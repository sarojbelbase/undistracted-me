# PLAN.md: Undistracted Me 5.0.0 (Foundations, Profiles, MCP)

> Written against `main` at v4.5.0. Hand this file plus `DESIGN-PROFILES.md` to the coding agent (DeepSeek V4).
> House rules apply to every line of code, comment and copy: **no em-dashes, no Oxford commas**.
> Companion files: `DESIGN-PROFILES.md` (save as `.docs/DESIGN-PROFILES.md`). The root `DESIGN.md` is the landing page design and must not be overwritten.

---

## 0. How the agent must work (read this first)

1. Read `AGENTS.md` and `.docs/CONTEXT.md` before touching code. They are the source of truth for conventions.
2. **One task at a time.** Each task has an ID (for example `F1-02`), a target version tag, files, steps and acceptance checks. Finish and verify one task before starting the next.
3. After every task run: `bun run test:unit`, `bun run build` and, for UI work, the relevant Playwright specs. For Firefox-affecting work also run `bun run build:firefox` and `npx web-ext lint --source-dir ./dist-firefox`.
4. Do not touch files outside a task's list unless a test forces it. Say what and why in the task notes.
5. **Hard guardrails**
   - No new extension permissions in any 4.x release or 5.0.0.
   - The service worker (`app/bg.js`) stays lean: never import `dayjs`, the BS calendar table, React, the MCP SDK or anything DOM-bound into it.
   - `app/constants/defaults.js` stays pure (no React, icons or DOM).
   - Tokens and PII only in `chrome.storage.local`, never `localStorage`.
   - Use the shared primitives in `app/components/ui/*`. No one-off buttons, no hard-coded colours.
   - No `React.lazy` additions beyond the patterns already used.
   - **Naming trap:** `THEME_PROFILES` (`app/theme/profiles.js`) is the card style system (paper, glass, comic). It is unrelated to the new Profiles feature. New code uses `app/profiles/`, `ProfileDef`, `useProfilesStore`. Never import `THEME_PROFILES` from profile code.
   - Anything you cannot verify from the repo goes in the task notes as a question. Do not guess APIs. Section 12 lists known unknowns.
6. Mark every new module with a JSDoc `@since 4.x.0` tag matching the release train below. Prefix changelog lines with the feature ID (for example `[PROF-2]`).
7. If a design primitive needs an override to work, stop and report a gap. Do not hack around it.

Prompt template for each task:

```
Read AGENTS.md, .docs/CONTEXT.md and PLAN.md section <N>. Implement task <ID> only.
Follow the guardrails in PLAN.md section 0. List the files you will change before editing.
When done, run the checks in the task's Acceptance list and paste the results.
```

---

## 1. Release train and feature ledger

Each feature ships as its own 4.x minor so you can see what each minor means. **5.0.0 is the rollup release**: it adds no large new features. It is stabilisation, store listings, docs and the launch.

| Version | Phase | ID | Feature | Side |
|---|---|---|---|---|
| **4.6.0** | Foundations | `LEAN-1` | AMO warnings 9 to 0, PostHog SDK replaced, `og.png` removed from the package, size budget in CI | app, scripts |
| **4.7.0** | Foundations | `LEAN-2` | Bundle diet round two toward the under 1 MB target | app |
| **4.8.0** | Foundations | `SYNC-2` | Smarter Google Drive sync: sharded files, change detection, auto-merge, dirty-shard push, safety backups | app |
| **4.9.0** | Phase 0 Profiles | `PROF-1` | Profiles engine (headless): data model, store, applier, blocking, widgets, focus overrides, sync shard, migration, basic Settings list | app |
| **4.10.0** | Phase 0 Profiles | `PROF-2` | Profiles UI: chip and switcher in Canvas and Focus, arrange per profile, card menu, blocked page, popup, Command Palette | app |
| **4.11.0** | Phase 0 Profiles | `PROF-3` | Profile Studio, schedules, strict mode, onboarding hint | app |
| **4.12.0** | Phase 1 MCP | `MCP-1` | Remote public MCP server (Nepali date, holidays, NEPSE) plus `/mcp` landing page and registry listing | api, landing |
| **4.13.0** | Phase 1 MCP | `MCP-2` | Local bridge and AI connections (beta), including `list_profiles` and `activate_profile` | app, bridge |
| **5.0.0** | Rollup | `REL-5` | Hardening, security pass, docs, listings, launch, beta labels reviewed | all |

Order is strict: Foundations, then Phase 0, then Phase 1. Reasons: Profiles sync depends on SYNC-2. The size budget must exist before new features add weight. MCP's best tool (`activate_profile`) needs Profiles.

Tracking mechanics (do in `LEAN-1`):
- Create `.docs/FEATURES.md` with the table above plus a `Status` column (planned, in progress, shipped) and the date shipped.
- Add `@since` JSDoc tags and `[ID]` prefixes in `changelog/index.js` (the single source for landing, in-app What's New and GitHub release notes).
- Add `app_version` as a property on every telemetry event so adoption can be sliced per minor.

---

## 2. Ground truth (measured from the repo, not assumed)

### 2.1 Bundle baseline (Chrome `dist/`, unpacked)
| Item | Bytes | Note |
|---|---|---|
| **Total** | **2,629,221** (2.51 MB) | |
| JavaScript | 1,874,309 | 50 files |
| CSS | 169,309 | 7 files |
| PNG | 466,728 | 9 files, of which **`og.png` is 445,406** |
| WebP | 79,162 | default background |
| JSON | 26,178 | `holidays.json` is 23,753 |
| HTML | 12,447 | |

Largest JS chunks:

| Chunk | Bytes | What it is |
|---|---|---|
| `index-*.js` | 577,544 | Main bundle (not yet profiled) |
| `module-*.js` | **385,147** | **posthog-js** (browser-common 0.13.1), including DOMPurify |
| `LexicalEditor-*.js` | 334,252 | Notes editor (Lexical) |
| `grid-*.js` | 100,223 | Preact runtime plus react-grid-layout |
| `sharedBookmarks-*.js` | 85,586 | Shared module chunk |
| `Settings-*.js` | 69,062 and 29,039 | Two Settings chunks |
| `FocusMode-*.js` | 43,636 | |

Largest CSS: `sharedBookmarks-*.css` at **139,542** bytes (not yet explained).

**Firefox build is bigger:** `dist-firefox/bg-ff.js` is **631,573 bytes**. The esbuild IIFE re-bundle in `scripts/patch-manifest-firefox.mjs` inlines the dynamically imported PostHog SDK into the background script. The Chrome background chunk is only 18,753 bytes.

> The target "under 1 MB" is interpreted here as **unpacked `dist/` size**. `LEAN-1` records baselines for both unpacked size and the zipped package (`builds/chrome.zip`) so we can also report the zipped number. If you meant the zipped size, the target is already close and the plan gets easier.

### 2.2 AMO warnings (`web-ext lint` on `dist-firefox`: 0 errors, **9 warnings**)
| # | Code | Where | Cause | Fix |
|---|---|---|---|---|
| 1 | `MISSING_DATA_COLLECTION_PERMISSIONS` | `manifest.json` | Firefox data consent key absent | `F1-03` |
| 2 | `UNSAFE_VAR_ASSIGNMENT` innerHTML | `assets/module-*.js:3` | posthog-js | removed by `F1-02` |
| 3 | `UNSAFE_VAR_ASSIGNMENT` createContextualFragment | `assets/module-*.js:5` | posthog-js (DOMPurify) | removed by `F1-02` |
| 4 | `UNSAFE_VAR_ASSIGNMENT` innerHTML | `assets/module-*.js:5` | posthog-js (DOMPurify) | removed by `F1-02` |
| 5 | `UNSAFE_VAR_ASSIGNMENT` innerHTML | `bg-ff.js:8467` | PostHog inside background bundle | removed by `F1-02` |
| 6 | `UNSAFE_VAR_ASSIGNMENT` createContextualFragment | `bg-ff.js:10306` | PostHog and DOMPurify | removed by `F1-02` |
| 7 | `UNSAFE_VAR_ASSIGNMENT` innerHTML | `bg-ff.js:10309` | PostHog and DOMPurify | removed by `F1-02` |
| 8 | `UNSAFE_VAR_ASSIGNMENT` (no-unsanitized parser error) | `bg-ff.js:10786` | PostHog code the linter cannot parse | removed by `F1-02` |
| 9 | `UNSAFE_VAR_ASSIGNMENT` innerHTML | `assets/grid-*.js:1` | Preact's `dangerouslySetInnerHTML` branch | `F1-04` |

So **7 of 9 disappear when PostHog's SDK goes**, 1 is a manifest key and 1 is Preact.

### 2.3 Sync engine findings (`app/utilities/syncEngine.js`, `syncTransport.js`, `syncMerge.js`)
- One config file `undistracted-me-sync.json` holds everything and is fully read and fully rewritten on each sync.
- `schedulePush` is an empty function. Local changes wait for the next sync window. Auto sync runs once every 24 hours plus a pull on focus, throttled to 5 minutes. A browser profile loss can lose up to a day of changes.
- Auto sync classifies "diverged" and **never auto-resolves**: it shows a conflict dialog even though the element-set merge is convergent.
- Timestamps are wall-clock `Date.now()`. A device with a wrong clock can win every conflict.
- Settings sync field by field for **all** fields, including device-specific ones (`defaultView`, `quickTourSeenVersion`, `whatsNewSeenVersion`, `syncEnabled`).
- Every read or write of the config does a `files.list` first (`findFile`). Two devices syncing for the first time at once can create **two config files**, and `findFile` returns whichever Drive lists first.
- No retry or backoff on 429 or 5xx. No token refresh on 401. `readConfig` collapses every error into `null`.
- No concurrency check before writing (no version comparison).
- Tombstones are never pruned.
- Good parts to keep: the pure element-set merge (`syncMerge.js`), the transport injection seam, the schema version guard that refuses to read newer schemas, the per-note files and the device registry.

### 2.4 Other facts the plan relies on
- `app/bg.js` already imports `siteBlocker`, `pocketStore` and `dataHub`, owns the 1-minute alarm `UM_TICK` and a message handler table. Events are mirrored to `chrome.storage.local` as `widget_events`. Pomodoro state lives in `localStorage` (page only).
- The PostHog provider is isolated behind a four-method facade (`init`, `identify`, `capture`, `isReady`) in `app/utilities/telemetry/posthog.js`. Swapping it needs no call-site changes.
- `public/manifest.json` has `<all_urls>` host permission and a pinned `key` (stable extension ID).
- Focus layout is defined by `ZONES` in `app/components/FocusMode/config.js`. Focus panel toggles already exist as settings (`focusPanels`, `focusSearchBar`, `focusTasks`).
- Canvas top-left is one pill (Focus moon, Notes book). Top-right is one pill (search, arrange, widgets, settings). Existing primitives are in `app/components/ui/`.

---

## 3. Foundations

### 3.1 v4.6.0: `LEAN-1` (AMO clean plus first size wins)
Goal: **0 AMO warnings**, Chrome unpacked about 1.8 MB, Firefox `bg-ff.js` far below 631 KB, a CI budget so size never regresses silently.

**F1-01 Baseline and budget**
- Files: `scripts/check-bundle-size.mjs` (new), `.docs/bundle-budget.json` (new), `.docs/BUNDLE.md` (new), `.github/workflows/*` (add a step), `.docs/FEATURES.md` (new).
- Steps: script walks `dist/` and prints totals by file type and the 15 largest files. Reads `.docs/bundle-budget.json` (`unpackedMaxBytes`, `perFileMaxBytes`, `byType`) and exits non-zero when exceeded. Record today's numbers from section 2.1 in `BUNDLE.md` and also record `builds/chrome.zip` size. Initial budget: current size (so it only ratchets down). Add the CI step after `bun run build`.
- Acceptance: script passes on `main`. Raising a file past the budget fails CI. `.docs/FEATURES.md` exists with the ledger.

**F1-02 Replace posthog-js with a tiny provider** (removes AMO warnings 2 to 8 and about 385 KB)
- Files: `app/utilities/telemetry/posthogLite.js` (new), `app/utilities/telemetry/posthog.js` (keep file, swap internals), `package.json` (remove `posthog-js`), tests in `tests/unit/telemetry/`.
- Steps:
  1. Keep the facade in `telemetry/index.js` unchanged (`init`, `identify`, `capture`, `isReady`).
  2. Implement the provider with `fetch` only: queue events in memory, flush every 5 seconds, when 10 events are queued and on `visibilitychange` to hidden, using `fetch(..., { keepalive: true })` and a body under 64 KB. POST to PostHog's batch capture endpoint with `{ api_key, batch: [{ event, distinct_id, properties, timestamp }] }`. **Verify the endpoint and payload shape against current PostHog capture API docs before coding.**
  3. Properties on every event: `$lib: "undistracted-lite"`, `$geoip_disable: true`, `$process_person_profile: false`, `app_version`, `browser`. No cookies. Only the existing anonymous install id is persisted.
  4. Honour the existing opt-out gate exactly as today.
  5. Drop every PostHog-specific flag in `EXTENSION_SAFE_FLAGS` (they no longer apply).
  6. Confirm nothing else imports `posthog-js` (`grep -rn "posthog-js" app scripts`).
- Acceptance: unit tests for batching, flush triggers, opt-out and no network when opted out. `bun run build` produces no `module-*.js` of about 385 KB. `bun run build:firefox` gives a much smaller `bg-ff.js` (record the new size). `web-ext lint` no longer lists warnings 2 to 8.

**F1-03 Firefox data collection declaration** (AMO warning 1)
- Files: `scripts/patch-manifest-firefox.mjs`, `public/manifest.json` (only if the key is cross-browser safe), `publish/PRIVACY.md`, `publish/LISTING.md`, `app/components/settings/*` (privacy toggle), `app/utilities/telemetry/index.js`.
- Steps: add `browser_specific_settings.gecko.data_collection_permissions` in the Firefox patch script. Recommended shape: `{ "required": ["none"], "optional": ["technicalAndInteraction"] }` because telemetry is anonymous interaction data. On Firefox, gate telemetry on the optional permission (`browser.permissions.contains({ data_collection: ["technicalAndInteraction"] })`) and request it from a Settings toggle on a user click (`permissions.request`). On Chrome keep current behaviour. **Verify exact key names, allowed values and minimum Firefox versions against current MDN and AMO policy docs.** Update the privacy text.
- Acceptance: `web-ext lint` shows 0 warnings for this code. Telemetry sends nothing on Firefox until the user grants the permission. Settings toggle reflects the real permission state.

**F1-04 Preact `dangerouslySetInnerHTML` warning** (AMO warning 9)
- Files: `scripts/vite-neutralize-innerhtml.mjs` (new Vite plugin) or an esbuild step, `vite.config.ts`, `tests/unit/no-dangerous-html.test.js` (new).
- Steps: first `grep -rn "dangerouslySetInnerHTML" app` and confirm there are no uses. If clear, add a build-time transform that removes the `innerHTML` assignment branch from Preact's props diff in the production bundle. Add a unit test that fails the build if `dangerouslySetInnerHTML` ever appears in `app/`. If a use exists, do not patch: replace that use first.
- Fallback if the transform is judged too hacky: leave the warning and document it in `reviewer-notes.txt` as framework code with no user-controlled input. Prefer the transform.
- Acceptance: `web-ext lint` shows **0 errors and 0 warnings**. App still renders in Chrome and Firefox (Playwright smoke).

**F1-05 Remove `og.png` from the package** (about 445 KB)
- Files: `public/og.png` (move), `index.html`, `vite.config.ts`.
- Steps: check whether `app.undistracted.me` (web build) references `og.png` for social previews. If it does, ship it only in the web build (copy conditionally by build mode or move it to the Pages deploy folder). Remove it from the extension build.
- Acceptance: `dist/` has no `og.png`. Web app link previews still work if they did before. Size budget lowered to the new total.

**F1-06 CI lint gate**
- Files: workflow.
- Steps: after `build:firefox`, run `web-ext lint --output json`, fail if `summary.errors` or `summary.warnings` is above 0. Print the table of findings.
- Acceptance: CI fails on a deliberately added `innerHTML` assignment.

Release `4.6.0`: update `package.json`, `public/manifest.json`, `publish/CHANGELOG.md`, `changelog/index.js` (`[LEAN-1]`), `.docs/FEATURES.md`. Submit to both stores.

### 3.2 v4.7.0: `LEAN-2` (toward under 1 MB)
Goal: reach **unpacked under 1.0 MB**. Honest status: after `LEAN-1` we expect about 1.8 MB. The remaining 0.8 MB is split between pieces already identified (Lexical 334 KB) and pieces **not yet profiled** (main chunk 577 KB, CSS 139 KB). This minor starts with measurement and ends with a decision gate. If the target is not reachable without losing features, record the best honest number and why.

**L2-01 Profile the build** (do first, no code changes)
- Run a bundle visualiser (try `rollup-plugin-visualizer` with the Vite 8 setup, or `vite build --sourcemap` plus `source-map-explorer`). Produce a package-level breakdown for `index`, `grid`, `sharedBookmarks` (JS and CSS), both `Settings` chunks and `bg.js`. Write it into `.docs/BUNDLE.md`.
- Acceptance: the doc lists every chunk over 20 KB with its top five contributors.

**L2-02 Tailwind source scanning (likely cheap win, verify first)**
- Hypothesis: the 139 KB CSS is bloated because Tailwind v4 auto-detects sources across the whole repository (including `landing/`, docs and tests). Check the CSS entry for `@import "tailwindcss"` and add `source(none)` plus an explicit `@source "../app"` (adjust path) so only app files are scanned.
- Acceptance: CSS size drops (record before and after). No visual regression in Paper, Glass and Comic, light and dark.

**L2-03 RSS parsing**
- Hypothesis: `rss-parser` is Node-oriented and heavy. Replace with a small `DOMParser`-based RSS and Atom reader (page side only, never in the service worker). Keep behaviour: same feeds, same fields, same error handling.
- Acceptance: RSS widget unit tests pass with fixtures for RSS 2.0 and Atom. Size delta recorded. Skip this task if profiling shows `rss-parser` is not in the bundle.

**L2-04 Load rarely used data on demand**
- `holidays.json` (23.7 KB) and the BS calendar table only when a calendar surface opens. Confirm they are not pulled into the main chunk.
- Acceptance: main chunk shrinks or the task is closed as "already lazy" with evidence.

**L2-05 Notes editor decision (largest single item, 334 KB)**
- First inspect how notes are stored (`app/widgets/notes`, `notesSync.js`). If notes persist **Lexical JSON**, any editor swap needs a one-way converter and a migration, and synced notes on other devices must keep working.
- Option A: keep Lexical, load it only when a note is opened, and exclude it from the "initial load" budget while still counting it in the unpacked total. Reports an honest number.
- Option B: replace with a lightweight editor (plain `contenteditable` or textarea with a small markdown layer, target under 30 KB). Requires a converter and a sync-compatible storage format.
- Owner decision required before coding (see section 11). Default recommendation: **Option B only if the profile in L2-01 shows we cannot reach the target without it**, and ship the converter with tests first.
- Acceptance: either Option A documented with numbers or Option B with migration tests, round-trip tests and a rollback path.

**L2-06 Main chunk reduction**
- Based on `L2-01`: split heavy but rarely used code (Settings sub-panels, WidgetCatalog internals, QuickTour, ReviewPrompt) out of the main chunk using the repo's existing lazy patterns. Check that `react-bootstrap-icons` imports are named and tree-shaken.
- Acceptance: the main chunk and total fall. Cold new-tab render time is not worse (record with Playwright trace or `performance.measure`).

**L2-07 Ratchet the budget** to the new totals and record the final number. Release `4.7.0` with `[LEAN-2]`.

Decision gate at the end of 4.7.0: if unpacked is under 1.0 MB, continue. If not, write the shortfall and the reasons in `.docs/BUNDLE.md`, set the budget to the achieved size minus 5 percent, and carry on. Profiles and MCP must each stay within their own budget (section 8.3).

### 3.3 v4.8.0: `SYNC-2` (smarter Google Drive sync)
Goal: changes reach other devices in minutes not a day, conflicts resolve themselves without a dialog, no duplicate files, no data loss on first connect, and pushes only upload what changed.

Design summary:
- **Sharded files**: replace the single config file with a small manifest plus shard files, so only changed shards upload and different shards never conflict.
- **Change detection**: use the Drive changes feed (or a cheap metadata check) so a pull is one tiny request when nothing changed.
- **Convergent auto-merge**: keep the pure LWW element-set merge, add clock-skew protection and device-local settings, and stop showing the conflict dialog for convergent keys.
- **Dirty-shard push**: debounce after local changes.
- **Safety net**: local pre-merge backups with one-click restore.

**S2-00 Spike (half a day, no merge to main)**
- Confirm with the `drive.appdata` scope only: `changes.getStartPageToken` and `changes.list` with `spaces=appDataFolder` behave as `.docs/google-drive-sync.md` assumes; `files.get?fields=version,modifiedTime,md5Checksum,size` works for the config files; Chrome and Firefox share one `appDataFolder` (OAuth client identity). Write findings at the top of `.docs/sync-architecture.md`.
- Acceptance: written answers with example responses. If the changes feed is not usable, fall back to polling `files.list?fields=files(id,name,version,modifiedTime)` and say so.

**S2-01 Transport hardening** (`app/utilities/syncTransport.js`)
- Cache file ids per name in `localStorage` (`sync_file_ids`) and validate on 404. Add `fields=` to every request.
- Wrap `fetch` in a helper with: retry on 429 and 5xx with exponential backoff and jitter (max 4 tries), one forced token refresh and retry on 401, typed errors (`offline`, `auth`, `quota`, `server`, `corrupt`) instead of collapsing to `null`.
- Duplicate protection: when listing finds more than one file with the same name, order by `createdTime`, keep the oldest, merge the others' content into it, then delete the extras.
- Optimistic concurrency: before an update, read the file's `version`. If it differs from the version seen at read time, re-pull, re-merge and retry (max 3). Drive has no true compare-and-swap, so correctness must come from merge convergence, not from this check.
- Acceptance: unit tests with mocked `fetch` for 429, 5xx, 401, duplicate files and version races.

**S2-02 Sharded schema v4** (`syncEngine.js`, `syncTransport.js`)
- Files in `appDataFolder`: `undistracted-me-sync-v4-manifest.json` (shard names, per-shard `rev` and `hash`, device registry, schema version) plus one file per shard: `settings`, `layout` (widget instances), `data` (events, bookmarks, countdowns), `focus`, `pocket`, `profiles`. Note content stays in per-note files as today.
- `SYNC_SCHEMA_VERSION` becomes 4. Migration: read the old `undistracted-me-sync.json`, split into shards, write them, keep the old file renamed `.v3.bak` for 30 days. Then **overwrite the old filename with a stub** `{ "v": 4, "upgradeRequired": true }` so any device still on 4.7 hits the existing "written by a newer version" guard instead of clobbering.
- Shards are self-describing (`rev`, `hash`, `updatedAt`, `deviceId`). The manifest is advisory: if it disagrees with a shard, the shard wins.
- Acceptance: migration test from a real v3 fixture. Old client against the stub shows the upgrade message. Round-trip of every shard.

**S2-03 Merge improvements** (`syncMerge.js`, `syncEngine.js`)
- **Clock-skew safety:** `nextTs()` returns `max(Date.now(), lastSeenTs + 1)` and persists `lastSeenTs`. On merge, set `lastSeenTs = max(lastSeenTs, max remote t)`. Treat any remote `t` more than 24 hours in the future as suspect and clamp it for comparison.
- **Device-local settings:** add `DEVICE_LOCAL_SETTINGS` and exclude them from sync (initial list for owner confirmation: `defaultView`, `quickTourSeenVersion`, `whatsNewSeenVersion`, `syncEnabled`, `notificationsEnabled`). Existing synced values for these fields are ignored on pull.
- **No dialog for convergent keys:** `runAutoSync` merges diverged state automatically. The conflict dialog remains only for (a) first connect when both sides hold data, (b) corrupt shard, (c) schema mismatch. Replace the "diverged" branch accordingly.
- **Tombstone garbage collection:** drop tombstones older than 60 days when every device in the registry has synced since the tombstone date, and in any case after 120 days. Remove registry devices unseen for 180 days.
- Acceptance: property-style unit tests (randomised loop, no new dependency needed) proving merge is **commutative, associative and idempotent** for element sets. Tests for skewed clocks, tombstone GC and device-local fields.

**S2-04 Dirty-shard push and pull scheduling** (`syncEngine.js`, `syncRefresh.js`, `bg.js` only if needed)
- Replace the empty `schedulePush`. Track a hash per shard. When a shard's local hash differs from its last synced hash, debounce 15 seconds then push only that shard. Minimum 60 seconds between pushes of the same shard. One manifest write per push batch.
- Also push on `visibilitychange` to hidden and `pagehide` using a `keepalive` request (shards must stay under 64 KB for this path; larger shards fall back to a normal push on next visibility).
- Pull: on focus and every 15 minutes while a page is open, first check the changes feed or file `version`. Only download shards that changed.
- Keep **Sync now** and the daily safety sync.
- Acceptance: integration test with two simulated devices (in-memory transport) converging after interleaved edits, deletes and offline periods. Manual test: change a bookmark on one device, see it on the other within about 20 seconds of focusing it.

**S2-05 Safety backups and sync health UI**
- Before applying a pull that changes more than 20 items or deletes more than 5, store a pre-merge snapshot in `chrome.storage.local` (keep the last 3). Settings, Data gets **Restore previous state** with the snapshot time and a confirm hold.
- Settings, Data gets a **Sync details** section: last pull, last push, shard table (name, size, last change), pending changes count, last error code in plain words.
- Telemetry: `sync_push`, `sync_pull`, `sync_auto_merged`, `sync_error` (code only, no content).
- Acceptance: Playwright test for the details panel. Restore returns the exact prior state in a unit test.

**S2-06 Docs and release**
- Update `.docs/sync-architecture.md` and `.docs/google-drive-sync.md` (status, schema v4, shard table, migration notes). Release `4.8.0` with `[SYNC-2]`.

---

## 4. Phase 0: Profiles (4.9.0 to 4.11.0)

Design source of truth: **`.docs/DESIGN-PROFILES.md`**. Build exactly what it specifies, using the primitives it lists. Gaps 1 and 2 in that file need owner sign-off before building their components.

Core architecture rule: **overlay, do not mutate**. The active profile is layered over the user's base settings by a pure resolver. Switching profiles never rewrites base settings.

Profile data model (see appendix A for the full shape): `id`, `name`, `color`, `icon`, `order`, `isDefault`, `blocking`, `widgets`, `focus`, `lookAway`, `quiet`, `schedule`, `strict`, `allowAiSwitch`, `updatedAt`.

Where state lives:
- Profile **definitions** sync in the `profiles` shard (SYNC-2).
- The **active profile id** is device-local, stored in `chrome.storage.local` as `um_profile_active` (readable by the service worker and by pages through `chrome.storage.onChanged`). It does **not** sync.
- Schedules sync with the definitions. Each device applies them locally.

### 4.1 v4.9.0: `PROF-1` (engine, headless)
**P1-01 Types, defaults, resolver**
- Files: `app/profiles/schema.js`, `app/profiles/defaults.js` (pure), `app/profiles/resolve.js` (pure), `tests/unit/profiles/resolve.test.js`.
- Steps: define `ProfileDef` and presets (Work, Study, Personal, Research, Quiet) as in the design doc. `resolveEffective(baseSettings, profile)` returns the settings the app should behave with: focus panels, search bar, tasks, zones, look away and quiet flags. Pure, no DOM, no storage.
- Acceptance: unit tests for each preset and for `inherit` semantics. Resolver never mutates its inputs.

**P1-02 Store and persistence**
- Files: `app/profiles/useProfilesStore.js`, `app/profiles/activeProfile.js`, `app/profiles/migrate.js`, `app/constants/storageKeys.js`.
- Steps: Zustand store persisted like the other stores. On first run after update create `Default` equal to today's setup (all widgets visible, current focus settings). Active id read and written through `chrome.storage.local` (`um_profile_active`) with a fallback to `localStorage` in the web build. Export `useActiveProfile()` and `getActiveProfileSync()`.
- Acceptance: migration test (existing user gets exactly one Default and no behavioural change). Active id survives reload.

**P1-03 Applier**
- Files: `app/profiles/applier.js`, `app/profiles/events.js`.
- Steps: `applyProfile(id, { source })` with sources `manual`, `schedule`, `mcp`, `restore`. Idempotent and revertible. Order: set active id, notify service worker (blocking), publish change event for UI stores, record telemetry. Keep the previous id for Undo. Never throws into the UI; returns a result object and reports errors for the Snackbar.
- Acceptance: unit tests for idempotence, undo and error paths with mocked collaborators.

**P1-04 Blocking integration** (service worker side, keep it lean)
- Files: `app/profiles/blocking.js` (SW-safe, no DOM), small hook in `app/bg.js` message table (`PROFILE_ACTIVATED`), `app/utilities/siteBlocker.js` (extend, do not rewrite).
- Steps: profile rules and the user's manual timed blocks must not clobber each other. Record rule ownership in storage (`um_profile_rules`: `{ ruleId: profileId }`), since DNR rules carry no custom metadata. On activation, diff and apply only profile-owned rules. Provide a way for the blocked page to ask "who blocked this and until when".
- Acceptance: tests for switching A to B (A rules removed, B added, manual blocks untouched), for crash recovery (stale ownership map reconciled at start-up) and for the rule id range not colliding with manual rules.

**P1-05 Widgets and layout overlay**
- Files: `app/widgets/WidgetGrid.jsx` (consume the overlay), `app/store/useWidgetInstancesStore.js` (read only, no schema break), `app/profiles/layoutOverlay.js`.
- Steps: **first read how layouts are stored today** and write what you found at the top of the task notes. Model: instances stay shared and their content is never duplicated. A profile stores `visible` (instance ids or `"all"`) and `layouts` (per instance geometry, per breakpoint if the grid uses breakpoints). WidgetGrid filters by `visible` and applies the profile's geometry. A widget added while a profile is active is added to that profile only unless the user chooses All profiles.
- Acceptance: switching hides and shows the right widgets. Positions return when switching back. Sync keeps instances intact.

**P1-06 Focus, look away and quiet overlay**
- Files: `app/components/FocusMode/*` (read through `resolveEffective`), `app/components/LookAway/hooks.js`, `app/hooks/useFocusMode.js`, `app/constants/notifications.js` (SW safe).
- Steps: Focus zones, panels, search bar, tasks, greeting, world clocks and top info items come from the resolver. Look away uses profile mode (inherit, on, off) and interval. Quiet suppresses notifications and look away.
- Acceptance: component tests for each preset. Base settings unchanged after a round trip.

**P1-07 Sync shard and basic Settings list**
- Files: `app/utilities/syncEngine.js` (register `profiles` shard using the same element-set merge by profile id), `app/components/settings/Profiles.jsx` (basic list with rename, delete, create from preset), Settings tab registration.
- Acceptance: profile created on device A appears on device B, active id stays per device. Deleting the active profile falls back to Default.

Release `4.9.0` with `[PROF-1]`. The user sees almost nothing except a Profiles list in Settings (feature is complete underneath). Ship behind a `profilesEnabled` flag defaulting **on**, so it can be disabled remotely only by shipping an update (no remote config).

### 4.2 v4.10.0: `PROF-2` (UI in both modes)
Follow `.docs/DESIGN-PROFILES.md` sections 4 to 8 and 12 to 16.

**P2-01 Profile chip (Canvas)**: `app/components/ui/ProfileChip.jsx` composed from `PillButton` plus a dot, placed next to the Focus and Notes pill in `App.jsx`. Hidden until two or more profiles exist. Collapses by width.
**P2-02 Switcher popover**: `app/components/ProfileSwitcher/*` using `Popup`. Radio rows, number keys, Pause schedules for today (inert until `PROF-3`), New profile, Manage profiles.
**P2-03 Switch transitions and Undo Snackbar**: card fade and scale (max 8 staggered), reduced motion path, Snackbar copy from the design doc, Undo restores previous id.
**P2-04 Arrange per profile**: banner "Arranging Work. Changes apply to this profile only.", Apply to all profiles action with confirm.
**P2-05 Card menu and catalog**: "Show in profiles" checklist in `ActionMenu`, "This profile or All profiles" segmented choice in `WidgetCatalog`.
**P2-06 Focus mode chip and overline**: chip right of the Canvas pill using `FM_*` tokens, overline above the clock, panels fade only, clock and search bar never move, background crossfade when a profile has its own.
**P2-07 Blocked page and toolbar popup**: profile name and end time on `app/blocked`, hold 3 seconds to switch to a profile with fewer blocks. Popup shows the active profile with a compact switcher.
**P2-08 Command Palette**: Profile commands with colour dots.
**P2-09 Empty and edge states**: zero visible widgets, deleted active profile, sync-arrived profile.
- Acceptance for all P2 tasks: the **Design QA checklist** in `.docs/DESIGN-PROFILES.md` section 16, Playwright specs for switch, undo, arrange banner and blocked page, accessibility checks (names, roles, keyboard path).
- Size: the whole of `PROF-1` plus `PROF-2` must add no more than **25 KB** gzip-free unpacked JS and CSS combined. Report the delta in the PR.

Release `4.10.0` with `[PROF-2]`.

### 4.3 v4.11.0: `PROF-3` (Studio, schedules, strict, onboarding)
**P3-01 Profile Studio**: `app/components/ProfileStudio/*` in a `Modal`, sections Identity, Blocking, Widgets, Focus, Schedule, More. Draft with Save and Cancel. Editing the active profile previews live. Gap 2 (schematic preview) built only after sign-off; until then ship a simple toggle list without the miniature.
**P3-02 Schedules**: service worker evaluates schedules on the existing `UM_TICK` alarm. Rules: list order is priority, manual hold until the next boundary, Pause today until midnight, defer while a Pomodoro runs, defer while Arrange is open. Studio warns on overlaps and names the winner.
**P3-03 Focus end prompt**: "Work ended. Switch to Personal?" with Switch and Stay, never automatic.
**P3-04 Strict mode**: lock glyph, read-only switcher, blocked page hides Switch, AI cannot switch away, no Pause today. Escape hatch in Settings with a 60 second hold plus typed confirmation word.
**P3-05 Onboarding**: one-time hint pill ("New: Profiles. Quiet rooms for work and study."), a Quick Tour step, What's New entry.
**P3-06 Preset polish and copy pass**: copy deck from the design doc.
- Acceptance: Design QA checklist again, schedule tests with a fake clock covering day boundaries, overlaps, holds and strict.
- Release `4.11.0` with `[PROF-3]`.

---

## 5. Phase 1: MCP (4.12.0 to 4.13.0)

Spec baseline: MCP **2026-07-28** (stateless: no `initialize` handshake and no session id; each request carries its own protocol version and client info). Pin exact SDK versions at implementation time and run the official conformance tests in CI.

Shape of the work:

| # | Deliverable | Side | Version |
|---|---|---|---|
| A | Remote public MCP server (read-only Nepal tools) | `mcp/worker` | 4.12.0 |
| B | `/mcp` docs page, SEO, registry and directory listings | `landing/` | 4.12.0 |
| C | Local bridge so the user's AI app can drive the extension | `mcp/bridge` plus `app/mcp` | 4.13.0 |

Why a bridge exists: AI apps start local servers over stdio and cannot reach inside a browser extension. A small local process speaks MCP on one side and a loopback WebSocket on the other. The **extension dials out** to the bridge, so there is no listener in the extension, no native messaging and no new permission.

Not in scope: the extension acting as an MCP **client** (no LLM inside, and a bring-your-own-key flow contradicts "No account"), remote MCP that reads personal data, any web-app bridge, tools that remove the user's own blocks.

### 5.1 v4.12.0: `MCP-1` remote server and landing

**M1-01 Prerequisite: pure AD to BS**
- Move the AD to BS converter out of `app/utilities/index.js` (next to `dayjs` side effects) into the pure `app/utilities/nepaliDate.js` (which already holds `bsToAd`). Re-export from `index.js`. Add round-trip tests at the BS table boundaries.
- Acceptance: both directions pure and tested. App behaviour unchanged.

**M1-02 Tool manifest (single source of truth)**
- `mcp/shared/tools.js`: each tool has `name`, `scope` (`remote` or `local`), `tier` (`read` or `write`), `runsIn` (`worker`, `sw` or `page`), `title`, `description`, JSON Schema `inputSchema`, `annotations`. Consumed by the Worker, the bridge, the extension Settings UI and the landing docs. A test asserts every tool has a handler and every handler has a tool.

**M1-03 Worker** (`mcp/worker`)
- Own folder and `wrangler.toml`, hostname `mcp.undistracted.me/mcp` (fallback: a Pages Function at `api.undistracted.me/mcp`). Do not add it under `api/`: `assertStrictOrigin` is for browser calls and would reject MCP clients.
- Use Cloudflare's stateless MCP handler with the official TypeScript SDK. **Create a fresh server instance per request**, never share one across requests. Keep the SDK's compatibility path for clients still on the previous revision.
- Tools (all read-only, annotate `readOnlyHint: true` and `idempotentHint: true`; return `structuredContent` plus a short text fallback):
  - `get_nepali_date` (timezone default Asia/Kathmandu)
  - `convert_date` (`from`: bs or ad, year, month, day)
  - `get_nepali_month_calendar` (bsYear, bsMonth)
  - `list_nepali_holidays` (BS year or month, or an AD range). Data from the generated holidays dataset copied at build time. No scraping at runtime.
  - `search_nepse_companies` (query)
  - `get_nepse_quote` (symbol). Same upstream logic as `api/stocks/*`. **Check the provider's terms first.** 60 second edge cache, attribution (`source`, `asOf`), "delayed, not financial advice" line. If terms are unclear, launch without the two NEPSE tools.
- Edge policy: allow requests with no `Origin`; if `Origin` is present allow only your own origins and `http://localhost:*` (inspector), else 403. CORS only for that list. Rate limit with the `api/_ratelimit.js` approach on the `TRIES` KV (start at 120 per minute per IP). Body, response and upstream timeout limits. Do not log tool arguments; count calls per tool only. `/health` route.
- Tool descriptions are the product: "what it does, when to use it, what it will not do".
- Acceptance: unit tests per tool, contract tests with the SDK client against the new and older protocol lanes, conformance suite green, 403 on bad Origin, 429 after the limit, 413 on large bodies.

**M1-04 Deploy**: `.github/workflows/deploy-mcp.yml` with path filters (`mcp/worker/**`, `mcp/shared/**`, `app/utilities/nepaliDate.js`), tests then `wrangler deploy`. Same Cloudflare secrets as `deploy-api.yml`.

**M1-05 Landing**
- New: `landing/src/pages/mcp.astro`, `landing/src/pages/mcp.md.ts` (markdown alternate like the existing ones), `landing/src/data/mcp.js` (imports `mcp/shared/tools.js` so the tool table is generated).
- Edit: `landing/src/data/llms.js` (add `/mcp/`), `landing/src/data/faq.js` (3 to 4 questions: what it is, is my data sent anywhere, which apps work, cost), `landing/src/data/schema.js` (featureList and a WebAPI or SoftwareApplication node), Header, Footer and Features components, sitemap check, `changelog/index.js` (`[MCP-1]`), `landing/public/pp-and-tos.*` (remote server logging statement).
- SEO: title about 62 characters, for example `Undistracted Me MCP: Nepali Calendar, NEPSE and Focus Tools for AI`. Description 70 to 210 characters, for example `Connect Claude, Cursor and other AI apps to Undistracted Me. A free MCP server for Bikram Sambat dates, Nepali holidays and NEPSE prices, plus an opt-in local bridge for focus tools.` One `h1`, FAQPage schema, internal links to install and changelog. Search the MCP registry and directories first for existing Nepali calendar or NEPSE servers and position honestly.
- Prompt recipes section: "Block YouTube and Reddit for 90 minutes", "Save this summary to my Research folder in Pocket", "Which Nepali holidays fall next month and what weekday is each?".
- Acceptance: Astro SEO validators pass, page present in `llms.txt` and the sitemap, tool table matches the manifest.

**M1-06 Distribution**: publish `server.json` to the official MCP Registry (`mcp-publisher`, GitHub login gives an `io.github.<user>/...` name; a custom namespace needs DNS proof) from CI. Submit `https://mcp.undistracted.me/mcp` to the Claude connectors directory after one stable week (remote servers are the recommended path there). Then MCP directories and awesome lists. Use the existing IndexNow wiring for recrawl.

Release `4.12.0`: app version bump only. Entry `[MCP-1]`.

### 5.2 v4.13.0: `MCP-2` local bridge and AI connections (beta)

**M2-01 Bridge package** (`mcp/bridge`, npm `undistracted-me-mcp`, check name availability; Node 20 or newer)
- Official MCP SDK over stdio. `ws` server bound to `127.0.0.1` only on the first free port from `47821` to `47825`.
- Commands: default (run), `pair`, `status`, `reset`. Token is 256 random bits in `~/.undistracted-me/token` with owner-only permissions.
- Registers `scope: local` tools and forwards each call to the connected extension. If none is connected, return a clear tool error: "Open a new tab in your browser and turn on AI connections."
- Also publish an `.mcpb` bundle for one-click install in Claude Desktop (built with the MCPB tooling, attached to each GitHub release). Other clients use the `npx` config snippet.
- Acceptance: integration test with a fake extension socket and the SDK client over stdio.

**M2-02 Pairing and handshake**
- Bridge sends `{ "type": "challenge", "nonce": "<random>" }`. Extension replies `{ "type": "auth", "hmac": HMAC_SHA256(token, nonce), "browser": "chrome|firefox", "extVersion": "4.13.0", "tools": [...] }` using WebCrypto. Bridge verifies in constant time then sends `{ "type": "ready" }`. Anything else closes the socket.
- Bridge also checks `Host` is a loopback name and, if `Origin` is present, that it equals `chrome-extension://<pinned id>`. Firefox's origin is a random per-install UUID, so the token is the real gate there.
- After `ready`: `{ id, type: "call", tool, args }` answered by `{ id, type: "result", ok, data|error }`. `ping` every 20 seconds.
- Extension stores `um_mcp` (`enabled`, `token`, `allowWrites`, `groups`) in `chrome.storage.local`.

**M2-03 Extension side** (`app/mcp/*`)
- `bridge.js` (service worker only: connect, backoff, handshake, ping, dispatch), `registry.js`, `handlers/` (`blocking.js`, `pocket.js`, `events.js`, `profiles.js`), `guard.js` (tier checks, 30 calls per minute cap, size caps, untrusted wrapping), `activityLog.js` (last 50 calls: tool, time, ok; never arguments or results), `config.js`.
- Connect on enable, on `runtime.onStartup` and on the existing `UM_TICK` alarm when disconnected. Treat the background as ephemeral on both browsers; tool errors are clear when offline.
- **No connection attempts to localhost until the user enables AI connections.** No port scanning by default.
- Verify `<all_urls>` is enough for `ws://127.0.0.1` from the worker. If it is not, request `ws://127.0.0.1/*` as an **optional** host permission at toggle time (still no change to install-time permissions).

**M2-04 Local tools**
| Tool | Tier | Backed by | Notes |
|---|---|---|---|
| `list_blocked_sites` | read | `getBlockedSites()` | includes minutes remaining and owner (profile or manual) |
| `list_pocket_folders` | read | `pocketStore` | names and counts only |
| `search_pocket` | read | `pocketStore` | flagged `untrusted: true`, truncated, capped count |
| `list_upcoming_events` | read | `widget_events` mirror | read only |
| `list_profiles` | read | profiles store | names, colours, schedules, strict flag |
| `block_site` | write | `blockSite(site, minutes)` | default 30 minutes, validate with `canBlock` |
| `save_to_pocket` | write | `saveText` | same dedupe as the context menu |
| `activate_profile` | write | profile applier (`source: "mcp"`) | refused if the active profile is strict or the target has `allowAiSwitch: false`. Shows the Undo Snackbar "Your AI app switched to Work" and is logged |
Stretch (page-bound, can slip to 5.1): `start_focus_session`, `add_event`, `add_countdown` through a `UM_CMD` bus to an open page.
**Excluded on purpose:** `unblock_site`, `clear_blocked_sites`, any delete, reading Notes.

**M2-05 Settings UI**: an **AI** tab (label Beta). Toggle AI connections (default off), pairing field and status badge, Allow changes toggle, per-group toggles, Recent activity, Reset pairing with `ConfirmButton`, link to `/mcp`. Primitives only.

**M2-06 Telemetry**: `mcp_enabled`, `mcp_paired`, `mcp_tool_called` (name and ok only), `mcp_disabled`.

**M2-07 Stores and docs**: no new permissions. Update `publish/PRIVACY.md`, `publish/LISTING.md`, `reviewer-notes.txt` (how a reviewer sees the toggle and that it is off by default), `landing/public/pp-and-tos.*`, `.docs/MCP.md` (architecture, protocol, tiers, how to add a tool), `.docs/CONTEXT.md`, `AGENTS.md` (add: "never import the MCP SDK into `app/`" and "tool definitions live only in `mcp/shared/tools.js`").

**M2-08 Tests**: handler unit tests, guard tiers, untrusted wrapping, HMAC and constant-time compare, bridge integration, Playwright for the Settings tab (toggle persists in `chrome.storage.local`, pairing errors, reset), manual Chrome and Firefox including worker suspension then reconnect on the next alarm tick.

Release `4.13.0` with `[MCP-2]`. Label the feature **Beta**.

---

## 6. 5.0.0: `REL-5` (rollup)
No large new features. Tasks:
- **R5-01** Security pass with the `extension-security-reviewer` subagent over `app/mcp`, `app/profiles`, sync and the bridge. Confirm: loopback only, token checks, no argument logging, untrusted wrapping, no unblock tools, strict mode cannot be bypassed by MCP.
- **R5-02** Full regression: Chrome and Firefox, all three card styles, light and dark, Focus, Notes and Canvas, sync between two real profiles, schedule across midnight.
- **R5-03** Size: record final unpacked and zipped size in `.docs/BUNDLE.md` and `.docs/FEATURES.md`. Budget must be below the numbers at 4.6.0.
- **R5-04** AMO and Chrome listings: `publish/LISTING.md`, privacy text, screenshots of Profiles in Canvas and Focus. `web-ext lint` shows 0 warnings.
- **R5-05** Landing: Profiles feature card and FAQ entries, `/mcp` already live, changelog `5.0.0` rolls up `[LEAN-1]`, `[LEAN-2]`, `[SYNC-2]`, `[PROF-1..3]`, `[MCP-1..2]`, `llms.txt`, schema `featureList`, sitemap.
- **R5-06** Review Beta labels. Keep MCP bridge as Beta unless the criteria in section 9 are met.
- **R5-07** Launch assets: a Profiles story for general users, a separate MCP post for developer communities, registry and directory updates.
- Release `5.0.0`: `package.json`, `manifest.json`, `publish/CHANGELOG.md`, `changelog/index.js`, GitHub release with notes, npm package and `.mcpb` attached.

---

## 7. Cross-cutting rules

### 7.1 Testing matrix
| Layer | Tools |
|---|---|
| Pure logic (resolver, merge, schedules, HMAC, tool handlers) | Vitest, `bun run test:unit` |
| Component behaviour | Testing Library |
| Flows (switch, undo, arrange, blocked page, Settings tabs) | Playwright |
| Sync | Two simulated devices with an in-memory transport, plus mocked Drive fetch |
| Remote MCP | SDK client contract tests and the official conformance suite |
| Firefox | `web-ext lint`, manual run with `web-ext` |

### 7.2 Telemetry additions (anonymous, same opt-out, version tagged)
`profile_switched` (source only), `profile_created` (preset only), `profile_schedule_fired`, `profile_strict_enabled`, `sync_*` events from S2-05, `mcp_*` events from M2-06. Never send names, domains, note text or tool arguments.

### 7.3 Size budgets per release
Budget file lives in `.docs/bundle-budget.json` and ratchets down: after 4.6.0 about 1.8 MB, after 4.7.0 target under 1.0 MB, 4.8.0 to 4.13.0 each may add at most 30 KB over the previous release except `PROF-1` plus `PROF-2` (25 KB combined as stated above) and the MCP extension side (15 KB). The MCP SDK and `ws` never enter `dist/`.

### 7.4 Documentation to maintain
`.docs/FEATURES.md` (ledger), `.docs/BUNDLE.md`, `.docs/sync-architecture.md`, `.docs/google-drive-sync.md`, `.docs/DESIGN-PROFILES.md`, `.docs/MCP.md`, `.docs/CONTEXT.md`, `AGENTS.md`, `README.md`.

---

## 8. Risks and mitigations
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Bundle target under 1 MB not reachable without cutting features | Medium | Medium | Measure first (L2-01), decision gate at the end of 4.7.0, honest reporting |
| Notes editor swap breaks stored or synced notes | Medium | High | Converter and round-trip tests first, rollback path, owner decision before coding |
| Sync v4 migration clobbers data | Low | High | Keep `.v3.bak`, write upgrade stub, pre-merge backups, two-device integration tests |
| Smarter auto-merge surprises users | Medium | Medium | Safety snapshots and Restore, sync details panel, convergence property tests |
| Profiles complexity leaks into every widget | Medium | Medium | Overlay resolver is the only read path, base settings never mutated |
| Users switch profile to escape blocks | High | Medium | Hold to switch on the blocked page, strict mode, no AI unblock |
| Service worker or event page suspended, bridge flaky | High | Medium | Reconnect on alarm, clear offline errors, native messaging kept as a later option |
| Store reviewer questions the localhost socket | Low to medium | High | Off by default, no scanning, no new permissions, reviewer notes, clear listing text |
| PostHog replacement drops events | Medium | Low | Unit tests, compare daily event counts for a week after 4.6.0 |
| NEPSE provider objects to public traffic | Medium | Medium | Check terms, cache, attribute, be ready to drop the tools |
| MCP adoption stays niche | Medium | Low | Remote server is cheap marketing, decision gate after 30 days |
| Solo maintainer overload | Medium | Medium | Small surfaces, single tool manifest, generated docs, strict one-task-at-a-time flow |

---

## 9. Success criteria and gates
- **4.6.0:** `web-ext lint` 0 warnings, unpacked about 1.8 MB or less, Firefox `bg-ff.js` under 150 KB (verify).
- **4.7.0:** unpacked under 1.0 MB or a documented shortfall.
- **4.8.0:** two devices converge within about 20 seconds of focus, zero conflict dialogs for convergent keys, no duplicate config files in a first-connect race test.
- **4.9.0 to 4.11.0:** Design QA checklist passes. Existing users see no change until they create a second profile.
- **4.12.0:** remote server listed in the MCP Registry, conformance green, `/mcp` page live.
- **4.13.0 and 5.0.0:** keep MCP bridge labelled Beta. Remove the label only if, 30 days after release, bridge setup completes without support for most reporters and connected users retain at least as well as the rest (PostHog `mcp_enabled` cohort versus others). If fewer than a handful of users enable it, freeze the bridge at maintenance and keep the remote server.

---

## 10. Dependencies between tasks (for scheduling)
`F1-02` before `F1-03` (telemetry gate) and before `L2-01` (clean numbers). `S2-02` before `P1-07`. `P1-01` to `P1-03` before everything else in Profiles. `P1-04` needs `F1-*` merged so the Firefox bundle is clean. `PROF-2` before `PROF-3`. `M1-01` before `M1-03`. `PROF-1` before `M2-04` (`list_profiles`, `activate_profile`). `M1-05` and `M1-06` can run any time after `M1-03`.

---

## 11. Decisions needed from the owner (recommended default in bold)
1. Bundle target meaning: **unpacked `dist/` under 1 MB**, or zipped package size under 1 MB.
2. Notes editor: **keep Lexical, lazy only (Option A) unless L2-01 proves the target needs a swap (Option B)**.
3. Device-local settings list (S2-03): **`defaultView`, `quickTourSeenVersion`, `whatsNewSeenVersion`, `syncEnabled`, `notificationsEnabled`**. Should theme (`mode`, `accent`) and clock format sync? **Yes, sync them.**
4. Profiles: chip hidden until a second profile exists? **Yes.** Colour tints canvas? **Off by default.** Studio as Modal? **Yes.** Strict mode in 4.11.0? **Yes.**
5. Gaps in `DESIGN-PROFILES.md` section 3: approve Gap 1 (day picker, try `TintedChip` composition first) and Gap 2 (schematic preview).
6. Hostname for the remote server: **`mcp.undistracted.me`**. npm name: **`undistracted-me-mcp`**.
7. Ship NEPSE tools at launch? **Only after the provider terms check.**
8. Page-bound MCP tools in 5.0.0 or 5.1? **5.1.**

---

## 12. Known unknowns (verify, do not assume)
- Exact PostHog batch capture endpoint, payload fields and limits (F1-02).
- Firefox `data_collection_permissions` key names, allowed values, minimum versions and the `permissions.request` call (F1-03).
- Whether the Preact `innerHTML` neutralisation is safe with the pinned Preact version and its compat layer (F1-04).
- Whether the 139 KB CSS comes from Tailwind scanning the whole repo (L2-02) and whether `rss-parser` is in the bundle (L2-03). Both are hypotheses.
- How widget layouts are persisted and whether the grid stores per-breakpoint geometry (P1-05).
- How notes are stored (Lexical JSON or markdown) (L2-05).
- With only the `drive.appdata` scope: behaviour of the changes feed and `files.get` metadata fields, and that Chrome and Firefox share one `appDataFolder` (S2-00).
- Whether `<all_urls>` covers `ws://127.0.0.1` for the service worker, and how long Firefox keeps the background alive with a socket open (M2-03).
- Exact package names and stable versions of the MCP TypeScript SDK server package and the Cloudflare MCP handler when work starts.
- NEPSE provider terms. MCP Registry `server.json` schema. npm name availability.
- The profiling attempt I made with source maps failed in my sandbox, so the main chunk's contents are unknown. `L2-01` replaces that guess with data.

---

## Appendix A: data shapes

Profile (`app/profiles/schema.js`):

```js
{
  id: 'prof_ab12cd',
  name: 'Work',
  color: 'Cocoa',               // name from ACCENT_COLORS
  icon: 'briefcase',            // small fixed set
  order: 0,                     // also schedule priority
  isDefault: false,
  tintCanvas: false,
  blocking: { sites: ['youtube.com', 'reddit.com'], mode: 'while-active' }, // or 'until-schedule-ends'
  widgets: { visible: ['clock_1', 'events_2'], layouts: { clock_1: { x: 0, y: 0, w: 3, h: 2 } } }, // visible may be 'all'
  focus: {
    panels: { pomodoro: true, event: true, occasion: false, stock: false, spotify: false },
    searchBar: true, tasks: true, greeting: false, worldClocks: false,
    top: { weatherIcon: true, weatherTemp: true, date: true, year: false, screenTime: true },
    bg: { inherit: true }
  },
  lookAway: { mode: 'inherit', interval: 20 },   // inherit | on | off
  quiet: false,
  schedule: { enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00' },
  strict: { enabled: false },
  allowAiSwitch: true,
  updatedAt: 1764000000000
}
```

Device-local storage (`chrome.storage.local`): `um_profile_active` (id), `um_profile_rules` (`{ ruleId: profileId }`), `um_profile_hold` (`{ untilTs }`), `um_mcp` (see M2-02).

Sync v4 manifest (sketch):

```json
{
  "v": 4,
  "updatedAt": 1764000000000,
  "devices": { "dev_x1": { "name": "Linux Chrome", "lastSeenAt": 1764000000000 } },
  "shards": {
    "settings": { "file": "undistracted-me-sync-v4-settings.json", "rev": 12, "hash": "ab12cd34" },
    "profiles": { "file": "undistracted-me-sync-v4-profiles.json", "rev": 3, "hash": "99ff00aa" }
  }
}
```

Tool manifest entry (sketch, from M1-02):

```js
{
  name: 'activate_profile',
  scope: 'local', tier: 'write', runsIn: 'sw',
  title: 'Switch profile',
  description: 'Switch the active Undistracted Me profile. Refused when the current profile is strict. Cannot unblock sites outside the target profile rules.',
  inputSchema: {
    type: 'object',
    properties: { profile: { type: 'string', description: 'Profile name or id' } },
    required: ['profile'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
}
```

Client config snippets for the docs:

```json
{ "mcpServers": { "undistracted-me": { "command": "npx", "args": ["-y", "undistracted-me-mcp"] } } }
```

```json
{ "mcpServers": { "undistracted-me-nepal": { "command": "npx", "args": ["-y", "mcp-remote", "https://mcp.undistracted.me/mcp"] } } }
```