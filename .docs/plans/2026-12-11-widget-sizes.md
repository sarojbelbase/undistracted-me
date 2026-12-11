# Widget sizes: content spec

Status: source of truth for what every widget shows at every size. Sizes are
cells (cols x rows). A cell is 4 grid columns by 5 rows and is **square** at
every breakpoint (the grid computes its row height from the column width). At
lg one cell is about 120 px. So 1x1 is a square tile, 2x1 a wide strip, 2x2 the
standard card.

## Rules for every widget

1. **Default size is the hero size.** Design and tune it first. It must look
   tight, with no clipped text, no dead space, and the information a person
   opens the widget for. Smaller sizes are reductions of it.
2. **Allowed sizes are an explicit list** in `config.js` (`size.allowed`). The
   resize handle snaps to the nearest allowed size. A 1x1-default widget never
   grows past its list.
3. **Every size has a populated face and an empty face.** Empty faces are one
   short line plus one clear action ("Add a task"), never the full empty-state
   illustration at a size that cannot hold it. At 1x1 the empty face is a single
   glyph plus a verb.
4. **Nothing clips.** Text truncates with an ellipsis on one line, or clamps to
   a fixed line count. Lists show whole rows only: compute how many rows fit and
   show exactly that many (plus "+N more" where it fits).
5. Type and spacing scale with the card via container units (`cqw`, `cqh`,
   `cqmin`) or whole-row counts, not `vw` or fixed px that assume a size.
6. Theme tokens only (`var(--w-*)`, `var(--card-*)`), all three card styles
   (paper, glass, comic), light and dark.
7. 1x1 is a glance tile: one headline value, one short label, optional one
   line of context. Tap opens the full view or settings.

Tiers from `useWidgetSize()`: xs 1x1, s 2x1 or 1x2, m 2x2, l 3x2 / 2x3 / 3x3,
xl larger. Branch on `cols` and `rows` too, not only `tier`.

## Per widget

Format: default; allowed. Then populated, then empty.

### clock
default 2x2; allowed 1x1, 2x1, 2x2, 3x2.
- 1x1: time only (HH:MM, period under it for 12h). Empty: n/a (always has data).
- 2x1: time left, short date and greeting right.
- 2x2: time, greeting, up to 2 extra zones.
- 3x2: time left, zones listed right (up to 4 rows).

### dateToday
default 2x2; allowed 1x1, 2x1, 2x2.
- 1x1: day number, weekday abbreviation. 2x1: day number, weekday, month. 2x2:
  weekday, month, large day number, year line.

### progress
default 2x2; allowed 1x1, 2x1, 2x2, 3x2.
- 1x1: ring with percent. 2x1: label, percent, bar. 2x2: dot grid (today).
  3x2: day, week, month, year bars.

### countdown
default 2x2; allowed 1x1, 2x1, 2x2.
- 1x1: big number or short phrase, title under it (2 lines max). 2x1: title and
  phrase side by side. 2x2: today's face. Empty: "No countdown" + add.

### events
default 3x2; allowed 1x1, 2x1, 2x2, 3x2, 3x3.
- 1x1: next start time, event title. 2x1: next event row. 2x2: header, 2 rows.
  3x2: header, 3 rows. 3x3: header, 5 rows, "View all".
- Empty: "Nothing planned today" + New event.

### calendar
default 3x2; allowed 1x1, 2x1, 2x2, 3x2, 3x3.
- 1x1: today's date number and month. 2x1: one week. 2x2: two weeks. 3x2: two
  weeks. 3x3: four weeks. Always whole weeks.

### weather
default 2x2; allowed 1x1, 2x1, 2x2, 3x2.
- 1x1: icon, temperature. 2x1: icon, temperature, condition, city. 2x2: today.
  3x2: today plus feels like, forecast line, sunrise and sunset.
- Empty/denied: "Set a location" + action. Loading: skeleton at the same size.

### pomodoro
default 2x2; allowed 1x1, 2x1, 2x2.
- 1x1: pick phase shows one "25 min" start button; running shows time. 2x1:
  time and play. 2x2: today's face.

### notes
default 2x2; allowed 1x1, 2x1, 2x2, 3x2, 3x3.
- 1x1 and 2x1: read-only preview (title, clamped body), tap opens full screen.
  2x2 and up: editor. Empty: "New note…" placeholder in the editor, "Empty
  note" in the preview.

### bookmark
default 1x1; allowed 1x1, 2x1, 2x2.
- 1x1: one link tile (original look). 2x1: 2 links. 2x2: 4 links. Add tile fills
  the first free slot. Empty: a plus.

### quickAccess
default 3x1; allowed 1x1, 2x1, 3x1, 3x2.
- 1x1: 2x2 favicon grid. 2x1: 4 icons. 3x1: 6 with labels. 3x2: 12 with labels.
  Extension only.

### media
default 2x2; allowed 1x1, 2x1, 2x2, 3x2.
- 1x1: play or pause on the art. 2x1: art thumbnail, title, play. 2x2: art,
  title, artist, controls. 3x2: art left, title, artist, controls right.
- Empty: "Nothing playing" + connect action.

### stock
default 2x2; allowed 1x1, 2x1, 2x2, 3x2.
- Single symbol: 1x1 symbol, price, percent. 2x1 adds sparkline. 2x2 today
  (price, change, O/H/L, sparkline). 3x2 chart larger.
- Watchlist (2-3 symbols): 1x1 first symbol only. 2x1 two rows, no header. 2x2
  header and 3 rows (symbol, price, percent, sparkline). 3x2 same with larger
  sparklines. Show every configured symbol that fits, never clip a row.
- Empty: "Add a symbol".

### occasions
default 2x2; allowed 1x1, 2x1, 2x2, 3x2.
- 1x1: days to next, name. 2x1: hero row. 2x2: header, 3 rows. 3x2: header, 4
  rows. Empty: "No occasions" + Add.

### dailys
default 3x2; allowed 1x1, 2x1, 2x2, 3x2.
- Text scales to fill the card, never overflows. 1x1 short quote only, clamped.
  Footer (badge, author, nav) appears from 2x2 up.

### rss
default 2x2; allowed 1x1, 2x1, 2x2, 3x2, 2x3.
- 1x1: headline count, latest title. 2x1: one headline with source. 2x2: today
  (spotlight or digest). 2x3: digest 5 rows. 3x2: spotlight wide or digest 3.
- Empty: "Add a feed".

### expense
default 2x2; allowed 1x1, 2x1, 2x2, 3x2.
- 1x1: total and period. 2x1: total, bar. 2x2: today. 3x2: today, wider budget
  row. Empty: "Log your first expense".

### pocket
default 2x2; allowed 1x1, 2x1, 2x2, 3x2, 2x3.
- 1x1: saved count. 2x1: latest save. 2x2: header, 3 rows. 2x3: 5 rows. 3x2:
  header, 3 rows. Empty: "Paste to save".

### tasks
default 2x2; allowed 1x1, 2x1, 2x2, 2x3, 3x3.
- 1x1: pending count, next task title. 2x1: next task with checkbox. 2x2:
  header, 3 rows incl. completed tail. 2x3: 6 rows. 3x3: 8 rows.
- Empty: "No tasks" + Add task.

### watcher
default 2x2; allowed 1x1, 2x1, 2x2, 2x3.
- 1x1: changed count or watching count. 2x1: latest row. 2x2: header, 3 rows.
  2x3: 5 rows. Empty: "Watch a page".

### subscriptions
default 2x2; allowed 1x1, 2x1, 2x2, 2x3.
- 1x1: days to next renewal, name and amount. 2x1: next renewal row. 2x2:
  header, 3 rows, monthly total. 2x3: 5 rows. Empty: "Add a subscription".
