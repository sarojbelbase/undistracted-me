# Bundle size (5.0.0)

Measured from the release build (`bun run build` then `bun run build:firefox`).

## Packaged

| Artifact | Size |
|---|---|
| `dist/` unpacked (Chrome) | ~2.8 MB |
| `builds/undistracted_me_focus_new_tab_site_blocker-5.0.0.zip` | 1,390,662 bytes |
| 4.5.0 zip (baseline) | 1,389,950 bytes |
| Delta 4.5.0 → 5.0.0 | +712 bytes |

## Largest chunks (minified, from `bun run build`)

| Chunk | Size | gzip | Why |
|---|---|---|---|
| `index` | 579.91 kB | 163.74 kB | app shell (all routes/state) |
| `module` | 382.31 kB | 131.04 kB | Lexical editor core |
| `LexicalEditor` | 334.25 kB | 109.50 kB | Notes widget editor |
| `Settings` | 113.85 kB | 27.21 kB | settings panels (now incl. Profiles + AI connections) |
| `ProfileSwitcher` | 102.12 kB | 29.13 kB | profile switcher popover |
| `grid` | 90.09 kB | 31.64 kB | react-grid-layout |
| `bg.js` | 41.92 kB | 14.13 kB | service worker |

Two chunks (`index`, `module`) exceed the 500 kB warning threshold. Both are
pre-existing: `module` + `LexicalEditor` are the Lexical dependency (Notes widget),
kept lazy per AGENTS.md ("no `React.lazy` for perf" is a deliberate exception for
the heavy settings/editor panels). `index` is the single new-tab entry (MV3 loads
the whole bundle once, so code-splitting the shell does not help).

## Why the v5 delta is near-zero

Profiles + MCP added ~120 kB of source but the zipped delta is +712 bytes because:

- Profiles engine (`schema/defaults/resolve/schedule/strict/overrides`) is pure,
  dependency-free JS and gzips to ~2-3 kB total.
- MCP extension side (`app/mcp/*`) is SW-only (WebCrypto + WebSocket), no MCP SDK
  in the app bundle (enforced by AGENTS.md).
- The MCP SDK lives only in `mcp/worker` (Cloudflare) and `mcp/bridge` (Node),
  both outside `dist/`.

See `.docs/FEATURES.md` for the feature inventory.
