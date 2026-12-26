# Building a New Widget

The single source of truth for adding a widget to Undistracted Me. When a task
says "make a new widget" (or "add a widget"), follow this document start to
finish. It encodes the lessons from the Pocket widget, which was spec'd too
large, built with hand-rolled UI and then needed a long series of retroactive
refactors to unify it onto the shared primitives. The whole point of this
document is to make that never happen again: build on the shared primitives
from the first commit, keep Phase 1 genuinely minimal and stop when it is done.

This document is prescriptive. It overrides whatever an AI agent might
otherwise improvise. When a guideline here conflicts with a task prompt, this
document wins, and the conflict should be raised rather than silently ignored.

---

## 0. The workflow (read first)

The Pocket build defined a working rhythm. Keep it:

1. **Investigate before writing code.** Read, at minimum:
   - `app/widgets/index.js`, `app/widgets/components.js`,
     `app/widgets/WidgetCatalog.jsx` (registration + catalog icon map).
   - An existing similar widget as a template. For a list/feed widget, the
     RSS widget (`app/widgets/rss/`). For a CRUD widget, the Expense widget
     (`app/widgets/expense/`). For a card widget, the Countdown widget.
   - The shared primitives in `app/components/ui/` (see section 4) so you know
     what already exists and must be reused.
   - `app/constants/emptyStates.js`, `app/constants/defaults.js`,
     `app/constants/storageKeys.js` for the copy, defaults and key patterns.
2. **Reply with a short plan** (at most 15 lines): what you found, what you will
   reuse, any conflicts. Ask at most 3 questions and only if truly blocking;
   otherwise state your assumption and proceed.
3. **Implement the bare minimum completely, then stop.** Give a summary and a
   manual test checklist. Do not start any second phase until the user says so.

Rules that apply to every widget build:

- Small focused edits. No wholesale rewrites of existing files.
- No new dependencies unless unavoidable (justify each in one line).
- No hard-coded colors, radii, shadows, fonts or spacing. Use theme tokens only
  (`var(--w-*)`, `var(--card-*)`).
- Do not change how existing widgets behave.
- Match the repo's existing code style, naming and folder conventions.
- Calm, sentence-case copy. No exclamation marks, no emoji as icons, no Oxford
  comma, no em-dashes (use a comma, colon or period instead).

---

## 1. What the bare minimum is

"Bare minimum" for a new widget means a working card on the canvas with:

1. A `config.js` registering it (type, title, category, icon, grid position,
   `size`, `enabled: true`). See "Sizes" below. Its one-line description goes in
   `app/widgets/catalog/copy.js` under `about.<type>`. When it does less on the
   website and on phones, add `outside: 'part'` and one short line under
   `outside.<type>` in the same copy file. When it does nothing there, add
   `outside: 'no'`. Every card in the Widget place then says where it works.
2. A `Widget.jsx` exporting `Widget` that renders inside `BaseWidget`.
3. An empty state, using the shared `EmptyState` component and copy registered
   in `EMPTY_STATES`.
4. Settings only if the widget actually has settings. When it does, use the
   shared settings primitives. When it does not, pass nothing and rely on
   `BaseWidget`'s built-in remove/duplicate menu.
5. Every piece of UI built from shared primitives, never hand-rolled.

It does **not** include, in Phase 1: an expanded/full view, import/export,
cross-device sync, a service-worker integration, a context menu or any
"smart" derived views. Those are later phases. The Pocket spec folded the
context menu, service worker, expanded view, search, folders, import/export
and unit tests all into one "Phase 1", which is why it ballooned. A new widget
should land as a card first, then grow.

If a feature is in the task prompt but not in the bare minimum, treat it as a
later phase and say so explicitly in the plan.

---

## 2. File anatomy

Every widget lives in `app/widgets/<name>/` (folder name = `type` string,
lowercase camelCase). The canonical set of files:

```
app/widgets/<name>/
  config.js       : metadata only: type, title, category, icon, grid position,
                     enabled. No component imports (see below).
  copy.js         : the words of the settings panel (see section 7).
  Widget.jsx      : export const Widget = ({ id, onRemove }) => …; the card.
  Settings.jsx    : optional; the settings panel body, passed as settingsContent.
  utils.js        : optional; pure, unit-tested helpers (no React, no storage).
  constants.js    : optional; local constants (presets, options, defaults).
  <Add…>.jsx      : optional; an add/edit dialog, a StepDialog (section 8).
  Expanded/       : optional; expanded view, a later phase.
  use<Name>.js    : optional; the data-access hook for the widget.
```

`config.js` is metadata-only. It must **not** import the `Widget` component.
The component registry lives in `app/widgets/components.js` specifically to
break the `config.js -> Widget.jsx -> config.js` cycle without lazy loading.
Widgets render eagerly, so no `React.lazy` anywhere (see section 9).

---

## 2b. Sizes (every widget must be resizable)

Widgets are resized in arrange mode (corner and edge handles). Sizes are whole
**cells**: a cell is 4 grid columns by 5 rows at lg (see
`app/widgets/sizeScale.js`), roughly square. A widget lists the cell sizes it
was designed for and the handle snaps to the nearest one.

In `config.js`:

```js
x: 24, y: 8, w: 10, h: 8,                       // the signature size, in grid units
size: { default: [3, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2]] },  // cells
breakpoints: { md: { x: 16, y: 20, w: 10, h: 8 }, /* ... */ },
```

- `w`/`h` (and each breakpoint's `w`/`h`) are the widget's **signature size**:
  its original default, in raw grid units. It stands in for the `default` entry
  of `allowed`, so the widget keeps that exact size. Never change them to make a
  widget "fit a cell"; the faces are designed to work at the signature size.
  `tests/unit/canvas/widget-sizes.test.js` locks them.
- `allowed` is the explicit list of cell sizes (must include `default`). A
  1x1-default widget such as Bookmark may only list small sizes.
- The registry derives `min`/`max` and per-breakpoint `limits` from `allowed`.

Read the size in the widget with `useWidgetSize()` from
`app/widgets/WidgetSizeContext.jsx`, which returns `{ cols, rows, tier }`:

| tier | cells | meaning |
|---|---|---|
| xs | 1x1 | glance tile: one number, glyph or line |
| s | 2x1, 1x2 | strip or column |
| m | 2x2 | the standard card (today's face) |
| l | 3x2, 2x3, 3x3 | adds detail |
| xl | 4x3 and up | the roomy view |

Rules:

- **Every widget has a glance tile (xs).** Use `GlanceTile`
  (`app/components/ui/GlanceTile.jsx`) with a tap that opens the widget's
  expanded view or settings.
- Let the size decide how many rows or items fit. A "max rows" setting may only
  lower that number.
- Scale type with container units (`cqmin`, `cqw`) rather than `vw`. Every card
  is a size container, and carries `data-size-tier`, `data-size-cols` and
  `data-size-rows` for CSS.
- Use cells, not pixels, to pick a layout. No per-widget `ResizeObserver` just
  to learn the card size.
- **Text is fitted, never cut off and never touches a border.** `GlanceTile` fits
  `value`, `label` and `sub` to the tile or strip (`row`) by itself: pass plain
  strings and the real text. Set `phrase` when the value is words that may wrap.
  A face with its own layout uses `useFitText` or `useFitLayout`
  (`app/hooks/useFitText.js`): no `line-clamp`, no `truncate`.
  - Text fills the card inside its padding: from the first line to the last and up
    to the right edge. Give `lineHeight` as a range (`[1.1, 1.24]`) and what is left
    after the largest type goes between the lines. No `max`, unless one text has to
    stay smaller than another.
  - The padding is the only air: 18 to 20 px on a card, 14 on a 1x1. `withAir` keeps
    a thin rim free in a small box and gives it up only for a text that needs it.
  - Try Nepali text as well, its lines need more height. A short wide empty state
    uses `EmptyState row` (icon beside the words).
- **A list face shows whole rows.** Non-default list sizes hide the rows that
  would be cut with `useWholeRows` or `useFitRows`. Both watch every row, so a
  row that reflows after load hides what it pushes out.

---

## 3. Registration: the 6 touchpoints

A new widget is not "wired up" until all of these are done. Miss one and the
widget silently won't appear, won't theme or won't remember settings.

1. **`app/widgets/index.js`**: `import <name>Config from "./<name>/config"` and
   add `<name>Config` to the `WIDGET_REGISTRY` array. `WIDGET_TYPES` is derived
   automatically from the registry, so do not hand-edit it.
2. **`app/widgets/components.js`**: `import { Widget as <Name>Widget } from
   "./<name>/Widget"` and add `<name>: <Name>Widget` to `WIDGET_COMPONENTS`.
3. **`app/widgets/catalog/copy.js`** and **`app/widgets/WidgetCatalog.jsx`**:
   add the widget's `about` line (and its `outside` line when it does less on the
   website and on phones) to the first, and the icon component to the
   `WIDGET_ICONS` map. `config.icon` is a **string name** (for example
   `"WalletFill"`, `"PocketIcon"`) resolved through this map; the string must
   match a key here. react-bootstrap-icons components for standard icons,
   custom SVG components under `app/assets/svg/` otherwise.
4. **`app/constants/defaults.js`**: if the widget has settings, add a
   `<name>: { …defaults }` entry to `WIDGET_SETTINGS_DEFAULTS`. Keep this file
   pure (it is imported transitively by `bg.js`).
5. **`app/constants/emptyStates.js`**: add the empty-state copy under
   `EMPTY_STATES.<name>` (section 6).
6. **`app/styles/main.scss`**: if the widget has its own stylesheet, add
   `@use "widgets/<name>";` in the `widgets/` block (after `expense`). Prefer
   reusing existing primitives over adding a new stylesheet.

Additional touchpoints only when the feature genuinely needs them:

- **`app/constants/storageKeys.js`**: add `STORAGE_KEYS` entries only if the
  widget owns dedicated storage keys.
- **`public/manifest.json` + `scripts/patch-manifest-firefox.mjs`**: only when
  the widget needs new permissions, host permissions, content scripts or a
  background integration (Pocket needed `contextMenus` + `activeTab`, and a
  `contextMenus` -> `menus` mapping for Firefox).

---

## 4. Shared UI primitives

Everything in `app/components/ui/` is a reusable, theme-aware primitive. A new
widget should reach for these first and only add custom JSX when nothing fits.
Hand-rolling a button, a dropdown, an empty state, a settings row or an
import/export block is a bug, not a choice.

| Primitive | Use it for |
|---|---|
| `Button` | Any labelled button. Variants: `primary`, `soft` (tinted chip, fills accent on hover), `secondary`, `ghost`, `danger`. Sizes `md` / `sm`. |
| `IconButton` | Square icon-only button. `label` doubles as aria-label + tooltip. `size` `md`/`sm`, `accent` for the primary circular action. |
| `EmptyState` | Every empty/no-data face. `icon`, `title`, `text`, `action`, `size="sm"` on cramped cards. |
| `SettingsSection`, `SettingsField`, `SettingsToggleRow` | The settings panel layout + typography (label-on-top, toggle-on-row). |
| `Select` | The themed dropdown (custom menu, not the native OS list). Used for currency, folder, unit, style pickers. |
| `Input` | The single text input. `pill` mode wraps it in a glass/flat-aware field. |
| `Toggle` | iOS-style on/off switch. `ariaLabel` required. |
| `SegmentedControl` | Multi-option radio-style picker (tabs, view modes, period pickers). |
| `PillButton` | Toggle pill with active/inactive states (presets, chips). |
| `SortableList` | Dependency-free drag-and-keyboard reorder. `ids`, `onReorder(ids)`, `renderItem(id, { handle })`, `labelFor(id)`, `flashId`, `itemAttrs(id, index)`. |
| `EdgePicker` | Four-edge spatial picker (a mini page with one attached tab per edge). `role="radiogroup"` with roving `tabIndex` and arrow-key selection. |
| `ConfirmButton` | Destructive actions that need a second click (remove, delete, clear). |
| `Modal` | Any modal shell (portals to `document.body`). |
| `Popup` | Anchor-positioned floating tooltip/menu. |
| `StepDialog`, `DialogPages`, `DialogBody` | Every add, edit and settings dialog (section 8). |
| `SettingsRows`, `SettingsRow` | One setting: name and purpose on the left, control on the right. |
| `SegmentedDateTime` | Every date and time field. |
| `TitleInput`, `useTitleDate`, `KeepAsText` | A name in which a date can be written (`ui/TitleWithDate.jsx`). |
| `NoInternet`, `OfflineMark` | What needs the internet and has none (section 8b). |
| `UnifiedAddDialog` | The combined add dialog for Events/Countdowns/Occasions. Reuse for calendar-like entries. |
| `DataTransfer` | The import/export + sample + clear-all block in a settings Data section. |
| `WidgetHeader` | The consistent card header (icon + title + count + actions). |
| `WidgetHeaderFull` | The expanded-view header (same structure, larger scale + dismiss). |
| `AccountRow` | Where the data comes from: the service, who is signed in and Connect or Manage (Google Calendar, Google Contacts, Spotify). |
| `Snackbar`, `TooltipBtn`, `TintedChip`, `Divider`, `FaviconIcon`, `ScrollFade`, `RingProgress`, `Sparkline`, `EventRow` | As named. Check `app/components/ui/` for the full list before inventing one. |

### 4.1 The tinted-chip action button

Empty-state action buttons (the "get started" buttons) use
`<Button variant="soft" size="sm">`. At rest it is an accent-tinted chip
(`14%` accent wash, accent text, `30%` accent border); on hover it fills solid
accent with `accent-fg` text. It reads as calm, not loud. One action button per
empty state, at most. Do not stack two full-width buttons in an empty state.

---

## 5. Spacing and typography

- Use the `w-*` typography classes (`w-heading`, `w-title-soft`, `w-sub-soft`,
  `w-body`, `w-caption`, `w-label`, `w-muted`) rather than raw font sizes.
- Spacing follows a 4px/8px rhythm. Section padding in cards is `px-4 pt-3 pb-2`
  for headers, `px-4` for body, with `gap` values in multiples of 4 (`gap: 8`,
  `gap: 12`).
- Card text minimums: titles `0.8125rem`, body `0.75rem`, captions `11px` or
  `10.5px`. Never go below ~10px. Read `app/styles/_ui.scss` for the exact
  primitive sizes before overriding.
- Colors always via tokens (`--w-ink-1..6` for text hierarchy, `--w-accent`,
  `--w-accent-fg`, `--w-success`, `--w-danger`, `--card-bg`, `--card-border`,
  `--panel-bg`, `--w-surface-2`). No hex, no rgba literals except the
  `color-mix(...)` tint pattern already used in the codebase.

---

## 6. Empty states

Every widget with a "no data" face renders `<EmptyState>` and sources its copy
from `EMPTY_STATES` in `app/constants/emptyStates.js`. One title, one sentence,
at most one action button. No numbered steps, no emoji, no exclamation marks.

```
EMPTY_STATES.<name>.<key> = { title: string, text: string }
```

- Widget cards (cramped faces) use `size="sm"`.
- Modal/expanded views use the default size.
- Dynamic copy (a search query, a folder name) is interpolated at the call
  site and stays out of the map.
- The action button is `<Button variant="soft" size="sm">`, at most one.

---

## 7. Settings

Settings panels are passed to `BaseWidget` as `settingsContent` (a JSX node or a
`(onClose) => JSX` function). Their words go in the widget's `copy.js`, imported
only by its lazy `Settings.jsx`, and the dialog title is `config.title`. Keep
them short and plain: the rules are in `tests/unit/settings/copy.test.js`.

The panel body uses the shared settings primitives for layout and typography:

- Group fields with `SettingsSection` (titled group).
- Label-on-top controls with `SettingsField`.
- On/off rows with `SettingsToggleRow`.
- Dropdowns with `Select`, text with `Input pill`, switches with `Toggle`,
  multi-option with `SegmentedControl`.
- A Data section (import/export) uses `DataTransfer`.
- OAuth integration uses `AccountRow`.

Read/write settings via `useWidgetSettings(id, defaults)` from
`app/widgets/useWidgetSettings.js`. Never read `widgetSettings_${id}` from
`localStorage` directly in new code.

---

## 8. Dialogs: add, edit and settings

One dialog for all of them: `app/components/ui/StepDialog.jsx`.

- **One size.** 480px wide. With steps the height is the same on each of them, so
  the buttons stay under the cursor, like the Quick Tour. Without steps it is as
  tall as its content. There is no width or height prop.
- **It never fills the window.** A page that needs scrolling has too much on it.
  Cut first (does anyone need this here?), then split into steps. Two or three
  steps, four at most. A step has one subject and up to four fields.
- **What is required comes first.** Optional steps come after and set `anytime`,
  so the main button is there from the first step. Editing always sets it.
- **Add and edit** use `<StepDialog submit="Add task" onSubmit steps dirty error>`.
  The button says verb and noun. `dirty` makes every way out ask first. An error
  stays in the dialog, next to its field when it belongs to one.
- **Settings** save as you go and have no main button. The widget passes
  `settingsContent`, `BaseSettingsModal` draws the frame, and the panel returns
  `<DialogBody>` for one page or `<DialogPages steps={…}>` for more.
- **Rows.** A setting is a `SettingsRow` inside `SettingsRows`: its name, one short
  line saying what it is for, the control on the right. Only a list, a search or a
  long text field takes the full width (`SettingsField`).
- **Dates and times** use `SegmentedDateTime`. Never `<input type="date">`. It reads
  words too ("Dec 12th 5am", "4.45pm") in a field at the top of its pickers; give
  `past` where a date without a year means the last one.
- **A name with a date field beside it** reads the date out of the name:
  `useTitleDate` + `TitleInput` + `KeepAsText`. Words that fill a field leave the
  name on save, one click keeps them and a saved name is never read again. Settings >
  General turns it off.
- **Which calendar** a widget uses is `CalendarChoice` + `useCalendarChoice`.
- Events, countdowns and occasions share `UnifiedAddDialog`.
- What only shows results or statistics belongs on the card or in the expanded
  view, not in settings.

## 8b. The internet

- `netFetch` instead of `fetch`. It refuses at once while offline and is what
  notices a connection that is only half there.
- `const online = useOnline();` goes in the dependencies of the effect that loads.
- Nothing saved and offline: `<NoInternet />` (`compact` on a 1x1 card, `onRetry`
  only inside a dialog). Something saved: show it, with `<OfflineMark at={time} />`
  where the age goes.
- A failed request while online is an error of that service: say that instead.

---

## 9. State, storage and threading

- Per-widget settings: `useWidgetSettings(id, defaults)`, backed by Zustand
  (`useWidgetInstancesStore.widgetSettings`).
- Widget data (items, folders, notes) goes through a dedicated store module or
  hook, never through UI components directly. Pocket's `pocketStore` is the
  template: one module owns all `chrome.storage.local` / `localStorage` access
  with `get`, `subscribe` and mutation functions, and pure functions
  (`classifyKind`, `search`, `groupBySite`) are unit-tested separately.
- Tokens and PII (Google, Spotify, calendar, contacts) go in
  `chrome.storage.local`, never `localStorage`.
- Timers: use `onClockTick(fn)` from `app/utilities/sharedClock.js` for
  second/minute-aligned updates. Never a per-component `setInterval(fn, 1000)`.
  Minute-only updates can use `setInterval(…, 60_000)` (see `dateToday`), but
  second-ticking widgets must use `onClockTick`.
- Google auth: trigger OAuth through `useGoogleAccountStore.connect()`, never
  `getGoogleAuthToken(true)` straight from UI.
- No `React.lazy` or code splitting. Widgets render eagerly; the whole bundle
  loads once. Optimize with memoization, virtualization and shared components.
- No `setState` inside another `setState` updater, and no localStorage/ref
  writes during render.
- Persist per-breakpoint layouts with `allLayouts` from `onLayoutChange` in the
  grid, not in the widget.

---

## 10. Styling (SCSS)

If a widget needs its own styles, `app/styles/widgets/_<name>.scss` with BEM
class names (`.<name>-…`), first line `@use 'common' as *;` to get the shared
mixins (`skeleton-bone`, `text-truncate`, `dot-nav-dot`). All colors reference
CSS custom properties so light/dark/accent/card-style all work automatically.
Respect `prefers-reduced-motion`. Prefer extending existing primitives over new
CSS; only add a stylesheet for genuinely widget-specific layout.

---

## 11. Definition of done

Before calling a new widget "done" for a phase, confirm all of:

- [ ] All 6 registration touchpoints complete (section 3).
- [ ] Widget renders on the canvas at every breakpoint, no clipping.
- [ ] Empty state uses `EmptyState` + `EMPTY_STATES` + `variant="soft"` action.
- [ ] Settings (if any) use the shared primitives and `useWidgetSettings`.
- [ ] Every dialog follows section 8, and nothing in it scrolls at 1280x720.
- [ ] Without internet it shows section 8b, not an empty card.
- [ ] Theme-aware: correct in light, dark and across accent colors.
- [ ] Keyboard focus states visible; destructive actions use `ConfirmButton`.
- [ ] `bun run build` green.
- [ ] `bun run test:unit` green, with new unit tests for any pure utils.
- [ ] No new console errors, no new permissions without a note.

---

## 12. Anti-patterns (the Pocket lessons)

- Do not hand-roll a button, dropdown, empty state, settings row or
  import/export block. Use the primitives.
- Do not write a giant multi-phase spec as "Phase 1". Land the card first.
- Do not import the `Widget` component in `config.js` (breaks the cycle).
- Do not use `React.lazy`, em-dashes, Oxford commas or exclamation marks.
- Do not read/write `widgetSettings_${id}` or raw storage from a UI component.
- Do not use a per-component `setInterval(fn, 1000)` for clock-driven UI.
- Do not hardcode hex colors or radii; tokens only.
