# undistracted-me-mcp

Local MCP bridge for [Undistracted Me](https://undistracted.me). It exposes your
focus tools (profiles, blocked sites, Pocket and calendar) to MCP clients such
as Claude Desktop and Cursor.

The bridge runs two things at once:

1. An MCP server over **stdio**, so an MCP client can talk to it directly.
2. A **WebSocket** server bound to `127.0.0.1` only, which the browser
   extension connects to and pairs with.

Tool calls made by the MCP client are forwarded to the connected extension and
the result is relayed back.

## Requirements

- Node.js 20 or newer.

## Install and run

```sh
npx undistracted-me-mcp run
```

`run` is the default command, so this also works:

```sh
npx undistracted-me-mcp
```

On first run the bridge creates a random 256-bit pairing token at
`~/.undistracted-me/token` (owner-only permissions, `0o600`).

## Pairing the extension

```sh
npx undistracted-me-mcp pair
```

This prints the pairing code and where to paste it. Open Undistracted Me, go to
Settings, open the AI tab and paste the code. The extension stores the token
and reconnects automatically after that.

## Other commands

```sh
npx undistracted-me-mcp status   # token, paired/connected state, active port
npx undistracted-me-mcp reset    # delete the token and pairing state
```

## Configuring a client

The bridge speaks MCP over stdio. Add it to your client's MCP server config with
the stdio command `npx undistracted-me-mcp run`.

Claude Desktop example (`claude_desktop_config.json`):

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

Undistracted Me also ships a one-click `.mcpb` bundle for Claude Desktop that
wraps the same command. It registers a server named `undistracted-me` with the
stdio command `npx undistracted-me-mcp run` and, on first launch, walks the
user through pasting the pairing code into the extension.

## Security

- The WebSocket binds to `127.0.0.1` only and picks the first free port in
  `47821` through `47825`.
- The token is 256 random bits (32 bytes), hex-encoded, stored with owner-only
  permissions.
- Both ends prove they have the token. Each sends a random 16-byte nonce and
  the other replies with an HMAC-SHA256, keyed by the token, over that nonce and
  the port. The bridge verifies in constant time (`crypto.timingSafeEqual`) and
  closes the socket on a mismatch. The extension accepts no call from a program
  that cannot answer.
- The `Host` header must be a loopback name (`127.0.0.1` or `localhost`). If an
  `Origin` header is present it must be a `chrome-extension://<id>` or
  `moz-extension://<uuid>` origin. The token is the real gate; the origin check
  is defence in depth.

## Environment variables

- `UM_MCP_DIR`: override the config directory (default `~/.undistracted-me`).
- `UM_MCP_PORT`: override the WebSocket port. `0` binds an ephemeral port.

These are intended for tests and unusual setups, not normal use.
