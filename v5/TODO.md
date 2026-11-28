# v5.0.0 Execution TODO (Profiles + MCP)

> Goal: ship Profiles (PROF-1..3) and MCP (MCP-1..2) from the v4.5.0 baseline,
> routing each task to **flash** (cheap) or **pro** (deepseek) per
> `.docs/COST-ROUTING.md`. One task at a time per track. After every task:
> `bun run test:unit` + `bun run build` (plus `build:firefox` + `web-ext lint`
> when the manifest or service worker changes).

## Routing

- **flash** = `deepseek/deepseek-flash` — mechanical, fully specified, low blast radius.
- **pro** = `deepseek/deepseek-v4-pro` — architectural, security-sensitive, cross-cutting.
- When unsure, pro. The classifier lives in `.docs/COST-ROUTING.md`.

## Scope decision (owner, m00035)

MCP-1 + Profiles engine (PROF-1) run first, in parallel. Foundations
(LEAN-1, SYNC-2) are pulled in only where a task gates on them.

## Track A — MCP-1 (remote Nepal server + landing)

| Task | Model | Status | Depends on |
|---|---|---|---|
| M1-01 pure AD→BS refactor | flash | ✅ done | — |
| M1-02 tool manifest `mcp/shared/tools.js` | pro | ✅ done | M1-01 |
| M1-03 Worker `mcp/worker` | pro | ✅ done | M1-01, M1-02 |
| M1-04 deploy workflow | flash | ✅ done | M1-03 |
| M1-05 landing `/mcp` | pro | ✅ done | M1-02, M1-03 |
| M1-06 distribution + registry | flash | ✅ done | M1-03, M1-05 |

## Track B — PROF-1 (engine, headless)

| Task | Model | Status | Depends on |
|---|---|---|---|
| P1-01 types / defaults / resolver | pro | ✅ done | — |
| P1-02 store + persistence | pro | ✅ done | P1-01 |
| P1-03 applier | pro | ✅ done | P1-02 |
| P1-04 blocking integration (SW) | pro | ✅ done | P1-01..03 |
| P1-05 widgets + layout overlay | pro | ✅ done | P1-01..03 |
| P1-06 focus / look away / quiet overlay | pro | ✅ done | P1-01 |
| P1-07 sync shard + Settings list | pro | ✅ done | P1-01, S2-02 |

**PROF-1 complete.**

## Track D — PROF-2 (UI in both modes, release 4.10.0)

| Task | Model | Status | Depends on |
|---|---|---|---|
| P2-01 profile chip (Canvas) | pro | ✅ done (bundled with P2-02) | P1-01..03 |
| P2-02 switcher popover | pro | ✅ done | P2-01 |
| P2-03 switch transition + Undo | pro | ✅ done | P2-02 |
| P2-04 arrange per profile | pro | ✅ done | P1-05, P2-01 |
| P2-05 card menu + catalog | pro | ✅ done | P1-05 |
| P2-06 focus mode chip + overline | pro | ✅ done | P1-06 |
| P2-07 blocked page + toolbar popup | pro | ✅ done | P1-04 |
| P2-08 command palette | pro | ✅ done | P2-01 |
| P2-09 empty + edge states | flash | ✅ done | P2-01..08 |

**PROF-2 complete (4.10.0).**

## Track C — Foundations (pulled in only where gating)

| Task | Model | Status | Depends on |
|---|---|---|---|
| S2-02 sharded sync schema v4 | pro | ✅ done | — |

## Blocking prerequisites

- **DESIGN-PROFILES.md** — ✅ derived at `.docs/DESIGN-PROFILES.md`. Required
  before PROF-2 UI. Gaps 1-2 (day picker, schematic preview) flagged for owner
  sign-off (sections 7).
- **§7 gap sign-off (owner, m00602)** — ✅ Gap 1 = chip composition (7
  TintedChip/PillButton day toggles, no new primitive); Gap 2 = simple toggle
  list (no miniature). Both accepted.
- **S2-02** (sync v4 shards) — required before P1-07.

## Owner decisions (locked)

- 6 + 7 accepted: remote `mcp.undistracted.me/mcp`, npm `undistracted-me-mcp`,
  NEPSE tools only after provider terms check.
- 1-4 and 8: adopt PLAN §11 bold defaults as each track is reached.

## Track E — PROF-3 (Studio/schedules/strict, release 4.11.0)

| Task | Model | Status | Depends on |
|---|---|---|---|
| P3-01 Profile Studio | pro | ✅ done (P3-01a shell + P3-01b sections) | P1-01..07, P2-01..09 |
| P3-02a schedule helpers (pure) | pro | ✅ done (96/1939) | P3-01 |
| P3-02b schedule plumbing (store/blocking) | pro | ✅ done (97/1950) | P3-02a |
| P3-02c schedule SW activation (bg.js) | pro | ✅ done (97/1955) | P3-02b |
| P3-02d pause-schedules button | flash | ✅ done (97/1958) | P3-02c |
| P3-03 focus-end prompt (never-automatic revert) | pro | ✅ done (97/1963) | P3-02 |
| P3-04 strict mode | pro | ✅ done (98/1979) | P3-03 |
| P3-05 onboarding (hint pill + tour step) | flash | ✅ done (99/1984) | P3-01..04 |
| P3-06 preset polish + copy | flash | ✅ done (98/1979) | P3-01 |

**PROF-3 complete (4.11.0).**

Note: P3-05's "What's New entry" (changelog) is deferred to REL-5, which also
consolidates the changelog versions (M1-05 prematurely added v4.12.0 `[MCP-1]`).

## Track F — MCP-2 (local bridge + AI connections, release 4.13.0, Beta)

| Task | Model | Status | Depends on |
|---|---|---|---|
| M2-01 bridge package `mcp/bridge` + M2-02 handshake | pro | ✅ done (1994) | M1-02 |
| M2-03 extension side `app/mcp/*` | pro | ✅ done (2025) | M2-01/02 |
| M2-04 local tools (8, tiers + guards) | pro | ✅ done (2041) | M2-03, PROF-1 |
| M2-05 Settings AI tab (Beta) | pro | ✅ done (2048) | M2-04 |
| M2-06 telemetry `mcp_*` | flash | ✅ done (2051) | M2-05 |
| M2-06b SW-side telemetry init | — | ⬜ follow-up | M2-06 |
| M2-07 stores + docs | flash | ✅ done | M2-05 |
| M2-08 tests (unit + integration + Playwright) | pro | ✅ done (2053 + 6 e2e) | M2-04 |

**M2-03 permission note (investigated):** `manifest.json` already has
`host_permissions: ["<all_urls>"]`. MDN says `<all_urls>` covers `ws://`, but
Chrome's match-pattern scheme list omits `ws`/`wss`, and explicit `ws://`/`wss://`
in install-time `host_permissions` can fail Web Store upload. Decision for M2-03:
add `ws://127.0.0.1/*` to `optional_host_permissions` and request it at toggle
time via `chrome.permissions.request` (matches PLAN §5.2 line 409 fallback).

**M2-04 follow-ups (Beta, resolved in R5-01 security pass):**
- `block_site` dual-store divergence: fixed — `app/utilities/siteBlocker.js` gained
  `reconcileFromMirror()` (unions mirror-only domains into `localStorage` on page
  load) + a page-only `chrome.runtime.onMessage` listener for `UM_MCP_BLOCK_SITE`;
  `app/mcp/handlers/blocking.js` now fires that message after mirror+DNR write.
- `allowAiSwitch` was missing from the SW mirror slice; added to
  `_syncProfileSchedules` so `activate_profile` honors `allowAiSwitch:false`.

## Track G — REL-5 (rollup → 5.0.0)

| Task | Model | Status | Notes |
|---|---|---|---|
| R5-00 version bump → 5.0.0 | — | ✅ done | version.js / manifest.json / package.json |
| R5-00 changelog rollup | — | ✅ done | changelog/index.js v5.0.0 + publish/CHANGELOG.md |
| R5-02 regression (full test + build) | — | ✅ done | 2053 unit + build + build:firefox green |
| R5-01 security pass | security-reviewer | ✅ done | FIX-FIRST; all HIGH/MEDIUM/LOW fixed + verified (2054 tests) |
| R5-03 size docs (.docs/BUNDLE.md + FEATURES.md) | — | ✅ done | dist 2.8M unpacked, zip 1,390,662 B |
| R5-04 web-ext lint | — | ✅ done | 0 errors, 9 warnings (see note) |
| R5-05 landing (Profiles card + FAQ + schema + sitemap) | seo-strategist | ✅ done | 24 pages, validators green |
| R5-06 Beta labels | flash | ✅ done | confirmed present (AiConnections "Beta" banner + /mcp bridge Beta) |
| R5-07 launch assets | flash | ⬜ todo | — |
| Release: GitHub + npm + `.mcpb` | owner | ⬜ owner | credential steps |

**R5-04 lint note:** `web-ext lint` = 0 errors, 9 warnings — 8 `UNSAFE_VAR_ASSIGNMENT`
(`no-unsanitized` false-positives on react-grid-layout / Lexical / dynamic patterns)
+ 1 `MISSING_DATA_COLLECTION_PERMISSIONS` (Firefox `data_collection_permissions`
gecko field missing; telemetry is disclosed in pp-and-tos but not declared). The
`data_collection_permissions` field add is deferred (exact AMO enum unverified).

**R5 size:** `dist/` unpacked 2.8 MB; 5.0.0 zip 1,390,662 bytes vs 4.5.0 zip
1,389,950 (+712 B). Top chunks: index 579.91 kB, module (Lexical) 382.31 kB,
LexicalEditor 334.25 kB, Settings 113.85 kB, ProfileSwitcher 102.12 kB, grid 90.09 kB.

**M2-06b follow-up (not blocking):** SW-side telemetry init — `app/bg.js` never
calls `initTelemetry()`, so `mcp_connected/disconnected/call` from bridge.js buffer
in `pendingEvents` and drop when the SW suspends. Page-side events send normally.

