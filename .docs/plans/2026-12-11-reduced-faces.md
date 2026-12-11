# Reduced faces: keep the old look, support other sizes

Rule zero: at its **default size** every widget renders exactly as it did before
cell sizing (pixel-diff `scripts/widget-diff.py` against the "before" shot must
be ~0). We only add what happens at the other allowed sizes.

Smaller than default: remove, never redesign. Drop the least essential element
first (buttons, secondary lines, headers, footers), keep the old typography and
spacing for what stays, and scale the remaining type with container units only
as far as needed to fill the card. 1x1 is a glance tile: one value + one label.
Larger than default: show more of what already exists (more rows, more weeks),
with the same row styling. No new element kinds.

Allowed sizes (cells, cols x rows; default marked *). Only sizes that suit the
widget's shape are offered, like Android widget pickers:

| widget | sizes |
|---|---|
| clock | 1x1, 2x1, 2x2* |
| dateToday | 1x1, 2x1, 2x2* |
| progress | 1x1, 2x1, 2x2* |
| countdown | 1x1, 2x1, 2x2* |
| weather | 1x1, 2x1, 2x2* |
| pomodoro | 1x1, 2x1, 2x2* |
| media | 1x1, 2x1, 2x2* |
| bookmark | 1x1*, 2x1, 2x2 |
| quickAccess | 1x1, 3x1*, 3x2 |
| events | 1x1, 2x2, 3x2*, 3x3 |
| calendar | 1x1, 3x2*, 3x3 |
| dailys | 1x1, 2x2, 3x2* |
| notes | 1x1, 2x2*, 3x2, 3x3 |
| expense | 1x1, 2x2*, 3x2 |
| stock, occasions, rss, pocket, watcher, subscriptions | 1x1, 2x2*, 2x3 |
| tasks | 1x1, 2x2*, 2x3, 3x3 |

Why not everything: a strip (2x1) only suits widgets whose content is a single
line of big text (clock, date, progress, countdown, weather, pomodoro, media).
List widgets are vertical, so they get taller sizes, not 2x1 or 3x1. A calendar
needs the width of a week, so it never goes below 3 columns except 1x1.
