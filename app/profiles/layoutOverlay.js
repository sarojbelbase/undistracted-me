/**
 * Layout overlay: resolve a profile's widget visibility and geometry over the
 * shared instance list and the global per-breakpoint layout.
 *
 * Model (overlay, do not mutate):
 *   - Instances stay shared; a profile never copies widget content. It records
 *     only `visible` (instance ids to show, or `'all'`) and `layouts` (per
 *     instance, per breakpoint geometry).
 *   - The global layout (persisted `allLayouts` under the grid's LAYOUT_KEY) is
 *     the base, the "Default / All profiles" layout.
 *   - A profile's `widgets.layouts` overlays the global position/size for that
 *     instance only, leaving the global layout and the shared instances intact.
 *
 * Shape conventions:
 *   - Global layout (react-grid-layout `allLayouts`, from `onLayoutChange`):
 *       { [breakpoint]: [{ i, x, y, w, h }, ...] }
 *   - Profile layout (canonical, per `ProfileDef.widgets.layouts`):
 *       { [instanceId]: { [breakpoint]: { x, y, w, h } } }
 *
 * The conversion between these two shapes lives here and only here (see
 * `resolveLayouts`). Breakpoint names are taken from the input, never
 * hardcoded, so this module stays decoupled from WidgetGrid's breakpoint spec.
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs.
 *
 * @since 4.9.0
 */

/** True when `value` is a valid grid geometry `{ x, y, w, h }`. */
function isGeometry(value) {
  return (
    value != null &&
    typeof value === 'object' &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    Number.isFinite(value.w) &&
    value.w > 0 &&
    Number.isFinite(value.h) &&
    value.h > 0
  );
}

/**
 * Whether `profileWidgets` carries any visibility or layout override.
 *
 * A null/undefined `profileWidgets`, a `visible` of `'all'` and an empty
 * `layouts` object all mean "no override": the grid should behave exactly as it
 * does without profiles. Any explicit `visible` array (even empty) or any
 * non-empty `layouts` object is an override.
 *
 * @param {Object|null|undefined} profileWidgets `ProfileDef.widgets`.
 * @returns {boolean} True when the profile overrides widget visibility or geometry.
 */
export function hasWidgetOverrides(profileWidgets) {
  const widgets =
    profileWidgets && typeof profileWidgets === 'object' ? profileWidgets : null;
  if (!widgets) return false;
  if (Array.isArray(widgets.visible)) return true;
  const layouts = widgets.layouts;
  return !!layouts && typeof layouts === 'object' && Object.keys(layouts).length > 0;
}

/**
 * Resolve the ordered list of visible instances for a profile.
 *
 * When there is no profile, no `visible`, or `visible === 'all'`, every instance
 * is visible and the list preserves store order. Otherwise only the instances
 * whose id appears in `visible` are returned, still in store order, so a profile
 * filters visibility without reordering the shared instance list. Ids in
 * `visible` that do not match any instance are ignored, and ids missing from a
 * non-`'all'` `visible` are hidden.
 *
 * @param {Array<{id: string, type: string}>} instances Shared instance list.
 * @param {Object|null|undefined} profileWidgets `ProfileDef.widgets`.
 * @returns {Array<{id: string, type: string}>} Visible instances (a new array).
 */
export function resolveVisible(instances, profileWidgets) {
  const list = Array.isArray(instances) ? instances : [];
  const widgets =
    profileWidgets && typeof profileWidgets === 'object' ? profileWidgets : null;
  const visible = widgets ? widgets.visible : undefined;

  if (!widgets || visible == null || visible === 'all' || !Array.isArray(visible)) {
    return list.slice();
  }

  const wanted = new Set(visible.filter((id) => typeof id === 'string'));
  return list.filter((inst) => wanted.has(inst.id));
}

/**
 * Resolve the effective per-breakpoint layout, overlaying profile geometry on
 * the global layout and dropping hidden instances.
 *
 * Input `globalLayouts` uses react-grid-layout's `allLayouts` shape
 * (`{ [breakpoint]: [{ i, x, y, w, h }, ...] }`). The profile stores geometry as
 * `{ [instanceId]: { [breakpoint]: { x, y, w, h } } }`. This function converts
 * between the two and returns the grid shape, where each visible instance's
 * valid profile geometry takes precedence over its global geometry and hidden
 * instances are dropped entirely.
 *
 * The result keeps only breakpoints that have at least one item; an empty or
 * missing breakpoint lets the grid fall back to its per-widget config defaults,
 * matching the behaviour of a fresh install. Instances with neither profile nor
 * global geometry are omitted the same way. A profile with no overrides returns
 * the global layout untouched.
 *
 * @param {Array<{id: string, type: string}>} instances Shared instance list.
 * @param {Object} globalLayouts Global per-breakpoint layout (or `{}`).
 * @param {Object|null|undefined} profileWidgets `ProfileDef.widgets`.
 * @returns {Object} Effective `{ [breakpoint]: [{ i, x, y, w, h }, ...] }`.
 */
export function resolveLayouts(instances, globalLayouts, profileWidgets) {
  const global =
    globalLayouts && typeof globalLayouts === 'object' ? globalLayouts : {};

  // No overrides: return the global layout untouched. This fast path keeps the
  // exact existing behaviour for the Default profile and for profiles without
  // widget overrides, so returning users' saved positions are preserved.
  if (!hasWidgetOverrides(profileWidgets)) return global;

  const visible = resolveVisible(instances, profileWidgets);
  const widgets =
    profileWidgets && typeof profileWidgets === 'object' ? profileWidgets : null;
  const profileLayouts =
    widgets && widgets.layouts && typeof widgets.layouts === 'object'
      ? widgets.layouts
      : {};

  // Union of every breakpoint present in the global layout or any profile
  // geometry, so a profile can overlay a breakpoint the global layout lacks.
  const breakpoints = new Set(Object.keys(global));
  for (const id of Object.keys(profileLayouts)) {
    const perBp = profileLayouts[id];
    if (perBp && typeof perBp === 'object') {
      for (const bp of Object.keys(perBp)) breakpoints.add(bp);
    }
  }

  const result = {};
  for (const bp of breakpoints) {
    const globalItems = Array.isArray(global[bp]) ? global[bp] : [];
    const globalById = new Map(globalItems.map((item) => [item.i, item]));
    const items = [];
    for (const inst of visible) {
      const perBp = profileLayouts[inst.id];
      const geom = perBp && typeof perBp === 'object' ? perBp[bp] : undefined;
      if (isGeometry(geom)) {
        items.push({ i: inst.id, x: geom.x, y: geom.y, w: geom.w, h: geom.h });
      } else {
        const globalItem = globalById.get(inst.id);
        if (globalItem) items.push(globalItem);
      }
    }
    if (items.length) result[bp] = items;
  }
  return result;
}

/**
 * Convert a react-grid-layout `allLayouts` object into the canonical profile
 * layout shape, the exact inverse of `resolveLayouts`.
 *
 * `allLayouts` is `{ [breakpoint]: [{ i, x, y, w, h }, ...] }`. The result is
 * `{ [instanceId]: { [breakpoint]: { x, y, w, h } } }`. Storing the full
 * geometry (every visible instance, every breakpoint the grid reports) makes
 * the conversion round-trip: feeding the result back through `resolveLayouts`
 * returns the same grid items, because every visible instance now has a valid
 * profile geometry that takes precedence over the global one. Invalid or
 * non-`{i,x,y,w,h}` items are skipped, and instance ids are taken from the
 * items themselves (never the shared instance list), so this stays decoupled
 * from WidgetGrid's instance store.
 *
 * @param {Object} allLayouts Grid layout in react-grid-layout `allLayouts` shape.
 * @returns {Object} Profile layout `{ [instanceId]: { [breakpoint]: {x,y,w,h} } }`.
 * @since 4.10.0
 */
export function toProfileLayouts(allLayouts) {
  const grid = allLayouts && typeof allLayouts === 'object' ? allLayouts : {};
  const profileLayouts = {};
  for (const bp of Object.keys(grid)) {
    const items = Array.isArray(grid[bp]) ? grid[bp] : [];
    for (const item of items) {
      if (!item || typeof item !== 'object' || typeof item.i !== 'string') continue;
      if (!isGeometry(item)) continue;
      const perBp = profileLayouts[item.i] ?? (profileLayouts[item.i] = {});
      perBp[bp] = { x: item.x, y: item.y, w: item.w, h: item.h };
    }
  }
  return profileLayouts;
}
