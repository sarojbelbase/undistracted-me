# AGENTS.md

Project guide for AI agents working in this repo.

## What this is

**Undistracted Me**: a Chrome/Firefox Manifest V3 extension that replaces the
new tab page with a Nepali-date dashboard: Focus Mode (cinematic clock) and
Dashboard (draggable widget grid).

- **Stack**: Preact (via `react`/`react-dom` → `preact/compat` alias) · Vite 8 ·
  `@crxjs/vite-plugin` · Tailwind CSS v4 · Zustand (+ `persist`) ·
  react-grid-layout · Lexical · dayjs
- **Backend**: Cloudflare Pages Functions in `api/` → `api.undistracted.me`
- **Landing**: Astro site in `landing/` → `undistracted.me`
- **Tests**: Vitest (unit) + Playwright (E2E)
- **Package manager**: **Bun**: use `bun`, not `npm`/`yarn`
- **Source of truth for architecture**: `.docs/CONTEXT.md`

## Commands

```bash
bun install
bun run dev                 # Vite dev server
bun run build               # Chrome build → dist/
bun run build:chrome        # Chrome Web Store zip → builds/
bun run build:firefox       # Firefox zip → builds/ (patches dist-firefox/)
bun run start:firefox       # run Firefox build via web-ext
bun run test                # Playwright E2E
bun run test:unit           # Vitest
bun run test:unit:coverage
```

## Skill routing

`.docs/SKILLS.md` inventories the 88 active skills (104 non-applicable ones are
archived in `skills-archive/`) with ✅/◐/- relevance and a per-task load table.
Defaults for this repo:

- Feature/UI work → `brainstorming`, `react-state-management`, `tailwind-design-system`, `interaction-design`
- Perf/debug → `systematic-debugging`, `vercel-react-best-practices`, `verification-before-completion`
- Tests → `javascript-testing-patterns`, `e2e-testing-patterns`, `webapp-testing`
- A11y → `accessibility-compliance`, `wcag-audit-patterns`
- Auth/secrets → `auth-implementation-patterns`, `secrets-management`
- Landing/SEO → `astro-seo`
- Research/competitor/market → `agent-reach` (→ `seo-strategist` agent to act on findings)

Custom subagents live in `.opencode/agents/`: `react-guru`,
`extension-security-reviewer`, `mechanic` (SonarQube cleanup).

## Model routing (v5 cost optimization)

For v5 (Profiles + MCP) work, route each dispatched task to `flash`
(`deepseek/deepseek-flash`) or `pro` (`deepseek/deepseek-v4-pro`) per the rule in
`.docs/COST-ROUTING.md`. Mechanical, fully specified, low-blast-radius tasks go
to flash; architectural, security sensitive or cross-cutting tasks go to pro.
When unsure, use pro. Read that doc before dispatching subagents.

## Non-negotiable conventions

- **Tailwind v4**: `@import "tailwindcss"` in `App.css`. Never the v3
  `@tailwind base/components/utilities` directives.
- **Design tokens**: use `--w-*` CSS vars and the `w-*` typography classes.
  Do not hardcode colors that break dark mode; `"Default"` accent is
  incompatible with dark/auto mode.
- **Widget settings**: read/write via `useWidgetSettings(id)` (Zustand-backed).
  Do not read `widgetSettings_${id}` from localStorage in new code.
- **Modals**: always `createPortal(…, document.body)`: grid transforms break
  `position: fixed`.
- **Clock**: use `onClockTick(fn)` from `sharedClock.js`, never a per-component
  `setInterval(fn, 1000)`.
- **Google auth**: trigger OAuth through `useGoogleAccountStore.connect()`,
  never `getGoogleAuthToken(true)` straight from UI.
- **Tokens/PII**: `chrome.storage.local` for Spotify/Google tokens and
  calendar/contacts caches: never `localStorage`.
- **Spotify refresh failure**: do not clear tokens; only
  `disconnectSpotify()` wipes them.
- **Runtime is Preact, not React**: `react`/`react-dom` are aliased to
  `preact/compat` in `vite.config.ts` and are dev-only deps (Vitest runs on real
  React). Preact's `compat` does NOT implement `React.StrictMode` double-invocation,
  `use`, or `useOptimistic`: don't rely on those in app code.
- **Pure render**: never call `setState` inside another `setState` updater, and
  never write to localStorage/refs during render (future-proofs a return to React
  19 dev, where these become real bugs).
- **Per-breakpoint layouts**: persist `allLayouts` from `onLayoutChange`.
- **Widgets**: register in `app/widgets/index.js` (`WIDGET_TYPES`,
  `WIDGET_REGISTRY`) and add a folder under `app/widgets/<name>/`. When a task
  says "make a new widget", follow `.docs/WIDGET-BUILDING.md` from the start:
  build on the shared `app/components/ui/` primitives (never hand-roll a button,
  dropdown, empty state, settings row or import/export block), keep Phase 1 to
  a bare-minimum card, and complete all registration touchpoints.
- **Add dialogs**: any "Add …" / "Edit …" dialog must inherit the shared
  `app/components/ui/AddDialogHeader` (accent icon tile + title + subtitle + ✕).
  Do not hand-roll dialog headers.
- **No `React.lazy` / code-splitting for perf**: do not lazy-load widget/component
  chunks to "render better". It does not help this extension (single bundled
  new-tab page; MV3 loads the whole bundle once) and only adds Suspense
  complexity. Optimize via memoization, virtualization and shared components
  instead: never by lazy-loading. (Existing `lazy()` in FocusMode's settings is
  a deliberate, isolated exception for the heavy settings panel.)
- **MCP SDK stays out of `app/`**: never import `@modelcontextprotocol/*` or a
  third-party WebSocket client into `app/`. The extension side (`app/mcp/`) is
  dependency-free and the SDK lives only in `mcp/worker` and `mcp/bridge`.
- **No em-dashes**: do not use the em-dash character (U+2014, typed as `--`) in
  code, comments or user-facing copy. Use a comma, colon or period instead.
- **No Oxford comma**: in a list, drop the serial comma before the final
  `and`/`or` (write "a, b and c", not "a, b, and c").

## Before saying "done"

1. `bun run test:unit` and any affected Playwright spec.
2. `bun run build` (and `bun run build:firefox` if the manifest/SW changed).
3. Check light + dark mode and keyboard focus states.
4. No new console errors or extension-permission changes without a note.
