# DESIGN-PROFILES.md: Profiles UI design (source of truth)

> Companion to `v5/PLAN.md`. This document is the source of truth for the
> Profiles UI in PROF-2 (4.10.0) and PROF-3 (4.11.0). Build exactly what it
> specifies, using only the primitives listed. Gaps 1 and 2 need owner sign-off
> before their components are built.
>
> House rules apply to every line: **no em-dashes, no Oxford commas**.

---

## 1. Architecture

**Overlay, do not mutate.** The active profile is layered over the user's base
settings by a pure resolver (`app/profiles/resolve.js`). Switching profiles never
rewrites base settings. Every read of focus / look-away / quiet / widget
visibility goes through the resolver.

Where state lives:

- Profile **definitions** sync in the `profiles` shard (SYNC-2).
- The **active profile id** is device-local, in `chrome.storage.local` as
  `um_profile_active`. It does not sync. Service worker and pages read it via
  `chrome.storage.onChanged`.
- Schedules sync with the definitions; each device applies them locally.

`profilesEnabled` flag defaults **on** (P1-07). There is no remote config; the
only off switch is shipping an update.

## 2. Data model

`ProfileDef` lives in `app/profiles/schema.js` (full shape in PLAN appendix A).
The fields that drive UI:

- `name`, `color` (an `ACCENT_COLORS` name), `icon` (fixed set, §2.1), `order`.
- `isDefault`, `tintCanvas`, `blocking`, `widgets`, `focus`, `lookAway`, `quiet`,
  `schedule`, `strict`, `allowAiSwitch`.

### 2.1 Profile colour and icon

- `color` is a **name from `ACCENT_COLORS`** (`app/constants/accents.js`:
  Matte Black, Strawberry, Rose, Orange, Banana, Lime, Emerald, Mint, Cyan,
  Blueberry, Indigo, Grape, Cocoa). Resolve it to a hex for the chip dot and the
  switcher using the same name → hex lookup `theme.js` already uses. It is **not**
  the global `--w-accent`. Do not conflate the two.
- `icon` is a name from a small fixed set. Map name → `react-bootstrap-icons`
  glyph: `briefcase` → `Briefcase`, `book` → `Book`, `person` → `Person`,
  `search` → `Search`, `moon` → `Moon`, `heart` → `Heart`, `star` → `Star`,
  `home` → `House`, `music` → `MusicNote`, `gamepad` → `Controller`.

### 2.2 Presets (source of truth for `app/profiles/defaults.js`)

| Preset | color | icon | Key overrides |
|---|---|---|---|
| Work | Cocoa | briefcase | blocks `youtube.com`, `reddit.com`, `x.com`, `facebook.com`; pomodoro + tasks on; greeting off |
| Study | Blueberry | book | blocks social above; search bar + tasks on; stock and spotify panels off |
| Personal | Rose | person | no blocks; greeting on; all panels on |
| Research | Emerald | search | no blocks; occasion, stock and spotify panels off; world clocks off |
| Quiet | Indigo | moon | `quiet: true`; only clock and date visible; all panels off; look away `on` |

`defaults.js` must produce these exactly, plus the `Default` profile (no
overrides, `isDefault: true`).

## 3. Design tokens

Read these CSS vars; never hardcode colours. Paper / Glass / Comic and light /
dark are automatic through `--card-*` / `--w-*`, Focus Mode through `--fm-*`.

- Canvas: `--w-ink-1..6`, `--w-surface`, `--w-border`, `--w-divider`,
  `--card-bg`, `--card-border`, `--card-radius`, `--card-blur`, `--card-shadow`,
  `--w-accent`, `--w-accent-fg`.
- Focus Mode: `--fm-card-bg`, `--fm-surface`, `--fm-surface-2`, `--fm-border`,
  `--fm-ink-1..4`, `--fm-*` (see `app/theme/profiles.js`).
- Typography classes: `w-heading`, `w-caption`, `w-label`.
- Accent resolution: `app/theme.js` `applyTheme`; FM dark accent via
  `getFMAccentVars(accentName)` in `app/constants/accents.js`.

## 4. Allowed primitives (app/components/ui/*)

Build only from these. Never hand-roll a button, dropdown, dialog header, empty
state, toggle, input, segmented control, or confirmation.

| Primitive | Use | Key props |
|---|---|---|
| `PillButton` | chip base, toggle buttons | `active`, `variant` ("pill"|"chip"), `tinted`, `accent`, `onClick` |
| `TintedChip` | small labelled action | `href`/`onClick`, `size` |
| `Popup` | switcher popover | `anchor` (rect), `preferAbove`, `className` |
| `Modal` | Profile Studio | `title`/no-title, `onClose`, `maxHeight`, `ariaLabel` |
| `AddDialogHeader` | any Add/Edit dialog | `icon`, `title`, `subtitle`, `onClose` |
| `SegmentedControl` | "This profile / All profiles" | `options`, `value`, `onChange`, `size`, `variant` |
| `Snackbar` / `snackbar()` / `SnackbarHost` | Undo | `snackbar(msg, { action, onAction, duration })` |
| `ConfirmButton` | destructive / hold-to-confirm | (see component) |
| `EmptyState` | edge states | (see component) |
| `Toggle`, `Input`, `Select`, `Button`, `IconButton`, `ActionMenu`, `Divider`, `SettingsSection`, `IntegrationRow`, `TooltipBtn`, `SegmentedDateTime` | Studio fields | (see each component) |

Modals and popups must use `createPortal(…, document.body)`. `Popup` and `Modal`
already do this; do not reimplement.

---

## 5. PROF-2 UI (4.10.0)

### 5.1 Profile chip (Canvas) — P2-01

`app/components/ui/ProfileChip.jsx`, composed from `PillButton` plus a colour
dot. Placed next to the Focus and Notes pill in `App.jsx` (Canvas top-left pill
group). Hidden until two or more profiles exist. Collapses by width (icon dot
only when narrow).

- Dot: a small rounded span filled with the active profile's resolved colour.
- Label: active profile name.
- Click opens the switcher popover (§5.2).

### 5.2 Switcher popover — P2-02

`app/components/ProfileSwitcher/*` using `Popup`, anchored to the chip.

- Radio rows, one per profile: colour dot + name + (current) check. Keyboard:
  number keys 1–9 select the Nth profile, Enter confirms, Escape closes.
- Footer actions: "New profile", "Manage profiles" (opens Settings → Profiles),
  "Pause schedules for today" (rendered inert until PROF-3).
- Selection switches the profile and shows the Undo snackbar (§5.3).

### 5.3 Switch transition and Undo — P2-03

- Card fade + scale on switch, max 8 widgets staggered. Honour
  `prefers-reduced-motion` (skip the scale, keep an instant crossfade).
- Undo: `snackbar("Switched to {name}.", { action: "Undo", onAction: undo })`.
  Undo restores the previous profile id.

### 5.4 Arrange per profile — P2-04

While arrange mode is active, show the banner: "Arranging {name}. Changes apply
to this profile only." plus an "Apply to all profiles" action that uses
`ConfirmButton`. Confirming copies the current layout to every profile.

### 5.5 Card menu and catalog — P2-05

- `ActionMenu` gains a "Show in profiles" checklist (which profiles show this
  widget).
- `WidgetCatalog` gains a `SegmentedControl`: "This profile" / "All profiles".
  Adding a widget while a profile is active adds it to that profile only, unless
  "All profiles" is chosen.

### 5.6 Focus mode chip and overline — P2-06

- Chip to the right of the Canvas pill using `--fm-*` tokens (profile colour dot
  + name). Opens the same switcher.
- Overline above the clock showing the active profile name when a profile has
  overrides.
- Panels fade only on switch. The clock and search bar never move. Background
  crossfades when a profile carries its own background (`focus.bg`).

### 5.7 Blocked page and toolbar popup — P2-07

- `app/blocked`: show the profile name and block end time. "Hold to switch"
  (3 second hold) to switch to a profile with fewer blocks.
- Toolbar `app/popup`: show the active profile with a compact switcher.

### 5.8 Command Palette — P2-08

Profile commands with colour dots: switch profile, open Studio, pause schedules.

### 5.9 Empty and edge states — P2-09

- Zero visible widgets → `EmptyState` with a hint to add a widget or switch.
- Deleted active profile → fall back to Default.
- Sync-arrived profile → appears in the switcher without interrupting.

## 6. PROF-3 UI (4.11.0)

### 6.1 Profile Studio — P3-01

`app/components/ProfileStudio/*` inside `Modal` (no-title mode, full custom
layout). Sections in order: Identity, Blocking, Widgets, Focus, Schedule, More.
Draft state with Save and Cancel; unsaved changes are discarded on Cancel.
Editing the active profile previews live (through the resolver).

- Identity: name (`Input`), colour swatch (`ACCENT_COLORS`), icon (fixed set).
- Blocking: site list (`Toggle` + `Input` per entry).
- Widgets: visibility checklist + per-widget geometry.
- Focus: panel / search / task / top-item toggles, look away mode + interval.
- Schedule: `SegmentedDateTime` + days.
- More: `tintCanvas`, `strict`, `allowAiSwitch` toggles.

Any lightweight "New profile" (from preset) dialog must use `AddDialogHeader`;
the full editor is the Studio `Modal`.

### 6.2 Schedules — P3-02

Service worker evaluates schedules on the existing `UM_TICK` alarm. Rules: list
order is priority; manual hold until the next boundary; Pause today until
midnight; defer while a Pomodoro runs or Arrange is open. Studio warns on
overlaps and names the winner.

### 6.3 Focus end prompt — P3-03

"Work ended. Switch to Personal?" with Switch and Stay. Never automatic.

### 6.4 Strict mode — P3-04

Lock glyph, read-only switcher, blocked page hides Switch, AI cannot switch away,
no Pause today. Escape hatch in Settings with a 60 second hold plus a typed
confirmation word.

### 6.5 Onboarding — P3-05

One-time hint pill ("New: Profiles. Quiet rooms for work and study."), a Quick
Tour step, a What's New entry.

### 6.6 Preset polish and copy pass — P3-06

Use the preset table in §2.2 verbatim for names, colours, icons and copy.

---

## 7. Gaps (owner sign-off required)

1. **Gap 1 — day picker.** The schedule editor needs a day picker. Try a
   `TintedChip` / `PillButton` composition first (no new primitive). If that is
   not adequate, report and pause before building a new component.
2. **Gap 2 — schematic preview.** The Studio's Widgets section originally called
   for a miniature layout preview. Until signed off, ship a simple toggle list
   without the miniature.

## 8. Design QA checklist (run against every PROF-2 / PROF-3 task)

- Light + dark, Paper + Glass + Comic: chip, switcher, Studio, banner, snackbar.
- Keyboard: chip focus ring, switcher radio + number keys + Escape, Studio focus
  trap (Modal handles it), hold-to-confirm reachable by keyboard.
- Screen reader: switcher uses `role="radiogroup"` / `role="radio"` (or
  `SegmentedControl`), snackbar `role="status"`, dialogs `aria-modal`.
- Reduced motion: transitions degrade per §5.3.
- Overlay rule: no base-setting mutation after a switch round trip.
- Size: PROF-1 + PROF-2 add ≤ 25 KB unpacked JS+CSS combined (report the delta).
