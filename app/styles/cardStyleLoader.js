/**
 * Card-style CSS loader.
 *
 * The widget styles are mutually exclusive: only one ever applies, selected by
 * `data-card-style`. `paper` (the default) stays in main.scss so the default
 * look has no flash. `glass` and `retro` are split into their own CSS chunks and
 * loaded on demand here, so a new-tab page never downloads CSS for a style it
 * isn't using. `solid` needs none: it is all variables.
 */

const LOADERS = {
  glass: () => import('./_glass.scss'),
  retro: () => import('./_retro.scss'),
};

const loaded = new Set();

/**
 * Ensure the CSS for `cardStyle` is loaded. Safe to call repeatedly: each
 * style's stylesheet is fetched at most once per session.
 */
export function loadCardStyle(cardStyle) {
  const load = LOADERS[cardStyle];
  if (load && !loaded.has(cardStyle)) {
    loaded.add(cardStyle);
    load();
  }
}
