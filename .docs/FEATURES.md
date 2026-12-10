# Feature inventory (5.0.0)

What 5.0.0 adds over 4.5.0. Grouped by the changelog highlight groups.

## Profiles

- **Profile engine** (`app/profiles/`): pure `schema.js` (normalize/validate),
  `defaults.js` (5 presets + default), `resolve.js` (effective-settings overlay),
  `schedule.js` (time-window evaluation, DST-safe), `strict.js`, `overrides.js`
  (override detection), `layoutOverlay.js` (per-profile widget layout), `applier.js`
  (idempotent apply + undo), `events.js` (pub/sub).
- **5 presets**: Work (Cocoa), Study (Blueberry), Personal (Rose), Research
  (Emerald), Quiet (Indigo). Each overrides blocking / focus panels / look-away /
  quiet. Default profile = no overrides.
- **Per-profile settings**: blocking (sites + mode), widget visibility + layout,
  focus panels / search / tasks / greeting / world clocks / top strip, look-away,
  quiet, schedule (weekly time windows), strict mode, allow-AI-switch.
- **Profile switcher**: Canvas chip + popover (keyboard nav, Undo snackbar),
  Focus Mode chip + overline, toolbar popup section, command-palette commands.
- **Profile Studio**: full editor (Identity / Blocking / Widgets / Focus /
  Look Away / Schedule / More) with draft + Save/Cancel.
- **Blocked page**: profile-blocked pages show a hold-to-switch escape hatch.
- **Schedules**: weekly windows auto-switch profiles in the service worker; hold
  (pause-until-midnight); focus-end prompt (never an automatic silent revert).

## MCP

- **Remote server** (`mcp.undistracted.me/mcp`): 6 read-only Nepal tools —
  `get_nepali_date`, `convert_date`, `get_nepali_month_calendar`,
  `list_nepali_holidays`, `search_nepse_companies`, `get_nepse_quote` (NEPSE
  gated behind `NEPSE_ENABLED` pending provider terms).
- **Local bridge** (Beta): 8 write-capable tools over a loopback WebSocket —
  `list_blocked_sites`, `block_site`, `list_pocket_folders`, `search_pocket`,
  `save_to_pocket`, `list_upcoming_events`, `list_profiles`, `activate_profile`.
- **Pairing**: HMAC-SHA256 challenge handshake, 256-bit token on disk (0o600),
  loopback-only, tiered tool guard (read vs write), per-group toggles,
  allow-writes gate, activity log ring.
- **AI connections settings tab**: enable, pairing token, allow-writes, 4 group
  toggles, activity list.
- **Registry** (`mcp/server.json` + `/mcp` landing + distribution runbook).

## Sync

- **Sharded schema v4**: config split into 6 shards (settings / layout / data /
  focus / pocket / profiles) + manifest, with a v3 → v4 migration. Profiles sync
  as a dedicated shard (element-set merge by id, `activeId` never on the wire).

## Under the hood

- **Lean service worker**: `app/bg.js` stays free of dayjs / BS calendar table /
  React / MCP SDK (Profiles + MCP logic lives in pure `app/profiles/*` and
  `app/mcp/*` modules imported by the worker).
- **No new permissions**: the MCP bridge uses the required `<all_urls>` host
  permission for its loopback WebSocket. The feature stays off until enabled.
- **Shared UI primitives**: every new control (HoldButton, ArrangeProfileBanner,
  ProfileHintPill, ProfileChip, ProfileSwitcher, AiConnections) builds on
  `app/components/ui/*`; no hand-rolled buttons/dialogs/empty-states.
