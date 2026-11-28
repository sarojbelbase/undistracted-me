/**
 * Widget visibility bookkeeping for per-profile inclusion lists (P2-05).
 *
 * Model (overlay, do not mutate):
 *   - Widget instances are global and shared across profiles
 *     (`app/store/useWidgetInstancesStore.js`): `instances = [{ id, type }]`.
 *   - A profile controls which instances it shows via `widgets.visible`: either
 *     the string `'all'` (show everything) or a string[] of instance ids to
 *     show. See `resolveVisible` / `hasWidgetOverrides` in
 *     `app/profiles/layoutOverlay.js` and `normalizeWidgets` in
 *     `app/profiles/schema.js`.
 *
 * Inclusion-list bookkeeping (the rule this module enforces):
 *   - `'all'` means "show every current instance". When the user hides ONE
 *     instance while a profile is still `'all'`, we MATERIALIZE the list: set
 *     `visible` to the full current id list minus the hidden id. Materializing
 *     makes the override explicit so a future instance is not silently hidden.
 *   - When `visible` is already an array, we add or remove the single id and
 *     never invent ids the instance list does not contain.
 *   - The Default profile is the global "All profiles" case: it stays `'all'`
 *     unless the user explicitly restricts it (unchecking it in the "Show in
 *     profiles" checklist, or scoping a catalog add to "This profile").
 *   - No-op edits keep the same `visible` reference so callers can diff by
 *     identity and skip writing unchanged profiles (see
 *     `scopeInstanceToActiveProfile`).
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs.
 *
 * @since 4.10.0
 */

/** True when `visible` means "show everything" (`'all'`, `null` or non-array). */
function isAll(visible) {
  return visible == null || visible === 'all' || !Array.isArray(visible);
}

/**
 * Whether a single instance id is visible under a profile's `widgets`.
 *
 * @param {string} instanceId Instance id to test.
 * @param {Object|null|undefined} profileWidgets `ProfileDef.widgets`.
 * @returns {boolean} True when the instance is shown.
 */
export function isInstanceVisibleIn(instanceId, profileWidgets) {
  const widgets =
    profileWidgets && typeof profileWidgets === 'object' ? profileWidgets : null;
  const visible = widgets ? widgets.visible : undefined;
  if (isAll(visible)) return true;
  return visible.includes(instanceId);
}

/**
 * Return a new `widgets` object with `instanceId` shown (`shown === true`) or
 * hidden (`shown === false`), materializing `'all'` into an explicit list when
 * hiding. `layouts` is carried through unchanged (this module never edits
 * geometry).
 *
 * @param {Object|null|undefined} profileWidgets `ProfileDef.widgets`.
 * @param {string} instanceId Instance id to show or hide.
 * @param {string[]} allInstanceIds Every current instance id (used to
 *   materialize `'all'` when hiding).
 * @param {boolean} shown True to show, false to hide.
 * @returns {Object} A fresh `{ visible, layouts }` object.
 */
export function setInstanceShown(profileWidgets, instanceId, allInstanceIds, shown) {
  const widgets =
    profileWidgets && typeof profileWidgets === 'object' ? profileWidgets : {};
  const visible = widgets.visible;
  const layouts =
    widgets.layouts && typeof widgets.layouts === 'object' ? widgets.layouts : {};
  const ids = Array.isArray(allInstanceIds) ? allInstanceIds : [];

  let nextVisible;
  if (shown) {
    nextVisible = isAll(visible)
      ? 'all'
      : visible.includes(instanceId)
        ? visible
        : [...visible, instanceId];
  } else {
    nextVisible = isAll(visible)
      ? ids.filter((id) => id !== instanceId)
      : visible.includes(instanceId)
        ? visible.filter((id) => id !== instanceId)
        : visible;
  }

  return { visible: nextVisible, layouts };
}

/**
 * Scope an instance to a single profile: it becomes visible ONLY in `activeId`
 * and hidden from every other profile (including Default). Returns a NEW
 * profiles array; unchanged profiles keep their original object reference so a
 * caller can diff by identity and only write the profiles that actually changed.
 *
 * @param {Array<import('./schema').ProfileDef>} profiles Profile list.
 * @param {string} instanceId Instance id to scope.
 * @param {string[]} allInstanceIds Every current instance id (for materializing
 *   `'all'` on profiles that hide the instance).
 * @param {string} activeId Id of the profile that keeps the instance.
 * @returns {Array<import('./schema').ProfileDef>} New profiles array (same
 *   reference for unchanged entries).
 */
export function scopeInstanceToActiveProfile(profiles, instanceId, allInstanceIds, activeId) {
  const list = Array.isArray(profiles) ? profiles : [];
  return list.map((p) => {
    const nextWidgets = setInstanceShown(p.widgets, instanceId, allInstanceIds, p.id === activeId);
    const prevWidgets = p.widgets && typeof p.widgets === 'object' ? p.widgets : null;
    if (nextWidgets.visible === (prevWidgets ? prevWidgets.visible : undefined)) return p;
    return { ...p, widgets: nextWidgets };
  });
}
