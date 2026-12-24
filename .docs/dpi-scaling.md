# DPI & display scaling

How the extension behaves under Windows/macOS display scaling (125%, 150%, 175%
and higher), what is already handled for free and what to do before we ever draw
to an on-screen `<canvas>`.

## What is already sharp (no work needed)

The extension renders no on-screen canvas. Everything visible is DOM text, CSS
gradients and SVG, which the browser re-rasterizes to the physical pixel grid
automatically at any scale. Verified today:

- Focus Mode clock: DOM text + CSS animation
  (`app/components/FocusMode/panels/Clock.jsx`).
- Ambient canvas background: CSS radial-gradient mesh + SVG film grain
  (`app/hooks/useCanvasBg.js`); orbs are CSS.
- Stock charts: SVG sparklines (`app/widgets/stock/Widget.jsx`).
- Every real `<canvas>` is off-screen (text measuring or colour sampling), so it
  is resolution-independent: `app/hooks/useFitText.js:116`,
  `app/widgets/media/utils.js:342`, `app/utilities/favicon.js:160`,
  `app/components/FocusMode/hooks.js:185`.

The `<meta name="viewport" content="width=device-width, initial-scale=1">` in
`entries/index.html:7` pins the layout viewport and browser zoom to 1x. It does
NOT control OS scaling. Windows 125/150/175% is an OS-level setting surfaced to
the page as `window.devicePixelRatio` (1.25 / 1.5 / 1.75). No HTML meta tag
calibrates OS scaling, and none is needed.

## The one current soft spot

Photo and custom backgrounds are one `<img>` with `object-fit: cover`
(`app/components/wallpaper/Wallpaper.jsx`), scaled down once to what the screen
can show (at most 2560 px). Sharpness depends on the source file, not the browser. Verified 2026-12-10 by downloading the curated
set and reading dimensions:

| id | width | height | notes |
|---|---|---|---|
| 1 | 6900 | 4600 | comfortably ≥2x for any dashboard width |
| 16 | 4592 | 3064 | ≥2x for CSS widths up to ~2296px |
| 31 | 4717 | 2984 | ≥2x for CSS widths up to ~2358px |

All curated photos are ≥4592px wide (`media.undistracted.me/backgrounds/*.jpg`,
served from the static manifest `api/_media/media.js`). That is ≥2x for any
realistic dashboard width, so no low-res asset needs swapping today. Rule for
future photos: upload files at least 2x the widest intended CSS width.

## What to do before any on-screen canvas

A canvas backing store sized 1:1 will be blurry at 125/150/175%. Use the
provided helpers so "sharp by default" is the only path:

- `getDevicePixelRatio()` and `setupHiDpiCanvas(canvas, cssWidth, cssHeight)`
  in `app/utilities/canvas.js`.
- `useDevicePixelRatio()` in `app/hooks/useDevicePixelRatio.js`, which
  re-renders when the window moves between monitors of different scaling.

Usage:

```js
import { useEffect } from "react";
import { useDevicePixelRatio } from "../hooks/useDevicePixelRatio";
import { setupHiDpiCanvas } from "../utilities/canvas";

const dpr = useDevicePixelRatio();
useEffect(() => {
  const { ctx } = setupHiDpiCanvas(canvasRef.current, cssWidth, cssHeight);
  // draw with ctx in CSS pixel coordinates
}, [dpr, cssWidth, cssHeight]);
```

`setupHiDpiCanvas` uses `Math.round` for fractional ratios (1.25, 1.5, 1.75) and
`setTransform` (absolute) so repeated setups never stack the ratio.

## Known limits

- A `1px` border at a fractional ratio (125/150%) can land between physical
  pixels and read slightly uneven. A polish nit, not a bug.
- Chromium has a known re-scaling artifact at exactly 175% and 225% that
  softens even images and video. This is a browser bug outside our control.
