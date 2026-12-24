/**
 * What is in a profile, for its card in Settings: the look of its new tab, where
 * its widgets are and how much it holds.
 *
 * The profile in use is read from live storage, the others from the copy that
 * was parked when you left them (profiles/workspace.js). Only things that are
 * whole on this device are counted: tasks and events may also live at Google.
 */
import { useEffect, useState } from 'react';
import { APP_SETTINGS_DEFAULTS } from '../../constants/defaults';
import { STORAGE_KEYS } from '../../constants/storageKeys';
import { rawLocal } from '../../profiles/fence';
import { parkedKey } from '../../profiles/keys';
import { kvGet } from '../../profiles/kv';
import { defaultWidgetInstances } from '../../store/seedWidgetInstances';
import { useSyncStore } from '../../sync/useSyncStore';
import { cleanLook } from '../../theme/look';
import { computeAutoMode } from '../../utilities/sunTime';
import { WIDGET_REGISTRY } from '../../widgets';
import { packLayout, resolveFreeLayout } from '../../widgets/freeLayout';
import { BP_COLS, applySize } from '../../widgets/sizeScale';

const POCKET = 'pocket:items';
const REGISTRY = Object.fromEntries(WIDGET_REGISTRY.map((w) => [w.type, w]));

const parse = (raw) => {
  try {
    return JSON.parse(raw) ?? null;
  } catch {
    return null;
  }
};
const list = (value) => (Array.isArray(value) ? value : []);

/** The widgets where the grid puts them on a wide window (see WidgetGrid.jsx). */
export function mapWidgets(instances, layouts) {
  const saved = new Map(list(layouts?.lg).map((item) => [item.i, item]));
  const items = instances.flatMap(({ id, type }) => {
    const config = REGISTRY[type];
    if (!config) return [];
    const { x = 0, y = Infinity, w, h } = config;
    const place = saved.get(id) ?? { i: id, x, y: saved.size ? Infinity : y, w, h };
    return [config.size?.allowed ? applySize(place, 'lg', config.size) : place];
  });
  const placed = resolveFreeLayout(items, BP_COLS.lg, { maxRows: Infinity });
  const types = new Map(instances.map(({ id, type }) => [id, type]));
  return (saved.size ? placed : packLayout(placed, BP_COLS.lg))
    .map(({ i, x, y, w, h }) => ({ id: i, type: types.get(i), icon: REGISTRY[types.get(i)].icon, x, y, w, h }));
}

/**
 * @param {(key: string) => string | null} get a localStorage value of that profile
 * @param {Object[]} pocket its Pocket items
 */
export function describe(get, pocket) {
  const settings = { ...APP_SETTINGS_DEFAULTS, ...cleanLook(parse(get('undistracted_settings'))?.state) };
  const stored = parse(get('widget_instances'))?.state;
  const instances = list(stored?.instances).filter((w) => REGISTRY[w?.type]);
  const widgets = instances.length ? instances : defaultWidgetInstances();
  const notes = Object.values(stored?.widgetSettings ?? {})
    .flatMap((own) => list(own?.notes))
    .filter((note) => note?.text?.trim?.());
  return {
    look: {
      isDark: (settings.mode === 'auto' ? computeAutoMode() : settings.mode) === 'dark',
      accent: settings.accent,
      cardStyle: settings.cardStyle,
      palette: settings.palette,
      retroAccent: settings.retroAccent,
      canvasBg: settings.canvasBg,
    },
    map: mapWidgets(widgets, parse(get(STORAGE_KEYS.WIDGET_LAYOUT)))
      .map((widget) => ({ ...widget, color: stored?.widgetSettings?.[widget.id]?.retroColor })),
    widgets: widgets.length,
    notes: notes.length,
    pocket: list(pocket).filter((item) => item && !item.deletedAt).length,
    syncedAt: Number(get('um_sync_at')) || null,
  };
}

/** @returns {Promise<Object>} by profile id */
export async function readInside(profiles, activeId) {
  const others = profiles.filter((p) => p.id !== activeId);
  const kept = await kvGet([POCKET, ...others.map((p) => parkedKey(p.id))]);
  return Object.fromEntries(profiles.map(({ id }) => {
    if (id === activeId) return [id, describe(rawLocal.get, kept[POCKET])];
    const parked = kept[parkedKey(id)];
    return [id, describe((key) => parked?.ls?.[key] ?? null, parked?.cl?.[POCKET])];
  }));
}

const NOTHING = Object.freeze({});

/** The same, read again after a sync has brought something new. */
export function useInside(profiles, activeId) {
  const [inside, setInside] = useState(NOTHING);
  const syncedAt = useSyncStore((s) => s.lastAt);
  useEffect(() => {
    let open = true;
    readInside(profiles, activeId).then(
      (found) => { if (open) setInside(found); },
      (err) => console.error('[profiles] could not read what is inside:', err),
    );
    return () => { open = false; };
  }, [profiles, activeId, syncedAt]);
  return inside;
}
