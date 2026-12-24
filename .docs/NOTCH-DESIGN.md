# Notch design

What the notch looks like and why. The rules here are what the code does now:
`app/content/notchStyles.js` for the look, `LAYOUT` and `TIMING` in
`app/content/notchModel.js` for the numbers.

## Idea

Compact and exact, in the spirit of Ant Design: a tool strip that hangs off the
edge of the page, with small icon buttons, plain text and one panel under the
button you pressed. It keeps the extension's own colors and accent, so it never
looks like a stock component page.

## Three groups

| Group | What | Where |
| --- | --- | --- |
| Page tools | Save to Pocket, Watch this page, Block this site | Always first |
| Your things | Timer, events, tasks and the rest, in the order from Settings | The middle, what does not fit goes under "+N" |
| Window controls | Keep open, Hide on this site, Notch settings | Always at the far end |

The tools and the controls are in the first row on every edge and at every width.
They never move under "+N", so Hide and Pin are always in the same place, away from
Watch and Save. A thin line stands between two groups and nowhere else.

## Look

| Part | Value |
| --- | --- |
| Row | 48px, slim 40px |
| Icon button | 32px, slim 28px, radius 6px |
| Icons | 16px of one line set: 2 wide on a 24 grid, round ends. Filled means on, or a player button |
| Text | 13/18 semibold and 12/16, slim 12/15 |
| Spacing | 8px at the sides, 4px between neighbours, 17px for a divider with its air |
| Strip | At most 880px wide, open radius 10px, one hairline and a small shadow |
| Panel | 280px wide, radius 8px, 8px away from the strip |

- Rest: a gray 56 x 6 bar (6 x 44 at the sides) that shows on white and on dark
  pages, with a dot when there is something new.
- Hover is a quiet fill, open and on have their own, focus is a 2px ring in ink.
- One filled button for each panel, the rest are text buttons.
- Row actions show on hover and focus.
- Tooltips give the name, and the key while you use the keyboard.
- Raw colors live only in the two token sets, dark and light. The app writes its
  own mode and accent to `um_notch_theme`, and the notch follows.

## Answers

Every action says what happened in its panel, with an undo where there is one, and
in the live region. The strip stays open for 4 seconds after an answer. If it is
closed by then, a failure shows in the tab. A failure says what did not work and
what to do. Hiding is saved at once and offers its undo for 6 seconds.

## Motion

Only the shell's size (180ms), fades (100 to 140ms) and the panel moving to another
button (160ms), all interruptible. Reduced motion turns them off. Nothing pulses.

## Keyboard

The tab opens it. Arrows, Home and End move, Down (Up at the bottom edge) goes into
a panel, Escape closes the panel, then the strip, and the focus goes back. S, W, B,
P and H work while the focus is in the notch. No key typed there reaches the page.

## Performance acceptance (P1 to P10)

| # | Requirement | Status |
| --- | --- | --- |
| P1 | One `chrome.storage.local.get` at mount, no `sendMessage` on load | done |
| P2 | The strip and its items are built on the first opening, not at mount (32 nodes at rest) | done |
| P3 | Updates patch in place. A closed notch changes no node, an open one only the text that ticks | done |
| P4 | Subscribe to `chrome.storage.onChanged`, no refetch on focus/visibility | done |
| P5 | One timer, gated (1s live, 30s open, 0 hidden) | done |
| P6 | Animate width and height on the shell only | done |
| P7 | No `backdrop-filter`, no `will-change` at rest | done |
| P8 | Boot under 12 KB minified, the renderer and model (52 KB) only where the notch shows | done |
| P9 | Service worker work is O(1) in tabs (ambient computed once) | done |
| P10 | Mount in `requestIdleCallback` with a 200ms timeout | done |

Debug counters (`data-mount-ms`, `data-msgs`) are gated on a non-production
build and stripped from the shipped bundle.
