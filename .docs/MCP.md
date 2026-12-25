# MCP Architecture: Undistracted Me

MCP-2 (Beta): remote read-only tools plus an opt-in local bridge for AI apps.

## Overview
The MCP feature has three surfaces that share one tool manifest:
1. **Remote MCP server** (`mcp/worker`): a public Cloudflare Worker at
   `https://mcp.undistracted.me/mcp` with 6 read-only Nepal tools.
2. **Local MCP bridge** (`mcp/bridge`, npm package `undistracted-me-mcp`): a
   Node process the user runs on their own machine. It serves MCP over stdio
   and opens a loopback WebSocket the extension connects to.
3. **Extension side** (`app/mcp/`): a service-worker WebSocket client that
   answers local tool calls and enforces the user's settings.

`mcp/shared/tools.js` is the single source of truth for every tool name,
schema and annotation. The remote worker, the local bridge, the extension
Settings UI and the landing docs all read from it.

## Remote MCP Server (`mcp/worker`)
- **Deploy shape**: Worker `undistracted-me-mcp`, route `mcp.undistracted.me/*`
  (`wrangler.toml`), MCP endpoint `/mcp`, liveness probe `/health`.
- **Transport**: stateless streamable HTTP. `server.js` builds a fresh
  `McpServer` per request through `createHandler`, so no session state is
  shared between requests.
- **Tools** (all `readOnlyHint: true`): `get_nepali_date`, `convert_date`,
  `get_nepali_month_calendar`, `list_nepali_holidays`,
  `search_nepse_companies`, `get_nepse_quote`.
- **NEPSE gating**: the two NEPSE tools are skipped when `NEPSE_ENABLED` is
  the string `"false"` (Worker var or secret) or is not set, so they are off by
  default. They stay off until the provider terms are reviewed (`config.js`,
  `TODO(terms)`).
- **Request pipeline** (`index.js`, in order): CORS preflight, Origin policy,
  `/health`, body size limit (`MAX_BODY_BYTES` = 1 MiB, returns 413),
  per-IP rate limit, then the SDK handler.
- **Rate limit**: `ratelimit.js`, Cloudflare Rate Limiting binding
  `RATE_LIMITER` (no KV writes), key `rl:${ip}`, 120 requests per 60
  seconds per Cloudflare location, returns 429 with `Retry-After`. Falls back
  to a per-instance in-memory window when the binding is missing or errors.
- **Origin policy**: a missing `Origin` is allowed (native MCP clients). A
  present `Origin` must match `undistracted.me`/`app.undistracted.me`,
  `http://localhost:*`, `http://127.0.0.1:*` or the hosted MCP Inspector,
  otherwise 403. CORS headers are emitted only for that allowlist.
- **Upstreams and cache**: NEPSE quote cached 60 s, company list cached 3600 s,
  upstream fetch timeout 10 s.
- **Logging**: tool-call counts only. Tool arguments and results are never
  logged.

## Local MCP Bridge (`mcp/bridge`)
- **Package**: `undistracted-me-mcp`, Node 20+. Bin `src/cli.js`.
- **Two listeners**: an MCP server over **stdio** for the AI client and a
  **WebSocket** server bound to `127.0.0.1` for the extension. Both run in the
  same process, and tool calls are forwarded from stdio to the socket.
- **Ports**: tries `47821` through `47825` (`PORT_RANGE`) and keeps the first
  free port. `UM_MCP_PORT` overrides the scan, and `0` binds an ephemeral port
  for tests.
- **Pairing token**: 256 random bits (32 bytes), hex-encoded, created on first
  run at `~/.undistracted-me/token` with mode `0600`. Pairing state lives in
  `~/.undistracted-me/state.json`.
- **CLI** (`src/cli.js`):
  - `run` (default): start stdio plus the loopback WebSocket.
  - `pair`: print the pairing code and paste instructions.
  - `status`: token presence, paired/connected state and the active port.
  - `reset`: delete the token and pairing state.
  MCP speaks over stdout, so every log line goes to stderr.
### Local tools
All 8 run on the user's device (scope `local`):

| Tool | Tier | Feature group |
|---|---|---|
| `list_blocked_sites` | read | `blocking` |
| `list_pocket_folders` | read | `pocket` |
| `search_pocket` | read | `pocket` |
| `list_upcoming_events` | read | `events` |
| `list_profiles` | read | `profiles` |
| `block_site` | write | `blocking` |
| `save_to_pocket` | write | `pocket` |
| `activate_profile` | write | `profiles` |

### Call flow
MCP client → stdio → `dispatch` → WebSocket `call` → extension handler →
`result` → stdio. A forwarded call times out after 30 s (`CALL_TIMEOUT_MS`).
When no extension is connected the tool returns the `NO_EXTENSION_MESSAGE`
error instead of hanging.

## Extension Side (`app/mcp/`)
All modules here are dependency-free: no MCP SDK, no third-party WebSocket
client, only native browser APIs.

| File | Role |
|---|---|
| `config.js` | Ports, timeouts, limits and the `um_mcp` storage shape (`normalizeMcpConfig`) |
| `hex.js` | Token hex ↔ bytes helpers |
| `guard.js` | Pure pre-call guards: tier, feature group, rate limit, size caps, untrusted-result wrapping |
| `registry.js` | Tool name → handler map, with placeholders replaced by `handlers/` |
| `activityLog.js` | In-memory ring of the last 50 calls, mirrored to `chrome.storage.local` |
| `bridge.js` | Service-worker-only WebSocket client, handshake, dispatch, reconnect |
| `handlers/` | `blocking.js`, `pocket.js`, `events.js`, `profiles.js`, `storage.js`, `index.js` registration |

- **Service-worker only**: `bridge.js` must never be imported by the new-tab
  page bundle. `config.js` is pure constants and is safe to share with the
  Settings UI.
- **Socket**: native `WebSocket`, HMAC computed with WebCrypto
  (`crypto.subtle`), never in a page context.
- **Reconnect**: exponential backoff from 1 s to 30 s after a refused or
  dropped connection. The backoff dies with the sleeping worker, so a once a
  minute alarm retries while AI access is on and a new tab sends `MCP_WAKE`
  (`app/mcp/wake.js`) to connect at once.
- **Guards** (`guard.js`): read tools always run, write tools only when
  `allowWrites` is on, each tool is gated by its feature group, calls are
  limited to 30 per 60 s globally, string args to 1000 characters, array args
  to 100 items and `search_pocket` results to 20.
- **Activity log**: `{ tool, time, ok }` only. Arguments and results are never
  recorded.

## Handshake
1. The extension probes ports `47821`-`47825` and opens `ws://127.0.0.1:<port>`.
2. Bridge → extension: `{ type: 'challenge', nonce }` (16 random bytes, hex).
3. Extension → bridge: `{ type: 'auth', hmac, nonce, takeover }` where
   `hmac = HMAC-SHA256(key = token bytes, message = "extension:<port>:<bridge nonce>")`
   as hex, `nonce` is the extension's own 16 random bytes and `takeover` is true
   only right after the settings changed in that browser.
4. Bridge verifies against the stored token and either closes with **4001**
   (`auth failed`) or marks the connection authenticated and sends
   `{ type: 'ready', proof }` where `proof` is the HMAC of
   `"bridge:<port>:<extension nonce>"`. The extension trusts nothing before it
   has checked it. The port is in both, so a program on another port cannot
   pass the answers along.
5. Bridge sends `{ type: 'ping' }` every 20 s (`PING_INTERVAL_MS`); the
   extension answers `{ type: 'pong' }`. A missed ping closes with **4001**
   (`ping timeout`).
6. Tool calls use `{ id, type: 'call', tool, args }` and
   `{ id, type: 'result', ok, data | error }`.

Close codes: **4001** auth failure, auth timeout (10 s, `AUTH_TIMEOUT_MS`) or
ping timeout, **4002** another browser has the bridge (`in use`) or has just
taken it (`replaced`), **4003** non-loopback Host or disallowed Origin.

The extension closes its connection when AI access is turned off or the pairing
code changes. After a 4002 (or a second `in use`) it leaves the bridge alone for 5 minutes
(`REPLACED_HOLD_MS`), or until the settings change. Only a settings change takes
the bridge from a browser that has it.

The bridge ships its own copy of the tool manifest (`mcp/bridge/src/tools.js`),
because npm packs only that folder. After editing `mcp/shared/tools.js`, run
`node mcp/bridge/scripts/sync-tools.mjs` (a unit test fails until you do).

## Security Model
- **Loopback only**: the bridge binds `127.0.0.1`. It rejects a Host header
  that is not `127.0.0.1` or `localhost` with close code 4003.
- **Origin allowlist**: a present Origin must be
  `chrome-extension://<32 a-p chars>` or a Firefox `moz-extension://<uuid>`.
  A missing Origin is allowed, because the token is the real gate and the
  origin check is defence in depth.
- **Pairing token**: 256 bits, never sent over the socket. Only its HMAC over
  a fresh nonce crosses the wire, so a replayed handshake fails.
- **No separate permission**: the loopback WebSocket is covered by the
  required `<all_urls>` host permission (needed by the site blocker), so
  `ws://127.0.0.1/*` is not declared again as an optional permission. AI
  connections stay off until the user turns them on, and no extra install-time
  prompt is added.
- **Least privilege**: write tools need `allowWrites`, and every tool needs
  its feature group enabled. Calls are rate-limited and size-capped.
- **Data locality**: local tool data never leaves the device. The remote
  server records only tool-call counts.

## Running and Pairing Locally
```sh
npx undistracted-me-mcp run     # default command
npx undistracted-me-mcp pair    # print the pairing code
npx undistracted-me-mcp status  # token, paired/connected state, port
npx undistracted-me-mcp reset   # delete the token and pairing state
```
1. Run the bridge. On first run it creates the token.
2. Run `pair` and copy the printed code.
3. Open a new tab → Settings → AI access (Beta), turn it on and paste the
   code. The extension requests the loopback host permission at this moment,
   then connects and reconnects on its own.
4. Point the AI client at the bridge over stdio, for example:

```json
{
  "mcpServers": {
    "undistracted-me": {
      "command": "npx",
      "args": ["undistracted-me-mcp", "run"]
    }
  }
}
```

## Tool Manifest (`mcp/shared/tools.js`)
- Dependency-free by design: it may not import the MCP SDK, dayjs, the DOM or
  storage, because the Worker, the bridge, the extension and the landing site
  all import it.
- Each tool declares `name`, `scope` (`remote`/`local`), `tier`
  (`read`/`write`), `runsIn` (`worker`/`sw`/`page`), `title`, `description`,
  `inputSchema` (JSON Schema, `additionalProperties: false` rejects unknown
  args) and MCP annotations.
- `toolsByScope()` and `getTool()` are the registration seam. Do not move tool
  definitions out of this file, and do not redeclare metadata in the Worker or
  the bridge.

## Rules
- Never import `@modelcontextprotocol/*` into `app/`. The SDK stays in
  `mcp/worker` and `mcp/bridge`.
- Never import a WebSocket client library into `app/`. The extension uses the
  native `WebSocket` API.
- Both ends of the socket must keep `PORT_RANGE`, `PING_INTERVAL_MS` and
  `CALL_TIMEOUT_MS` in sync (`mcp/bridge/src/config.js` and
  `app/mcp/config.js`).
