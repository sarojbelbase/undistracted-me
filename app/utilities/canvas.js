/**
 * HiDPI canvas helpers.
 *
 * Everything the extension draws on screen today is DOM/CSS/SVG, which the
 * browser re-rasterizes automatically at any display scale. Any future
 * <canvas> (a chart, a custom clock face, an animated orb) will instead render
 * blurry at Windows 125/150/175% scaling unless its backing store is sized to
 * the device pixel ratio. These helpers make "sharp by default" the path of
 * least resistance. See .docs/dpi-scaling.md for the full picture.
 */

/**
 * Current device pixel ratio (OS display scaling × browser zoom), or 1 when
 * unavailable (Node, the service worker, tests).
 */
export const getDevicePixelRatio = () => {
  const dpr = globalThis.devicePixelRatio;
  return typeof dpr === "number" && dpr > 0 ? dpr : 1;
};

/**
 * Size a <canvas> backing store to its CSS size × devicePixelRatio and scale
 * the 2D context so drawing code uses CSS pixel coordinates. Call this on mount
 * and again whenever the canvas is resized or the DPR changes (window dragged
 * between monitors of different scaling).
 *
 * @param {HTMLCanvasElement} canvas
 * @param {number} cssWidth   CSS pixel width of the canvas box
 * @param {number} cssHeight  CSS pixel height of the canvas box
 * @returns {{ ctx: CanvasRenderingContext2D | null, dpr: number, width: number, height: number }}
 */
export const setupHiDpiCanvas = (canvas, cssWidth, cssHeight) => {
  const dpr = getDevicePixelRatio();
  const width = Math.max(1, Math.round(cssWidth * dpr));
  const height = Math.max(1, Math.round(cssHeight * dpr));

  // Only resize when needed: assigning width/height clears the canvas.
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext("2d");
  if (ctx) {
    // setTransform (absolute), not scale (relative): repeated setups must never
    // stack the DPR factor when the same canvas is re-setup after a DPR change.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  return { ctx, dpr, width, height };
};
