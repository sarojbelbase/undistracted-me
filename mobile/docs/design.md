# Android design system

The extension is the source. This file copies its values for Kotlin. Paths are from the repo root. When this file and the code differ, the code wins.

Goal order: fast, low battery, then looks.

Note: `DESIGN.md` and `PRODUCT.md` at the repo root describe the landing site (Newsreader, Work Sans, pine and saffron). Do **not** use them for the app.

## 1. Sources

| What | File |
|---|---|
| Colors and card shape per style | `app/theme/profiles.js` |
| How a look is built | `app/theme/paint.js`, `app/theme/look.js` |
| Solid palettes | `app/theme/palettes.js` |
| Retro | `app/theme/retro.js`, `app/styles/_retro.scss` |
| Accents | `app/constants/accents.js` |
| Pen | `app/pen/pen.js`, `app/styles/_paper.scss`, `_paper-marks.scss`, `_pen-frames.scss` |
| Components | `app/styles/_ui.scss`, `app/components/ui/` |
| Type | `app/styles/_typography.scss`, `app/styles/widgets/` |

Defaults: style `paper`, mode `light`, accent `Cocoa`, palette `nord`, clock `24h`, calendar `gregorian`, background `solid` (plain). See `app/constants/defaults.js`.

Modes: `light`, `dark`, `auto`. Auto is by sunrise and sunset (`app/utilities/sunTime.js`, Kathmandu when there is no place), **not** by the Android system theme.

## 2. Styles

Four styles. Old stored name `comic` means `retro`. Unknown means `paper` (`cleanLook`).

| Style | Card | Radius | Border | Shadow |
|---|---|---|---|---|
| **Paper** | Solid cream or warm dark sheet. Grain tile plus a soft diagonal light. Outline drawn with a pen | 10, 9, 11, 9 (top start, top end, bottom end, bottom start) | pen line 2.5 px, replaces the 1 px border | `0 1 1.5 18%`, `0 2 5 -1 10%`, `0 12 22 -10 22%` of `#4a3a26`. Dark: 45%, 30%, 55% black |
| **Glass** | See-through white over a frosted copy of the wallpaper | 16 | 1 px white 50% (dark 16%) | inner top white line, plus `0 10 28 -10` black 20% (dark 42%) |
| **Retro** | One flat color per widget, black or white ink. No shadow, no gradient, no grain | 24 | none | none |
| **Solid** | Flat card from one of 12 palettes | 16 | 1 px | `0 1 2` black 5%. Dark none |

Paper card layers, bottom to top:
1. `--card-bg`
2. grain `public/textures/paper-light.webp` or `paper-dark.webp`, tiled at 480 x 480 css px
3. 135 degree gradient. Light: white 50% to clear at 42% to `#4a3a26` 3.5%. Dark: `#fff4de` 3.5% to clear at 42% to black 12%. Over a strong fill use white 8% in light.

Glass card layers: `--card-bg`, frosted wallpaper, 160 degree white gradient (40% light, 10% dark) to clear at 42%. Glass text weights go up: nothing below 500, display 800, heading and label 700.

Pen values: card line `rgb(59 52 45 / 70%)`, dark `rgb(236 228 212 / 52%)`. Control edges ink `#3b342d` at 78% (dark `#ece4d4` 50%). Ruled lines 42% (dark 30%). Highlighter `#ffd94a` 72% (dark `#c9962b` 42%).

Rules for marks: **yellow marker means now. Accent fill means picked.** Paper marks: today circled with a pen loop in accent, done task ticked and struck through, check box is a drawn square (radius 3), notes are ruled (`rgb(74 104 148 / 24%)`, dark `rgb(160 184 220 / 17%)`, line every 1.75 em).

## 3. Color tokens

Format `#rrggbb N%` means that color at N% alpha. In Kotlin write `Color(0xAARRGGBB)`. Names map as `--w-ink-1` to `ink1`.

### Light
| token | paper | glass | retro | solid |
|---|---|---|---|---|
| ink-1 | #111111 | #111111 | #141312 | #111111 |
| ink-2 | #222222 | #222222 | #141312 | #222222 |
| ink-3 | #3d3d3d | #3d3d3d | #38352f | #3d3d3d |
| ink-4 | #4d4d4d | #4d4d4d | #4a463f | #4d4d4d |
| ink-5 | #5a5a5a | #666666 | #5d584f | #666666 |
| ink-6 | #767676 | #8a8a8a | #6b665c | #8a8a8a |
| surface | #f5f5f5 | #f5f5f5 | #f3ede2 | #f5f5f5 |
| surface-2 | #f0f0f0 | #f0f0f0 | #efe8db | #f0f0f0 |
| surface-3 | #e8e8e8 | #e8e8e8 | #e4dbca | #e8e8e8 |
| border | #e0e0e0 | #e0e0e0 | #ddd3c1 | #e0e0e0 |
| divider | #3b342d 16% | #000000 10% | #141312 13% | #000000 10% |
| page-bg | #ede2cc | #ebebeb | #f6f0e6 | #ebebeb |
| card-bg | #fbf8f1 | #ffffff 65% | #fffcf6 | #ffffff |
| card-border | #3b342d 14% | #ffffff 50% | transparent | #000000 7% |
| input-border | #000000 14% | #ffffff 50% | #141312 42% | #000000 16% |
| panel-bg | #fffdf8 | #ffffff 70% | #f3ede2 | #f9fafb |
| modal-bg | #fbf8f1 | #ffffff 92% | #fffcf6 | #ffffff |
| float-bg | = card-bg | #ffffff 88% | = card-bg | = card-bg |
| modal scrim | #000000 28% | #000000 8% | #141312 38% | #000000 28% |

### Dark
| token | paper | glass | retro | solid |
|---|---|---|---|---|
| ink-1 | #f2f2f2 | #f2f2f2 | #ffffff | #f2f2f2 |
| ink-2 | #e0e0e0 | #e0e0e0 | #ffffff | #e0e0e0 |
| ink-3 | #c4c4c4 | #c4c4c4 | #dcd8d0 | #c4c4c4 |
| ink-4 | #a0a0a0 | #c8c8c8 | #c3beb4 | #a0a0a0 |
| ink-5 | #a6a6a6 | #c2c2c2 | #aaa499 | #888888 |
| ink-6 | #8c8c8c | #b8b8b8 | #968f84 | #6e6e6e |
| surface | #1c1c1c | #1c1c1c | #2a2825 | #1c1c1c |
| surface-2 | #252525 | #252525 | #302e2a | #252525 |
| surface-3 | #2a2a2a | #2a2a2a | #3c3934 | #2a2a2a |
| border | #333333 | #333333 | #403d37 | #333333 |
| divider | #ece4d4 14% | #ffffff 12% | #ffffff 13% | #ffffff 12% |
| page-bg | #110f0b | #141414 | #121110 | #141414 |
| card-bg | #1c1914 | #ffffff 12% | #1f1d1b | #1c1c1c |
| card-border | #ece4d4 12% | #ffffff 16% | transparent | #ffffff 6% |
| input-border | #f5efe4 16% | #ffffff 16% | #ffffff 38% | #ffffff 18% |
| panel-bg | #242118 | #ffffff 7% | #2a2825 | #252525 |
| modal-bg | #1c1914 | #1c1c1e | #1f1d1b | #1c1c1c |
| float-bg | = card-bg | #28282c 88% | = card-bg | = card-bg |
| modal scrim | #000000 50% | #000000 22% | #000000 58% | #000000 50% |

### Same in all styles
| token | light | dark |
|---|---|---|
| danger | #ef4444 | #f87171 |
| danger-bg / border | #ef4444 8% / 22% | #ef4444 9% / 22% |
| success | #22c55e | #4ade80 |
| success-bg / border | #22c55e 12% / 28% | #22c55e 12% / 28% |
| sunrise | #f59e0b | #fbbf24 |
| sunset | #8b5cf6 | #a78bfa |
| on-solid | #ffffff | #ffffff |
| favicon plate / ink | #ffffff / #55504c | same |

Focus Mode is always dark and has its own `--fm-*` set in `profiles.js`. Port it from there if Focus Mode is built.

## 4. Accents

`fg` is the text on the accent.

| name | light | light fg | dark | dark fg | shade light / dark |
|---|---|---|---|---|---|
| Matte Black | #111111 | #ffffff | #d4d4d4 | #000000 | 0.40 / 0.52 |
| Strawberry | #c6262e | #ffffff | #ff6b78 | #000000 | 0.40 / 0.40 |
| Rose | #b02e5c | #ffffff | #ff7ba5 | #000000 | 0.40 / 0.40 |
| Orange | #b54e00 | #ffffff | #ff9147 | #000000 | 0.40 / 0.40 |
| Banana | #8b6500 | #ffffff | #ffc83a | #000000 | 0.40 / 0.50 |
| Lime | #3e7a0a | #ffffff | #7ede38 | #000000 | 0.40 / 0.48 |
| Emerald | #0b7a45 | #ffffff | #3ddc84 | #000000 | 0.40 / 0.46 |
| Mint | #157a6a | #ffffff | #3dcfb8 | #000000 | 0.40 / 0.44 |
| Cyan | #0e7490 | #ffffff | #4ad5f0 | #000000 | 0.40 / 0.48 |
| Blueberry | #1868cf | #ffffff | #5aaeff | #000000 | 0.40 / 0.40 |
| Indigo | #3b4cca | #ffffff | #8a96ff | #000000 | 0.40 / 0.40 |
| Grape | #7e32b8 | #ffffff | #c08bff | #000000 | 0.40 / 0.40 |
| Cocoa (default) | #715344 | #ffffff | #d4907f | #000000 | 0.40 / 0.40 |

Shade is the share of black laid over the accent under white text (News card).

Paper and Glass use the accent. Solid uses the palette accent. In Retro `accent` is the card ink, and the chosen accent (`pick`) is used only for what is on or picked.

## 5. Solid palettes

The palette replaces: ink-1 and 2 = `ink`, ink-3 and 4 = `sub`, ink-5 and 6 = `muted`, page-bg = `ground`, card, modal, float, panel = `surface`, surface 1 and 2 = `surface2`, surface-3, border, card-border, input-border = `border`, divider = `border` 80%.

Columns: ground / surface / surface2 / border / ink / sub / muted / accent / accentFg (all `#`).

| id | light | dark |
|---|---|---|
| nord | e5e9f0 eceff4 f4f6f9 d8dee9 2e3440 3b4252 4c566a 4c6a92 ffffff | 2e3440 3b4252 434c5e 4c566a eceff4 d8dee9 a3abbd 88c0d0 2e3440 |
| carbon | e6e9ea f6f7f7 ffffff d2d7d9 222526 434a4d 626a6e 0b6f69 ffffff | 17191a 2a2f31 353b3e 454d51 e6e9ea c3c9cb 969fa3 3fd0c9 0f1f1f |
| mono | ededeb fafaf9 ffffff d6d6d3 1a1a1a 444444 696969 1f1f1f ffffff | 0a0a0a 1e1e1e 2a2a2a 3d3d3d f2f2f2 cfcfcf 9b9b9b ededed 141414 |
| catppuccin | e6e9ef eff1f5 f6f7fa ccd0da 4c4f69 5c5f77 6c6f85 8839ef ffffff | 1e1e2e 313244 45475a 585b70 cdd6f4 bac2de a6adc8 cba6f7 11111b |
| rose-pine | f2e9e1 fffaf3 faf4ed dfdad9 575279 635e85 797593 a3566c ffffff | 191724 1f1d2e 26233a 403d52 e0def4 c4c0dc 908caa ebbcba 191724 |
| dracula | f3eedb fffbeb fffdf5 dedccf 1f1f1f 3f3c30 6c664b a3144d ffffff | 191a21 282a36 343746 44475a f8f8f2 d9dae6 9fa8cc ff79c6 191a21 |
| tokyo-night | e1e2e7 eceef3 f4f5f8 c4c8da 343b58 40466a 565a6e 2a5fb8 ffffff | 1a1b26 24283b 292e42 3b4261 c0caf5 a9b1d6 8189b5 7aa2f7 1a1b26 |
| everforest | f4f0d9 fdf6e3 fffbef e0dcc7 4b5a62 5c6a72 66747c 5f7a12 ffffff | 2d353b 343f44 3d484d 475258 d3c6aa c5bba1 9da9a0 a7c080 2d353b |
| monokai | efe7e4 faf4f2 fffbfa ddd3d0 29242a 4a434c 706b6e 4d7000 ffffff | 161711 2a2b25 37382f 49483e f8f8f2 d6d6ca a59f85 a6e22e 1e1f1a |
| terminal | e3ebe0 f3f8f0 fafdf8 ccd9c8 12301b 2c4a35 52705a 0f6b2f ffffff | 050906 122018 1b2e22 2a4433 c8f5d0 9fd8ab 6fa67c 3fe06f 06110a |
| gruvbox | ebdbb2 fbf1c7 f9f5d7 d5c4a1 3c3836 504945 665c54 af3a03 ffffff | 282828 3c3836 504945 665c54 ebdbb2 d5c4a1 bdae93 fabd2f 282828 |
| solarized | eee8d5 fdf6e3 fffbf0 ddd6c1 073642 2b4c56 586e75 1f6fa8 ffffff | 002b36 073642 0b4452 2a5562 eee8d5 c9c4b2 93a1a1 2aa198 002b36 |

## 6. Retro colors

Same in light and dark (only the page and dialogs change). On a card: all ink-1 to 5 = `ink`, ink-6 = `muted`, surface = `soft`, surface-2 = `raised`, surface-3 and divider = `strong`, border = `line`, input-border = `edge`, accent = `ink`, success and danger = `ink`.

| name | fill | ink | muted | soft | raised | strong | line | edge |
|---|---|---|---|---|---|---|---|---|
| Blush | #f2cfc9 | #141312 | #38312f | #e0c0ba | #dcbcb7 | #caada8 | #bda29d | #83716e |
| Rose | #dea2a6 | #141312 | #342a2a | #ce979a | #ca9497 | #ba888b | #ae8082 | #715556 |
| Coral | #dd785b | #141312 | #281d19 | #cd7055 | #c96e54 | #b9664e | #ad6049 | #643b2f |
| Apricot | #ea994d | #141312 | #36281b | #d98e48 | #d58c47 | #c38142 | #b7793f | #76512d |
| Mustard | #efd353 | #141312 | #37321c | #ddc44e | #d9c04d | #c8b047 | #baa543 | #827333 |
| Olive | #c4c66a | #141312 | #303020 | #b6b863 | #b2b461 | #a4a65a | #9a9b55 | #68693c |
| Sage | #b8caa5 | #141312 | #2e302a | #abbb99 | #a8b896 | #9aa98b | #919e82 | #636b59 |
| Mint | #b4d8d4 | #141312 | #2e3331 | #a7c8c4 | #a4c4c1 | #97b5b1 | #8ea9a5 | #647673 |
| Teal | #80a4aa | #141312 | #232727 | #77989e | #75969b | #6d8a8f | #668186 | #415052 |
| Lilac | #d2cbe3 | #141312 | #323033 | #c3bcd2 | #bfb9ce | #b0aabd | #a49fb1 | #736f7b |
| Plum | #a299b8 | #141312 | #282629 | #978eab | #948ca7 | #88819a | #807990 | #504b58 |
| Sand | #c4b28e | #141312 | #302c26 | #b6a584 | #b2a282 | #a49578 | #9a8c70 | #655c4b |
| Black (pick only) | #141312 | #ffffff | #d9d9d9 | #272625 | #2c2b2a | #3e3d3d | #4c4c4b | #8a8989 |
| White (pick only) | #ffffff | #141312 | #3a3938 | #ececec | #e8e7e7 | #d5d5d4 | #c7c6c6 | #8a8989 |

Per widget (the user can pick another in the widget menu, key `retroColor`):

| widget | color | widget | color |
|---|---|---|---|
| clock | mustard | weather | teal |
| dateToday | coral | quickAccess | sage |
| progress | mint | media | plum |
| countdown | rose | stock | olive |
| events | lilac | occasions | rose |
| calendar | blush | dailys | apricot |
| pomodoro | coral | rss | sand |
| notes | mustard | expense | sage |
| pocket | mint | tasks | apricot |
| watcher | lilac | subscriptions | teal |

Bookmarks get a color from their address: `sum = (sum * 31 + codePoint)` as unsigned 32 bit, index `sum % 12` in the table order. Port it exactly so colors match across devices.

Retro pictures are grayscale, contrast 1.15, multiply (screen on white ink). Media art backdrop is hidden. Big figures use letter spacing -0.045 em.

## 7. Fonts

| Font | Use | Weights | In repo | Licence |
|---|---|---|---|---|
| **Google Sans** | all UI | 400, 500, 700 (600 and 800 are asked for, see below) | not in repo, loaded from Google Fonts (`app/utilities/loadFontCss.js`) | OFL 1.1 in `google/fonts` `ofl/googlesans` (checked 2027-01-01) |
| **League Gothic** | condensed headlines and long text in small tiles | 400 | `public/fonts/league-gothic-*.woff2` | OFL 1.1, `public/fonts/OFL.txt` |
| **Hind** | Devanagari fallback for League Gothic | 600, 700 | `public/fonts/hind-*.woff2` | OFL 1.1 |
| **Source Serif 4** | notes and Pocket prose | 400 plus italic (variable) | `public/fonts/source-serif-4-*.woff2` | OFL 1.1, reserved name "Source" |
| system mono | code, shortcuts | 400 | none | system |

- Android cannot load woff2. Take TTF files from `github.com/google/fonts/tree/main/ofl/<name>` into `res/font/`.
- `loadFontCss.js` says Google Sans is not OFL. That comment is old. Keep the OFL text in the app's licences screen for all fonts.
- Google Sans has weights 400 to 700. It covers Devanagari. Map CSS 600 to `FontWeight.SemiBold` with the variable font (API 26+). CSS 800 renders as 700 on web too.
- Subset or use static instances to keep the APK small. Source Serif 4 has a reserved name: a changed copy must be renamed.
- Numbers that change use tabular figures: `fontFeatureSettings = "tnum"`.
- `public/licenses/looseleaf.txt` (MIT) must ship if the pen code is ported.

## 8. Type scale

1 rem = 16 sp. Line heights are multiples.

| style | size sp | weight | line | tracking | color |
|---|---|---|---|---|---|
| display | per widget | 700 | 1.0 | -0.025 em | ink-2 |
| heading | 18 | 600 | 1.5 | 0 | ink-1 |
| titleSoft / titleBold | 16 | 600 / 700 | 1.5 | 0 | ink-5 / accent |
| subSoft / subBold | 14 | 600 / 700 | 1.4 | 0 | ink-5 / accent |
| period (AM, unit) | 20 | 600 | 1.4 | 0 | ink-5 |
| body | 14 | 400 (paper, glass 500) | 1.4 | 0 | ink-1 |
| caption | 12 | 400 | 1.35 | 0 | ink-4 |
| label | 12 | 600 | 1.35 | 0 | ink-4 |
| muted | 12 | 400, centered | 1.4 | 0 | ink-3 (paper ink-5) |
| rowTitle | 12 | 600 | 1.35 | 0 | ink-1 |
| rowMeta | 11 | 500 | 1.3 | 0 | ink-4 |
| micro | 10 | 700 | 1.2 | 0.01 em | inherit |

Face figures:

| face | size | weight |
|---|---|---|
| clock | 48 to 68, at most 31% of card width (25% with AM/PM) | 600 |
| date number | 64 to 112 | 700 |
| expense amount | 22 to 32, tracking -0.04 em | 800 |
| weather temperature | 64, tracking -0.04 em | 600 |
| weather city | 21.6 | 600 |
| glance value (1x1, 2x1) | fitted, up to 54, tracking -0.02 em, tabular | 800 |
| glance label / sub | fitted, 10 to 20 | 600 / 500 |

Tile rule (`app/components/ui/GlanceTile.jsx`): text is fitted to the tile. Nothing is cut and nothing ends in an ellipsis. Words wrap first, the value takes the rest. In Kotlin, measure once and cache.

## 9. Spacing, radius, borders, shadows

- Spacing dp: 4, 8, 12, 16, 20, 24, 32. Card padding 16 (1x1 about 8 to 14, strip 8 x 12).
- Radius dp: 8, 12, 16, 20, full. Tile 7. Button 8 (paper 7). Menu item 8. Panel 12. Widget card by style (section 2). Retro menus 10. Glass and Solid focus panels 14.
- Row height 36, expanded row 40. Tiles 20, 24, 32. Check 16 visible, 24 hit (48 dp on Android).
- Buttons: md 36 high, pad 14, 13 sp. sm 30 high, pad 10, 12 sp. Weight 600. At least 48 dp touch area. Disabled 40% alpha.
- Variants: primary (accent fill), soft (accent 14% fill, 30% border, accent text), secondary (panel-bg, card-border), ghost, danger (red outline).
- Switch 36 x 20, thumb 16, off track ink-6.
- Empty state: 48 icon circle, title 13 sp 600 ink-2, text 12 sp ink-4, max width 210, one button.
- Dividers 1 dp `divider`. Paper rules them with the pen.
- Borders: 1 dp. Retro 0.
- Modal shadow: paper `0 24 44 -16` brown 30%, glass `0 8 40` black 12%, retro `0 24 60 -20` 35%, solid `0 8 40` 14%.

## 10. Icons

Names below look like bootstrap-icons but the **shapes are "dooicons" glyphs** on a 24 x 24 grid (`app/icons/createIcon.js`). Do not pull bootstrap-icons. Convert `app/icons/components/<Name>.js` (the path strings) to VectorDrawables with a small script, only the ones used. Stroke icons keep their stroke. Custom: `PocketIcon`, `MediaIcon`, `WatcherIcon` in `app/assets/svg/`. Google and Spotify marks in `app/assets/brand/icons/`. The repo states no licence for dooicons: **confirm before release**.

Names are the component names (bootstrap style: `WalletFill` is `wallet-fill`).

| widget (title) | icon | icons inside | sizes (cols x rows, default first) |
|---|---|---|---|
| clock (Clock) | ClockFill | XLg | 2x2, 1x1, 2x1 |
| dateToday (Date) | CalendarDateFill | none | 2x2, 1x1, 2x1 |
| progress (Progress) | BarChartFill | none | 2x2, 1x1, 2x1 |
| countdown (Countdown) | HourglassSplit | ClockHistory, Pin, PinFill, PlusLg | 2x2, 1x1, 2x1 |
| events (Events) | CalendarEventFill | CalendarCheck, CameraVideoFill, GeoAlt, Clock, PeopleFill, Check2, PlusLg, Pencil, Trash3Fill, RefreshIcon, BoxArrowUpRight | 3x2, 1x1, 2x2, 3x3 |
| calendar (Calendar) | Calendar3 | ChevronLeftIcon, ChevronRightIcon | 3x2, 1x1, 3x3 |
| pomodoro (Focus timer) | StopwatchFill | PlayFill, PauseFill, ArrowCounterclockwise, ArrowLeft | 2x2, 1x1, 2x1 |
| notes (Notes) | StickyFill | TypeBold, TypeItalic, TypeUnderline, TypeStrike, TypeH1, TypeH2, TypeH3, ListUl, ListOl, ListCheck, Quote, CodeSlash, Highlighter, Link45deg | 2x2, 1x1, 3x2, 3x3 |
| weather (Weather) | CloudSunFill | SunFill, MoonStarsFill, CloudFill, CloudsFill, CloudFogFill, CloudDrizzleFill, CloudRainFill, CloudRainHeavyFill, CloudSleetFill, CloudSnowFill, CloudLightningRainFill, CloudMoonFill, SunriseFill, SunsetFill, GeoAlt, GeoAltFill, ArrowClockwise | 2x2, 1x1, 2x1 |
| bookmark (Bookmark) | BookmarkStarFill | PlusLg, RefreshIcon | 1x1, 2x1, 2x2 |
| quickAccess (Top sites) | Grid3x3GapFill | BookmarkStarFill, EyeSlashFill | 3x1, 1x1, 3x2 |
| media (Now playing) | MediaIcon | PlayFill, PauseFill, SkipStartFill, SkipEndFill, SpotifyIcon | 2x2, 1x1, 2x1 |
| stock (Stocks) | GraphUpArrow | Search, PlusLg, ArrowClockwise, PencilFill, Trash3Fill, ChevronRight | 2x2, 1x1, 2x3 |
| occasions (Special days) | BalloonFill | HeartFill, StarFill, PersonHeart, Pin, PinFill, PlusLg | 2x2, 1x1, 2x3 |
| dailys (Daily read) | ChatLeftQuoteFill | PlayFill, PauseFill | 3x2, 1x1, 2x2 |
| rss (News) | Rss | Broadcast, ChevronLeftIcon, ChevronRightIcon, RefreshIcon | 2x2, 1x1, 2x3 |
| expense (Expenses) | WalletFill | PlusLg, CashStack, CartFill, CupFill, CarFrontFill, HouseFill, HeartPulseFill, Film, GiftFill, BagFill, AirplaneFill, BriefcaseFill, LaptopFill, LightningChargeFill, ShieldFill, GridFill | 2x2, 1x1, 3x2 |
| pocket (Pocket) | PocketIcon | Globe, Link45deg, Folder2, Quote, CodeSlash, TextLeft, Copy, PlusLg | 2x2, 1x1, 2x3 |
| tasks (Tasks) | CheckCircleFill | PlusLg, ListCheck, ListNested, GoogleIcon, ArrowClockwise | 2x2, 1x1, 2x3, 3x3 |
| watcher (Page Watcher) | WatcherIcon | CaretUpFill, CaretDownFill, ExclamationTriangleFill, PlayFill, PauseFill, Globe2 | 2x2, 1x1, 2x3 |
| subscriptions (Subscriptions) | CreditCard2FrontFill | PlusLg, Search, PauseCircleFill, PlayCircleFill, PencilFill | 2x2, 1x1, 2x3 |

Proposed Android cells (not from the repo, check on devices): ext 1x1 = 2x2, 2x1 = 4x2, 2x2 = 4x3, 2x3 and 3x3 = 4x4, 3x1 = 4x1, 3x2 = 4x3. Extension cells are roughly square, launcher cells are not.

`quickAccess` and `watcher` need the extension (`outside: 'no'`). `media` and `pocket` work in part. Say so in words, never hide it. Words: "Needs the extension".

Brand colors that mean something (occasions, stocks, subscriptions, air quality) go through `mono`: in Retro they become the card ink. So always show the meaning with a sign or word too. Anniversary `#e05c8a`, special `#f59e0b`. Air quality: Good #22c55e, Moderate #eab308, Sensitive #f97316, Unhealthy #ef4444, Very Unhealthy #a855f7, Hazardous #dc2626.

## 11. Motion

| token | value | use |
|---|---|---|
| ease | cubicBezier(0.23, 1, 0.32, 1) | enter, settle |
| easeInOut | cubicBezier(0.4, 0, 0.2, 1) | move |
| easeIn | cubicBezier(0.4, 0, 1, 1) | leave |
| dur1 | 150 ms | press, color |
| dur2 | 220 ms | appear |
| dur3 | 320 ms | large surfaces |

Only alpha and transform (`graphicsLayer`). Honor "remove animations" (duration 0). No endless animation, no pulse, no polling. Check ring pops on done. Progress fills move linear.

## 12. Layout and component rules

- One dialog shape for add, edit and settings (`StepDialog`): same width (max 480), header, footer and step dots. Too much content means another step. On phones use a full width bottom sheet with the same parts.
- A hold opens widget options in the app. No always visible options button.
- Text is not selectable, except fields, the editor and things made to copy.
- A setting that another one controls is locked with a reason, not hidden.
- Dates use segmented fields, not a typed string.
- Offline: no data shows a "no internet" state. Saved data shows with a small offline mark.

## 13. Copy

- Short, plain, human. Only what is needed.
- No em-dash. No Oxford comma ("a, b and c").
- Names: Widget place, Focus timer, Special days, Daily read, Top sites, Now playing, Pocket, Page Watcher.
- Sentence case. Buttons are verbs: "Pick a city", "Try again".
- Empty state: short title, one line, one action. "No place yet" / "Pick one to see its weather" / "Pick a city".
- Errors say what to do: "No internet. Search works when you are back online."
- Keep strings in one map per feature (`strings.xml`). Copy exact words from `app/**/copy.js`.

## What Android home widgets can and cannot do

Widgets are Glance, which turns into `RemoteViews`. The launcher draws them. Our code only runs when we push an update.

**Limits**
- No custom drawing, blur, shaders, WebGL or free animation.
- Glance `Text` takes only system font families.
- Input is tap and list scroll. No text fields, drag, swipe or hold (the launcher owns hold).
- All bitmaps of one widget must stay under about 1.5 x screen pixels x 4 bytes. Big bitmaps slow every update.
- `updatePeriodMillis` is at least 30 min. Periodic WorkManager is at least 15 min.
- Rounded widget corners are system applied on Android 12+. Below, draw them in the background drawable.

| Effect | Technique | Cost and trade-off |
|---|---|---|
| Flat color card (Retro, Solid) | shape drawable, or `GlanceModifier.background(ColorProvider(day, night))` with `cornerRadius` (31+) | almost zero. Best case |
| Card shadow | drop it, or a 9-patch with the shadow baked in | small APK cost, no runtime cost. Launchers clip, so keep it inside bounds |
| Paper grain | `layer-list` with `<bitmap tileMode="repeat">` of a small tile (128 to 256 px, cut from the paper tile) | resource is loaded by the launcher, nothing sent per update. A 480 px tile is about 0.9 MB decoded, so shrink it. Clip to corners on 12+ only |
| Paper light gradient | `<gradient>` layer | near zero |
| Pen outline | **9-patch** drawn once from `pen.js` at build time, corners fixed, edges stretched. A few variants, day and night | near zero. Stretched edges look smoother than the web line. A per size bitmap is exact but costs RAM and CPU on each resize: avoid |
| Pen ticks, loops, highlighter, strikes | VectorDrawables from the paths in `_pen-frames.scss` | near zero. Fixed shape, no per seed variety |
| Strike through text | Glance `TextDecoration.LineThrough` | free, plain line |
| Glass | card color with alpha over the real wallpaper, 1 dp light border, gradient layer | **no frost possible**. Reading the wallpaper needs special access: do not. Raise alpha (light 80%, dark 60%) to keep text readable |
| Custom fonts | 1: system sans (default). 2: XML layout with `android:fontFamily="@font/..."` inside `AndroidRemoteViews` (verify on Samsung, Xiaomi and Pixel, support varies). 3: text drawn to a bitmap, only for the big figure | bitmap text breaks font scaling, needs a content description and costs memory on each update |
| Ticking clock | `TextClock` in `AndroidRemoteViews`, with time zone set for extra clocks | zero wake ups. Never redraw a clock by timer |
| Countdown, focus timer | `Chronometer` with count down | zero wake ups. One alarm at the end |
| Date change | update at midnight and on time zone or time change broadcasts | 1 wake a day |
| Progress bar, dots | `LinearProgressIndicator` or vector drawables | cheap |
| Ring, sparkline | small `ALPHA_8` or `ARGB_8888` bitmap at exact px, redraw only when data changes | keep under about 200 x 200 dp. Cache by data hash |
| Calendar grid | Glance rows and columns, or one XML layout | many views inflate slowly: keep it flat |
| Weather sky | a static gradient drawable chosen by sky kind and sun height (`weather/sky/look.js` `backdrop`), plus a vector icon | **no moving sky**. Optional few prebuilt WebP skies. Refresh with weather data only |
| Tinted icons | VectorDrawable plus `ColorFilter.tint` | near zero |
| Day and night | `ColorProvider(day, night)` and `drawable-night` follow the system | our `auto` by sun needs one inexact alarm at sunrise and sunset |
| Retro color choice, accent, palette | tint a white rounded drawable | near zero, no new resources |
| Motion | none | saves battery |

**Battery rules**
1. Push updates only when data changed. Compare a hash first.
2. No timers, no foreground service, no exact alarms for decoration.
3. One shared periodic WorkManager job for all network data, with network and battery-not-low constraints.
4. Use `SizeMode.Responsive` with a few sizes, not `Exact`.
5. Prefer resource drawables over bitmaps. Resources cost nothing to send.

The in-app Compose screens can do all effects: Canvas for the pen (port `pen.js`, same seed gives the same line), `ImageShader` for grain. Draw once and cache (`drawWithCache`). Use no live blur on things always on screen. AGSL sky is optional, API 33+, at most 30 fps and paused when hidden.
