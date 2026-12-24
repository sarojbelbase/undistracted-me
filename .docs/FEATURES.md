# Feature inventory (5.0.0)

What 5.0.0 adds over 4.5.0. Grouped by the changelog highlight groups.

## Profiles

Replaced since: a profile is now one Google account with its own whole setup. See
`DESIGN-PROFILES.md`.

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
- **AI access settings tab**: enable, pairing token, allow-writes, 4 group
  toggles, activity list.
- **Registry** (`mcp/server.json` + `/mcp` landing + distribution runbook).

## Sync

Replaced since: see `sync-architecture.md`.

## Under the hood

- **Lean service worker**: `app/bg.js` stays free of dayjs / BS calendar table /
  React / MCP SDK (Profiles + MCP logic lives in pure `app/profiles/*` and
  `app/mcp/*` modules imported by the worker).
- **No new permissions**: the MCP bridge uses the required `<all_urls>` host
  permission for its loopback WebSocket. The feature stays off until enabled.
- **Shared UI primitives**: every new control (ProfileSwitcher,
  AiConnections) builds on
  `app/components/ui/*`; no hand-rolled buttons/dialogs/empty-states.
