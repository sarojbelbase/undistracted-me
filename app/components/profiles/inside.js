/**
 * What is in a profile, for its card in Settings: how much it holds and when it
 * last synced.
 *
 * The profile in use is read from live storage, the others from the copy that
 * was parked when you left them (profiles/workspace.js). Only things that are
 * whole on this device are counted: tasks and events may also live at Google.
 */
import { useEffect, useState } from 'react';
import { rawLocal } from '../../profiles/fence';
import { parkedKey } from '../../profiles/keys';
import { kvGet } from '../../profiles/kv';
import { defaultWidgetInstances } from '../../store/seedWidgetInstances';
import { useSyncStore } from '../../sync/useSyncStore';
import { WIDGET_REGISTRY } from '../../widgets';

const POCKET = 'pocket:items';
const TYPES = new Set(WIDGET_REGISTRY.map((w) => w.type));

const parse = (raw) => {
  try {
    return JSON.parse(raw) ?? null;
  } catch {
    return null;
  }
};
const list = (value) => (Array.isArray(value) ? value : []);

/**
 * @param {(key: string) => string | null} get a localStorage value of that profile
 * @param {Object[]} pocket its Pocket items
 */
export function describe(get, pocket) {
  const stored = parse(get('widget_instances'))?.state;
  const instances = list(stored?.instances).filter((w) => TYPES.has(w?.type));
  const notes = Object.values(stored?.widgetSettings ?? {})
    .flatMap((own) => list(own?.notes))
    .filter((note) => note?.text?.trim?.());
  return {
    widgets: (instances.length ? instances : defaultWidgetInstances()).length,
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
