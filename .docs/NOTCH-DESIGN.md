# Notch Design

Design record for the Notch 5.3.0 redesign (the slim horizontal strip). All
values here are provisional. This document exists so the next change to the
notch has something to read instead of reverse-engineering the content script.

## Maturity

L0 for this surface. `DESIGN.md` describes the landing page only, and the
extension had no notch language beyond the retired 5.2.0 CSS. Treat every value
below as a starting point, not a contract.

## Theme

Quiet + exact + instrument. A slim strip that hangs off the edge of the page and
tells the truth in one glance.

Dials: balanced on density, safe on motion, bold in exactly one place (the edge
light).

## Silhouette

The strip is a keystone, not a Mac-style rounded rectangle. The attached edge
sits flush with the page and is inset from the page corners, two straight
diagonal cuts flare from that narrow edge out to the full strip width, and the
free edge is a wide rounded bar. A small `--slant` (12px at rest, 14px live, 16px
open, 8px on the vertical edges) drives the diagonal through a `clip-path`
polygon per edge, while the free corners keep their `--r` radius. The result
reads as an instrument that hangs from the page edge rather than a pill floating
over it.

## Palette

The notch is always dark. Surface takes 5 percent of the active profile accent so
each profile keeps a faint identity.

| Role | Value | Use |
| --- | --- | --- |
| surface | `color-mix(in oklab, var(--accent) 5%, #121110)` | strip body |
| ink | `#F1EFEA` | primary text |
| dim | `rgba(241,239,234,.60)` | secondary text |
| line | `rgba(255,255,255,.09)` | dividers and inset edge |
| accent | profile accent, fallback `#7BC8A4` | dot, focus timer light, focus ring |
| marigold | `#E8A94A` | event soon |
| rose | `#F0788C` | overdue |
| emerald | `#5DD6A2` | break, done, look away |
| sky | `#7CC4F5` | page watcher change |

## Type and geometry

- Type: system stack `ui-sans-serif, system-ui, -apple-system, "Segoe UI",
  Roboto, sans-serif`. Numbers use `font-variant-numeric: tabular-nums`. No
  uppercase labels, no monospace, no middle-dot joins.
- Scale: number 16/700, value 12/600, meta 11/500, micro 10/600. 10px is the
  floor.

| Token | Value |
| --- | --- |
| Row height | 52px cozy, 44px compact |
| Rest tab | 56x20 top and bottom, 20x44 left and right |
| Live tab height | 28px |
| Radius | 10 rest, 14 live, 18 open. Only the free corners round. |
| Strip max width | 880px, never wider than viewport minus 32px |
| Segment padding | 14px sides, 8px for the actions segment |
| Divider | 1px, inset 26 percent top and bottom |
| Icon button | 24px. Action button 38x38. |

## Keep, evolve, retire

| Trait | Verdict |
| --- | --- |
| Shadow DOM isolation, createElementNS glyphs | keep |
| Always-dark surface | keep |
| Storage keys, NOTCH_ACTION, module ids | keep |
| Reduced motion gating, fine-pointer hover | keep |
| Two-level text (value and meta) | evolve into the segment grammar |
| Status dots | retire, replaced by the edge light |
| 300px column | retire, replaced by one row |
| White 94 percent tiles | retire, replaced by 24px neutral tiles at 82 percent |
| Floating 18px pill | retire, replaced by the attached tab |
| backdrop-filter | retire |
| Icon-only actions | retire |
| textContent rebuilds | retire, replaced by in-place patching |

## The edge light

A 2px line on the free edge of the shell (bottom for a top dock, top for a
bottom dock, the inner side for left and right). It clips to the rounded corners
and has a soft bloom outside.

| Situation | Color | Behavior |
| --- | --- | --- |
| Focus session | accent | fills left to right as the session progresses, on a faint track |
| Break | emerald | same, in emerald |
| Event within 15 min or in progress | marigold | full length, breathing 2.4s |
| Countdown within 10 min | marigold | full length, steady |
| Overdue tasks | rose | full length, steady, tab stays small |
| New alert peek | tone of the alert | one 800ms sweep, then steady for the peek |
| Nothing live | none | line hidden |

One light at a time, chosen by the priority resolver. Reduced motion disables the
breathing and the sweep, leaving a static line.

## Performance acceptance (P1 to P10)

| # | Requirement | Status |
| --- | --- | --- |
| P1 | One `chrome.storage.local.get` at mount, no `sendMessage` on load | done |
| P2 | Mount builds only the tab, under 12 nodes | done |
| P3 | Updates patch in place, no `textContent = ''` rebuilds | done |
| P4 | Subscribe to `chrome.storage.onChanged`, no refetch on focus/visibility | done |
| P5 | One timer, gated (1s live, 30s open, 0 hidden) | done |
| P6 | Animate width and height on the shell only | done |
| P7 | No `backdrop-filter`, no `will-change` at rest | done |
| P8 | Content script under 40 KB minified (25% growth) | flagged, 46.5 KB |
| P9 | Service worker work is O(1) in tabs (ambient computed once) | done |
| P10 | Mount in `requestIdleCallback` with a 200ms timeout | done |

Debug counters (`data-mount-ms`, `data-msgs`) are gated on a non-production
build and stripped from the shipped bundle.
