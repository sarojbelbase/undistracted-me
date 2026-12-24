# Known Issues

Non-blocking, browser-level rendering quirks we've observed but chosen not to
"fix" in app code (either because the root cause is outside our control, or a
workaround would be worse than the symptom).

---

## Glass-mode flicker on window resize

**Status:** Fixed. Glass cards no longer use `backdrop-filter`.

The flicker came from a live blur on every card: Chromium blurred the page again
for each of them on every frame of a resize, and showed the wrong part for a
frame when it could not keep up. It also cost about 22 MB per tab and halved the
frame rate with something moving behind the cards.

Now one frosted copy of the background (480 px, `app/utilities/wallpaperLook.js`)
is painted by every card with `background-attachment: fixed`
(`app/components/wallpaper/glass.js`). Ten cards on a photo, 1440 x 900 at 2x:

| | Live blur | One copy |
|---|---|---|
| Card tiles | 56 MB | 21 MB |
| Shared with the GPU process | 58 MB | 24 MB |
| Skia in the tab | 13 MB | 3 MB |
| Frame with something moving behind | 33 ms | 17 ms |

That is what the paper style costs too.

What to keep in mind:

- A fixed background is placed by the window only while no ancestor has a
  `transform`, `filter` or `will-change: transform`, nor an animation that keeps
  one. With one the card shows the whole picture, small. Move cards by top and
  left (`_react-grid.scss` takes the grid library's `will-change` away).
- Menus, popups and dialogs lie on other things, so they still blur what is
  behind them, by 8 px and only while they are open (`--float-blur`).
- A picture its site does not let us read has no frosted copy. Its cards show the
  small picture of the photo list or the photo itself, under the strongest color.
