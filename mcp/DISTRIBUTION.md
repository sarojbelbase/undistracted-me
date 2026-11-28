# MCP distribution checklist (M1-06)

Owner-facing runbook for listing the remote MCP server. Nothing in this repo
publishes, submits or pushes on its own: every step below is a command you run
or a form you submit. Work top to bottom and do not skip the pre-flight gate.

Assets in this change:

- `mcp/server.json`: official MCP Registry manifest for
  `https://mcp.undistracted.me/mcp`.
- `landing/src/pages/mcp.astro`: the `/mcp/` page, also the docs URL used in
  every listing.
- IndexNow needs no code change: the landing build already submits `/mcp/`
  automatically (see [IndexNow](#indexnow)).

The tool inventory in `mcp/server.json` is generated from
`mcp/shared/tools.js` and stored under
`_meta["io.modelcontextprotocol.registry/publisher-provided"]`, because the
registry schema has no top-level `tools` field. If you change a tool title or
description, update that block in the same commit.

## 0. Pre-flight gate (run before any submission)

Every command must pass. If one fails, stop: directories reject or delist
servers whose endpoint is not publicly reachable, and Claude review tests every
tool before approving.

```sh
# Docs page must be live.
curl -sS -o /dev/null -w '%{http_code}\n' https://undistracted.me/mcp/   # expect 200

# MCP endpoint must answer initialize over Streamable HTTP.
curl -sS -o /dev/null -w '%{http_code}\n' https://mcp.undistracted.me/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"0"}}}'   # expect 200

# Liveness (also checks that the NEPSE flag did not take the whole server down).
curl -sS https://mcp.undistracted.me/health | jq
```

Then connect to the same URL in MCP Inspector
(https://inspector.modelcontextprotocol.io) and confirm the tool list: 6 tools
with NEPSE on (the default), 4 with `NEPSE_ENABLED=false`. Only the exact string
`false` turns them off in `mcp/worker/config.js`; unset or any other value keeps
them on. You need this Inspector run for the Claude submission anyway.

Also confirm, in the browser, that the landing page links to this repo, the
privacy policy and a support contact. Every directory below checks at least one
of them.

## 1. Decide the registry namespace, then fix the name

`mcp/server.json` ships with the placeholder `io.github.OWNER/undistracted-me`.
JSON supports no comments, so this is the TODO: the manifest is kept valid JSON
so `mcp-publisher` and the schema can read it.

| Option | Registry name | Auth | Setup |
| --- | --- | --- | --- |
| GitHub account | `io.github.<user>/undistracted-me` | GitHub OAuth or OIDC | none |
| GitHub org | `io.github.<org>/undistracted-me` | OIDC or PAT with `read:org` | none |
| Custom domain | `me.undistracted/undistracted-me` | DNS TXT or HTTP proof | one DNS record |

Replace the placeholder with your choice (the GitHub form is the low-friction
default):

```sh
cd mcp
# macOS
sed -i '' 's|io.github.OWNER/undistracted-me|io.github.<your-github-user>/undistracted-me|' server.json
# Linux
sed -i 's|io.github.OWNER/undistracted-me|io.github.<your-github-user>/undistracted-me|' server.json
```

A custom namespace is not `undistracted-me`: the registry requires reverse-DNS
of a domain you control, so it is `me.undistracted/...`. To prove the domain,
publish a TXT record at the apex of `undistracted.me` (not at a `_mcp-*`
subdomain) with this value:

```text
v=MCPv1; k=ed25519; p=<base64 public key>
```

Generate the key pair with OpenSSL 3 (macOS ships LibreSSL, so install OpenSSL 3
first) and log in:

```sh
brew install openssl@3
OPSL=/opt/homebrew/opt/openssl@3/bin/openssl
$OPSL genpkey -algorithm Ed25519 -out key.pem
$OPSL pkey -in key.pem -pubout -outform DER | tail -c 32 | base64   # p= value
MCP_PRIVATE_KEY="$($OPSL pkey -in key.pem -noout -text \
  | sed -n '/priv:/,/pub:/p' | sed '1d;$d' | tr -d ' :\n')" \
  mcp-publisher login dns --domain undistracted.me
```

Keep `key.pem` out of the repo and back it up: losing it means re-publishing
under a new proof. The HTTP alternative (a
`https://undistracted.me/.well-known/mcp-registry-auth` file) would need a new
Pages route and is not wired today, so prefer DNS.

Version rule: `version` in `mcp/server.json` and `SERVER_VERSION` in
`mcp/worker/config.js` must match (both `1.0.0` today). Bump both in the same
commit. The registry rejects a second publish of an existing version, and
directories keep showing the old metadata until you publish a new one.

## 2. Publish to the official MCP Registry

Registry: https://registry.modelcontextprotocol.io
Docs: https://github.com/modelcontextprotocol/registry

Install the CLI, then validate and publish once by hand. `login github` opens
the device flow at https://github.com/login/device.

```sh
brew install mcp-publisher
# or, without Homebrew, download it into mcp/ and call it as ./mcp-publisher:
# curl -fsSL "https://github.com/modelcontextprotocol/registry/releases/latest/download/mcp-publisher_$(uname -s | tr '[:upper:]' '[:lower:]')_$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/').tar.gz" | tar xz mcp-publisher

cd mcp
mcp-publisher validate
mcp-publisher login github
mcp-publisher publish
```

Verify the listing (substitute your name):

```sh
curl -sS "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.<your-github-user>/undistracted-me" | jq
```

Namespace rules:

- The GitHub login must own the namespace. `io.github.<user>/...` works with the
  interactive login; `io.github.<org>/...` does not, because the GitHub App
  token cannot read org membership. Use the OIDC workflow below or
  `mcp-publisher login github --token <PAT with read:org>`.
- "You do not have permission to publish this server" in the CLI means the auth
  method and the name disagree. Re-run `login` with the matching method.

### Optional: publish from GitHub Actions (inert until you add it)

Add this as a new workflow only after the manual publish works. Keep it separate
from `.github/workflows/deploy-mcp.yml`, which deploys the Worker and must not
gain a publishing step. This one runs only on `mcp-v*` tags, so normal app
releases are unaffected. Create a protected environment named `mcp-registry`
(Settings → Environments) and require a reviewer, so a tag push cannot publish
without approval.

```yaml
name: Publish MCP server
on:
  push:
    tags: ["mcp-v*"]
permissions:
  contents: read
  id-token: write
jobs:
  publish:
    runs-on: ubuntu-latest
    environment: mcp-registry
    env:
      MCP_PUBLISHER_VERSION: v1.8.17
    defaults:
      run:
        working-directory: mcp
    steps:
      - uses: actions/checkout@v4
      - name: Install mcp-publisher
        run: |
          curl -fsSL "https://github.com/modelcontextprotocol/registry/releases/download/${MCP_PUBLISHER_VERSION}/mcp-publisher_linux_amd64.tar.gz" \
            | tar xz mcp-publisher
      - name: Publish
        run: |
          ./mcp-publisher login github-oidc
          ./mcp-publisher publish
```

The upstream guide also recommends `cosign verify-blob` on that archive; follow
https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/github-actions.mdx
if you want the hardened version. Never trigger publishing from
`pull_request_target`.

## 3. Claude connectors directory

Do this after the server has run one stable week in production (plan guidance).
Watch the Worker for 5xx and rate-limit spikes during that week; a listing sends
real traffic.

Submit at https://claude.ai/directory/manage ("Submit new" → "MCP connector").
You need a paid Claude plan to submit. The form syncs the live server, so the
tool titles and annotations in `mcp/shared/tools.js` are what reviewers see:
every tool already has a `title` plus `readOnlyHint` and `destructiveHint`, which
is required.

Have these ready:

- Remote URL: `https://mcp.undistracted.me/mcp` (HTTPS only, no auth needed)
- Docs: `https://undistracted.me/mcp/`
- Privacy policy: `https://undistracted.me/pp-and-tos`
- Support: `hello@undistracted.me`
- Icon and company details
- A test run of every tool in MCP Inspector
  (https://inspector.modelcontextprotocol.io) or as a custom connector. The
  review form asks you to confirm this.

Suggested listing copy (limits: name 100, one-liner 200, description 2000
characters):

- Name: `Undistracted Me`
- One-liner: `Nepali dates, holidays and NEPSE quotes inside Claude`
- Description: `Undistracted Me adds Nepal-specific tools to Claude. Look up
  today's Bikram Sambat date and weekday, convert a single date between Bikram
  Sambat and Gregorian, get a full Nepali month calendar and list Nepali public
  holidays by year, month or date range. Search NEPSE-listed companies by name
  or symbol and fetch the latest available quote. Read-only, no account and no
  API key.`
- Categories: pick up to five from the form; Productivity is the safe core. Add
  Finance only if `NEPSE_ENABLED` is on when you submit.
- Slug: `undistracted-me` (permanent, cannot be changed later).

If NEPSE is disabled at deploy time, remove the two NEPSE tools from the
description and from `mcp/server.json` before submitting, so the listing does
not promise tools the server does not serve. Review questions and escalation:
mcp-review@anthropic.com. Criteria:
https://claude.com/docs/connectors/building/review-criteria. The default
listing tier is Community.

## 4. MCP directories

Use the same listing copy everywhere. Most take a URL and read `tools/list`
themselves; Glama indexes the GitHub repo instead.

- Smithery: https://smithery.ai. Publish the remote URL from the CLI:

  ```sh
  npm install -g smithery@latest
  smithery auth login
  smithery namespace list          # pick or create the org in <org>/undistracted-me
  smithery mcp publish https://mcp.undistracted.me/mcp -n <org>/undistracted-me
  ```

- mcp.so: https://mcp.so/submit
- Glama: https://glama.ai/mcp/servers. It indexes public GitHub repositories, so
  the listing usually appears without a form; find or claim it from that page and
  keep the metadata accurate. A Glama listing is also the backlink the
  local-server awesome list wants if you later submit the bridge.
- mcpservers.org: https://mcpservers.org/submit
- PulseMCP: https://www.pulsemcp.com, use its Submit link.
- Optional: https://mcp.directory, if it offers a submission form you can see.

Skip any directory that asks for a package, an API key or analytics you do not
want to run. A directory listing is not worth a secret.

## 5. Awesome lists

The two punkpeye lists have different scope, so do not submit to the wrong one:

- Remote servers: https://github.com/punkpeye/awesome-remote-mcp-servers. This is
  the correct list. Open a PR that adds one alphabetical row, matching the
  existing row format, with the server name linked to
  `https://undistracted.me/mcp/`. Entries are accepted only when the endpoint
  answers an MCP `initialize` handshake, which the pre-flight gate checks.
- Local servers: https://github.com/punkpeye/awesome-mcp-servers is for
  installable local servers and requires a Glama listing backlink before merge.
  The remote endpoint does not belong there. The local bridge (MCP-2) can be
  submitted there once it ships.
- Also worth a PR: https://github.com/appcypher/awesome-mcp-servers and
  https://github.com/wong2/awesome-mcp-servers. Read each CONTRIBUTING file
  first; formats differ.

## IndexNow

Already wired, no change needed. `landing/astro.config.mjs:34` enables the
`indexNow` integration from `@jdevalk/astro-seo-graph` with the key in
`landing/src/data/indexnow.js`. On every landing deploy the integration scans the
built `.html` files, maps them to clean URLs and submits only the pages whose
HTML changed against the live `indexnow-manifest.json`. `/mcp/` is in
`landing/src/pages/sitemap.xml.ts:11` and builds to `mcp/index.html`, so it is
submitted automatically the first time it deploys and again whenever its HTML
changes.

`/mcp.md` is not covered: the integration only scans `.html`. To force a
recrawl of both URLs now, run this once (200 or 202 means accepted):

```sh
curl -sS -o /dev/null -w '%{http_code}\n' -X POST https://api.indexnow.org/indexnow \
  -H 'Content-Type: application/json; charset=utf-8' \
  -H 'Accept: application/json' \
  -d '{
    "host": "undistracted.me",
    "key": "0ed82e1a15ca0a0fc7ffbfab4a27276c",
    "keyLocation": "https://undistracted.me/0ed82e1a15ca0a0fc7ffbfab4a27276c.txt",
    "urlList": [
      "https://undistracted.me/mcp/",
      "https://undistracted.me/mcp.md"
    ]
  }'
```

The key file is served by `landing/src/pages/[key].txt.ts`. If the key is ever
rotated, update all three places listed in `landing/src/data/indexnow.js`.

## Done when

- [ ] Pre-flight gate passes.
- [ ] `mcp-publisher validate` and `publish` succeed; the registry search URL
      returns the server.
- [ ] Claude connector is submitted and, if requested, changes are addressed.
- [ ] Smithery, mcp.so, Glama, mcpservers.org and PulseMCP listings exist and
      show the same name, URL and description.
- [ ] awesome-remote-mcp-servers PR is open or merged.
- [ ] `/mcp/` appears in Bing's index (IndexNow is a signal, not a guarantee).
- [ ] `mcp/server.json` version and `SERVER_VERSION` still match.
