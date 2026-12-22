/**
 * ─── Surface textures: paper fibre ──────────────────────────────────────────
 *
 * The paper grain (fibres, lit tooth and mottling) is baked into one seamless
 * 480 px bitmap tile per theme in public/textures/. Painting a plain image
 * tile costs next to no memory; the old SVG data-URIs with <filter> cost 35 to
 * 56 MB of renderer memory per Dashboard tab (perf audit F2).
 *
 * The SVG source and the generator live in scripts/paper-texture-svg.mjs and
 * scripts/make-paper-texture.mjs. Change the look there and regenerate.
 *
 *   paperTexture(dark) : { image, size } for --w-surface-texture /
 *                        --w-surface-texture-size (one layer)
 *   paperLayers(dark)  : the same tile as a `background` shorthand layer
 */

const PAPER_TILE = 480;

const paperUrl = (dark) => `url("/textures/paper-${dark ? "dark" : "light"}.webp")`;

/** Paper grain as `image 0 0 / size` layers, for a CSS `background` shorthand. */
export function paperLayers(dark) {
  return [`${paperUrl(dark)} 0 0 / ${PAPER_TILE}px ${PAPER_TILE}px`];
}

/**
 * The single paper grain used by every paper surface (cards, modals, menus,
 * inputs, buttons, chips, snackbars, canvas). Exposed as --w-surface-texture /
 * --w-surface-texture-size.
 */
export function paperTexture(dark) {
  return {
    image: paperUrl(dark),
    size: `${PAPER_TILE}px ${PAPER_TILE}px`,
  };
}
