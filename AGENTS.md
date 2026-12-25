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

`.docs/SKILLS.md` inventories the available skills (project skills are pinned in
`skills-lock.json`) with ✅/◐/- relevance and a per-task load table.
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
- **Profiles and sync**: live storage belongs to the profile in use, so code never
  asks which profile is on. A new key moves with its profile unless it is listed
  in `app/profiles/keys.js`, and syncs only when added to `app/sync/map.js`. See
  `.docs/DESIGN-PROFILES.md` and `.docs/sync-architecture.md`.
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
- **Dialogs**: every add, edit and settings dialog is a `StepDialog`
  (`app/components/ui/StepDialog.jsx`): one width, one header, one footer. When a
  form does not fit, it gets another step, never a taller or wider dialog.
  Widget settings render inside `BaseSettingsModal` and return `DialogBody` (one
  page) or `DialogPages` (steps). Only expanded views, Settings, the tour and the
  command palette have their own shell. Rules: `.docs/WIDGET-BUILDING.md` section 8.
- **What works where.** The app also runs as a website and on phones. A feature
  that needs the extension says so itself, in words, where people meet it: a
  Settings page through `tab.elsewhere` in its copy file (`locked` greys the page
  out), a row through `elsewhere`, a widget through `outside` in its `config.js`.
  Never hide it and never let it fail quietly. `NeedsExtension` is the one box for
  it. The table is in `app/constants/env.js`.
- **A setting that another one decides about is locked, not hidden.** It keeps its
  value behind `Locked` (`app/components/ui/Locked.jsx`), which says why and leads
  to the deciding setting. In Settings give the row `locked` and `needs` in its copy
  file and pass `locked={cond && lock(rows.id)}` (`useSettingsLock`).
- **Names are plain.** The widget list is the "Widget place". Users read Focus
  timer, Special days, Daily read, Top sites, Now playing: the old words live on in
  ids, file names and search `keywords` only.
- **Notes are plain text with markdown signs.** One line is one paragraph and empty
  lines stay. The editor reads and writes them only through
  `app/widgets/notes/editor/markdown.js`, and `NotePreview` shows the same layout as
  the editor. A new kind of text goes in both. See `.docs/WIDGETS.md`, Notes.
- **Dates and times** are picked with `SegmentedDateTime`, never a native
  `<input type="date">` or a typed string.
- **Internet**: call `netFetch` (`app/utilities/online.js`), never `fetch`, for
  anything on the internet. It is the breaker: nothing goes out while offline. In
  a component, `useOnline()` says if there is internet and is a dependency of the
  effect that loads, so data comes by itself when the connection is back. No saved
  data: show `NoInternet`. Saved data: show it with an `OfflineMark`. Never poll
  and never pulse.
- **Lazy loading: split by when code is first needed, not by component.**
  Measured in the v5.3 perf audit:
  - Views are lazy and stay lazy: CanvasView, FocusMode, NoteMode, Settings,
    LookAway, CommandPalette, QuickTour, ReviewPrompt, SupportNudge. Only the
    user's default view is preloaded at startup, and App mounts QuickTour only
    when a tour is due.
  - Widget cards are NOT lazy. A fresh install renders several widgets at
    once, so per-widget chunks save nothing on first paint and add a request
    waterfall and staggered Suspense fallbacks on the grid.
  - Interaction-time code IS lazy: a widget's Settings panel, ExpandedView and
    Add/Edit dialogs, Settings tabs beyond General/Appearance, large static
    data sets (quotes, facts, quips) and the Lexical editor until the note is
    focused. Use the shared `lazyPanel` helper (`app/widgets/lazyPanel.js`)
    and preload on hover or focus of the control that opens it (`BaseWidget`
    `preload`, `ExpandButton` `preload`, `RailTabs` `onPreload`).
  - Put the Suspense boundary (`fallback={null}`) next to the lazy component,
    inside an already visible shell or around a component that is itself the
    whole modal, never only at a boundary higher up. `BaseSettingsModal`
    already holds one inside its portal for settings panels.
  - Never mount a lazy component just to let it decide to render nothing
    (gate it in the parent, as App does for QuickTour), and never let a vendor
    chunk that every view needs (preact, zustand, dayjs) share a chunk with a
    view-only library (react-grid-layout). Keep vite.config.ts chunk groups
    ordered by priority.
- **Memory budget for a new tab.** Do not add SVG data-URI textures with
  <filter> (feTurbulence and similar): use one small bitmap tile. Bundled or
  fetched background images must be sized to the screen (max 2560 px wide).
  Fonts are self-hosted with font-display: swap; no render-blocking @import of
  remote CSS.
  No `backdrop-filter` on anything that is always on screen: a card paints its
  part of the one frosted background (`--card-texture`, `components/wallpaper/glass.js`),
  so nothing around a card may have a transform or a filter. Things that open over
  the page use `--float-bg` and `--float-blur`. A gradient that fills its box says
  `no-repeat`: a repeating one is kept as a bitmap for each card.
- **WebGL is for the weather sky only** (`widgets/weather/sky/`). It is loaded on its own, draws at most 30 frames a second, rests when it cannot be seen, gives its context back and has a plain gradient under it. Anything else that moves is CSS.
- **Paper is drawn with a pen.** Cards get one outline from `app/pen/PenOutline.jsx`,
  everything smaller takes a ready made frame as a border image
  (`styles/_pen-frames.scss`, made by `scripts/make-pen-frames.mjs`). A new control
  joins the list in `styles/_paper.scss`; it never draws its own line. Yellow marker
  means now, an accent fill means picked.
- **Stable references from hooks.** A hook must not return a fresh [] or {}
  on every render when that value feeds an effect dependency: use a frozen
  module-level empty value. Setters called from effects must bail out when the
  value is unchanged.
- **Colors inside a widget.** A color that means something or belongs to somebody (a stock going down, a calendar's color, a brand) goes through `mono()` (`app/theme/mono.js`). What is on or picked reads `var(--w-pick, var(--w-accent))`: in Retro that is the person's own accent, while words and icons on a widget are black or white on one of its 12 colors. Never read `--w-mono` for anything else.
- **A new widget type gets a Retro color.** Add it to `BY_TYPE` in `app/theme/retro.js`.
- **The look has one source.** Stored look settings are cleaned in `app/theme/look.js` (`cleanLook`). New style names and renames go there.
- **Gmail is opt-in and read-only.** Only `gmail.labels`, asked for only when unread mail is turned on for a profile, and only the number of unread conversations is stored (`app/mail/`).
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
