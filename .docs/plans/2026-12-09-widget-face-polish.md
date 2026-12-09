# Widget face polish pass (empty states, header actions, options menu, notes)

Status: ready for guided implementation
Date: 2026-12-09
Branch: main

## Context

A UI review of the widget grid found ten issues on the widget faces. This pass
fixes them without changing widget data models, storage keys or the expanded
views' layouts. Everything stays inside the existing `--w-*` token system and
the shared `app/components/ui/` primitives.

Audit screenshots: `/tmp/opencode/ui-audit/` (captured against the current
build). Key files: `00-full.png` (all faces), `11-options-open.png` and
`12-options-menu-closeup.png` (options menu), `14-notes-writing.png` (focus
ring), `15-weather-empty.png`.

## Global constraints (repo rules, non-negotiable)

- Runtime is Preact via `preact/compat`. No `StrictMode` assumptions, no
  `use()`/`useOptimistic`. Never call `setState` inside another `setState`
  updater; never write to localStorage or refs during render.
- Styling uses the `--w-*` CSS variables and the `w-*` typography classes.
  No hardcoded colors that break dark mode. Tailwind v4 utilities are allowed
  alongside the SCSS.
- Modals and portals use `createPortal(..., document.body)`.
- Reuse shared primitives (`IconButton`, `TooltipBtn`, `EmptyState`,
  `WidgetHeader`, `Divider`, `ExpandButton`). Do not hand-roll buttons,
  dropdowns or empty states.
- No em-dash characters anywhere (comments, code, copy). No Oxford comma.
- `prefers-reduced-motion` must be respected for new motion.
- Keep changes small and consistent with surrounding style. Do not touch
  widget settings schemas or persisted keys.

## Task 1 - Empty states: centering, copy, expense and weather

Problem: empty states sit at the top of some faces instead of the body
center; the `sm` text is clamped to two lines and gets cut; media keeps a
"Connect Spotify" button (empty states must not carry actions); expense shows
a fake `$0` hero with `Not set` budget rows; weather hand-rolls two empty
blocks that do not match the shared component.

Requirements:

1. `app/components/ui/EmptyState.jsx`
   - Add a `fill` prop: when true the root gets `um-empty--fill` so it
     centers in the widget body (`flex: 1 1 auto; min-height: 0; width: 100%`).
   - Keep the existing API (`icon`, `title`, `text`, `action`, `size`).
   - Keep `action` supported but stop using it on widget faces.
2. `app/styles/_ui.scss` (empty state block)
   - `.um-empty--fill` as above.
   - Remove the `-webkit-line-clamp: 2` from `.um-empty__text` so three
     lines fit; set a readable `max-width` (about 210px) and keep `margin: 0`.
   - Consistent rhythm for both sizes: icon margin-bottom 4px for default,
     2px for `sm`; gap 8px default, 6px `sm`; text line-height 1.5.
   - Root stays `align-items: center; justify-content: center; text-align:
     center`, so a wrapped 1, 2 or 3-line sentence still reads centered.
3. Widget faces: render the empty state inside the body with `fill` so it is
   vertically and horizontally centered under the header divider:
   - countdown `app/widgets/countdown/Widget.jsx`
   - occasions `app/widgets/occasions/Widget.jsx`
   - watcher `app/widgets/watcher/Widget.jsx`
   - subscriptions `app/widgets/subscriptions/Widget.jsx`
   - pocket `app/widgets/pocket/Widget.jsx`
   - tasks `app/widgets/tasks/Widget.jsx`
   - events `app/widgets/events/Widget.jsx`
   - quickAccess `app/widgets/quickAccess/Widget.jsx`
   - media `app/widgets/media/Widget.jsx`
   Replace ad-hoc wrappers (`flex-1 flex items-center justify-center`) with
   the `fill` prop where that keeps the markup simpler. Do not change the
   faces' header markup here (Task 2 owns headers).
4. Expense: `app/widgets/expense/Widget.jsx`
   - Add `EMPTY_STATES.expense.empty` to `app/constants/emptyStates.js`:
     title "No expenses yet", text "Use + to add one."
   - When the period has no expenses (`isEmpty`), render
     `<EmptyState fill size="sm" icon={<WalletFill size={18} />} ...>` inside
     `.exp-card__body` instead of the fake amount, the progress bar and the
     "Not set" budget row. Keep the header and the divider visible.
   - Do not render the empty state when a budget exists but has no spending
     in the period; only for truly empty periods.
5. Media: `app/widgets/media/Widget.jsx` + `app/constants/emptyStates.js`
   - Text becomes: "Play something, or connect Spotify from the menu."
   - Remove the "Connect Spotify" action button from the empty state. Update
     the used imports if `Button` and `useUIStore` become unused.
   - The connected-but-idle branch must also use `EmptyState` (title
     "Nothing playing", text "Play something in any tab.") instead of the
     hand-rolled icon+paragraph, so faces match.
6. Weather: `app/widgets/weather/Widget.jsx`
   - Replace `LocationDeniedState` and `ErrorState` internals with
     `EmptyState` (`fill`, `size="sm"`, GeoAlt icon). Keep the titles
     "Location needed" and "Couldn't load weather" (tests match them) and the
     existing sentences.
   - Keep the error retry affordance, but pass it through `EmptyState`'s
     `action` slot styled as a small text button, so the component is the
     single source of styling. No action on the location-needed state.
7. Tests: update `tests/playwright/specs/widget-behaviors.spec.js` media
   tests (no Connect Spotify button; assert the new copy) and add/adjust
   coverage as needed. Do not weaken assertions.

Acceptance: every widget face's empty state is centered in the body under
the header, supports up to three lines without truncation, media has no
action, expense shows a real empty state, weather uses `EmptyState`.

## Task 2 - Widget header actions

Problems: the stock header crowds three items (age, refresh, expand) at the
right and reads chaotically; Countdown and Occasions plus buttons are always
visible; the Events plus glyph is oversized (22px in a 28px circle); Pocket,
Subscriptions, Watcher and Tasks show a count beside the widget name.

Requirements:

1. Stock header: `app/widgets/stock/Widget.jsx`
   - Final order right to left: `ExpandButton`, then the refresh control,
     with the muted age label moved next to the symbol on the left
     ("NEPSE  just now"). This removes the three-icon run and gives the
     refresh control a stable, deliberate position.
   - Keep the retry label behaviour when data failed (show "Retry" where the
     age label sits, still opening the refresh path).
   - Keep the ExpandButton hover reveal and the single-symbol and
     watchlist headers consistent.
2. Hover-only plus on Countdown and Occasions.
   - Add a shared `.um-hover-action` class in `app/styles/_ui.scss` with the
     same reveal contract as `.um-expand-btn`: opacity 0 by default, opacity 1
     on `.group:hover` and `:focus-visible`, always visible under
     `@media (hover: none)`. Opacity only, so layout never shifts.
   - Apply it to the Countdown header plus (`app/widgets/countdown/Widget.jsx`)
     and the Occasions header plus (`app/widgets/occasions/Widget.jsx`).
     Do not apply it to other widget plus buttons.
3. Events plus: `app/widgets/events/Widget.jsx`
   - Replace the 22px `PlusLg` with the shared `IconButton` (`size="sm"`,
     `accent`, label "New event") or, if the footer layout needs the existing
     `TooltipBtn`, keep `.evt-add-btn` but drop the glyph to 14px so it
     matches every other plus. The result must read like the other widget
     plus buttons, not a zoomed icon.
4. Counts: remove the `count` prop from the `WidgetHeader` calls in:
   - `app/widgets/pocket/Widget.jsx`
   - `app/widgets/subscriptions/Widget.jsx`
   - `app/widgets/watcher/Widget.jsx`
   - `app/widgets/tasks/Widget.jsx`
   Do not remove the `count` prop from `WidgetHeader` itself.

Acceptance: stock header reads as symbol+age on the left and
[expand][refresh] on the right with no icon pile-up; Countdown and Occasions
plus buttons fade in on hover/focus and stay reachable on touch; events plus
matches the standard 14px glyph; no counts beside Pocket, Subscriptions,
Page Watcher or Tasks titles.

## Task 3 - Options menu width

Problem: the widget options menu (shared `ActionMenu` inside `Popup`) is
168px wide for three short labels, wider than its content needs.

Requirements:

- `app/styles/_ui.scss`: change `.um-menu` from `min-width: 168px` to a
  content-driven floor (about 140px) with `max-width: 220px`, and tighten
  `.um-menu__item` horizontal padding from 12px to 10px.
- Verify the following menus still read cleanly: widget three-dot options
  (Settings, Duplicate, Remove), Pocket row actions, stock lot "More
  actions", and the "Show in profiles" checklist flyout. Long labels must
  truncate, not overflow.
- No behavioural change to keyboard navigation or submenu placement.

Acceptance: the options menu is visibly narrower with the same item
readability, and all ActionMenu consumers keep working.

## Task 4 - Notes widget face: top bar, nav, no focus ring

Problems: clicking into the note face draws an accent focus ring around the
writing area; navigation and fullscreen live in a bottom status bar with
only dots and a title button.

Requirements:

1. Remove the focus ring on the note writing surface:
   `app/styles/widgets/_notes.scss` - `.notes-textarea:focus-visible
   { outline: none; }` (keep the caret; keep focus rings on the widget
   controls themselves). The generic `textarea:focus-visible` rule in
   `_utilities.scss` stays for every other textarea.
2. Move the status bar to the top of the card.
   - `app/widgets/notes/Widget.jsx`: the top bar replaces the bottom status
     bar. Layout: note dots on the left, note title (or "Note N") next, then
     on the right: previous note, next note, expand.
   - Use `goPrev`/`goNext` from `useNotesState` (already returned). Disable
     the chevrons at the first/last note (`disabled` attribute plus muted
     style), mirroring the fullscreen editor's Previous/Next note buttons.
   - Navigation and expand buttons: no circular or pill background, no
     border, subtle `--w-ink-4` icon color, hover to `--w-ink-2`; 24px hit
     area. Expand opens fullscreen (`openPage`) and uses the shared
     `ExpandButton` hover-reveal behaviour (or a bare icon button with the
     same opacity contract if `ExpandButton`'s circular `IconButton` chrome
     conflicts with the borderless requirement). Accessible names:
     "Previous note", "Next note", "Open in full screen".
   - Do not reveal the nav/expand cluster instantly: fade with the shared
     hover opacity transition on card hover/focus-within, visible on touch.
   - Keep the dots clickable (`jumpTo`) and keep the word count.
   - The writing surface must gain the freed bottom space.
3. Update the bottom-bar styling: `_notes.scss` - rename or replace
   `.notes-status-bar` with a top bar (`border-bottom` instead of
   `border-top`), keep the 32px height and horizontal padding. Keep
   `.notes-title-btn` if the title remains a text element, but it must no
   longer be the only fullscreen affordance.
4. Tests: update `tests/playwright/specs/widget-behaviors.spec.js`,
   `widget-interactions.spec.js` and `widget-edge-cases.spec.js` where they
   click `.notes-title-btn` to open fullscreen; point them at the new
   "Open in full screen" control. Add coverage for: prev disabled on the
   first note, next disabled on the last note, and the textarea having no
   outline on focus (computed style `outline-style: none`).

Acceptance: the note face has no focus ring when writing; a top bar holds
dots, title, word count, prev/next and expand; prev/next respect the note
boundaries; controls are borderless and fade in on hover/focus; the
fullscreen flow still works.

## Verification (controller)

- `bun run test:unit`
- Affected Playwright specs: widgets, widget-behaviors, widget-interactions,
  widget-edge-cases, subscriptions-widget, watcher-widget, tasks-widget,
  stock-holdings, focus-mode
- `bun run build`
- Re-run the audit screenshot script and compare.
- Commit per task, then push after all tasks.

## Out of scope

- Expanded views' internal layouts.
- Widget settings schemas and persistence.
- Notch strip, Focus Mode, landing site.
