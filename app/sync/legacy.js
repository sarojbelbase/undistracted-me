/**
 * Bringing over what the previous sync (4.x) left behind.
 *
 * It kept one shared set of files that every device overwrote. They are read once
 * per device and never changed, so a device that has not updated yet keeps
 * working. Every piece keeps the time it was written, so importing on several
 * devices, in any order, gives the same result.
 */
import { mergeNote } from '../utilities/noteText';
import { isObject, legacyPath } from './map';
import { oldest } from './merge';

const FROM = 'v4';
const SHARD_FILE = /^undistracted-me-sync-v4-(settings|layout|data|focus|pocket)\.json$/;
const SINGLE_FILE = 'undistracted-me-sync.json'; // before 4.8
const NOTE_FILE = /^undistracted-me-note-(.+)\.json$/;

/** What the old sync knew on this device: its last synced state, with times. */
export const LEGACY_META_KEY = 'sync_merge_meta';

const at = (t) => oldest(FROM, Number(t) || 0);

/** A list as `{ items, deleted }`, or the older plain array. */
function asSet(value, t) {
  if (Array.isArray(value)) {
    return { items: Object.fromEntries(value.map((v, i) => [v?.id ?? v?.url ?? v?.name ?? i, { v, t }])), deleted: {} };
  }
  return { items: value?.items ?? {}, deleted: value?.deleted ?? {} };
}

/** Fields as `{ fields: { name: { v, t } } }`, an element set, or a stored state. */
function asFields(value, t) {
  const fields = value?.fields?.items ?? value?.fields;
  if (isObject(fields)) return fields;
  if (isObject(value?.state)) return Object.fromEntries(Object.entries(value.state).map(([k, v]) => [k, { v, t }]));
  return {};
}

const FOCUS_KEYS = {
  bgSource: 'fm_bg_source',
  customBgUrl: 'fm_custom_bg_url',
  orbPaletteId: 'fm_orb_palette_id',
  selectedPhotoId: 'fm_selected_photo_id',
};

/**
 * @param {Object} keys `{ key: { v, t } }` from the shared files, or the same
 *   without `v`/`t` from this device's own record
 */
export function legacyToRegs(keys) {
  const regs = {};
  const entry = (key) => {
    const raw = keys[key];
    return isObject(raw) && 'v' in raw && 't' in raw ? raw : { v: raw, t: 0 };
  };
  const addList = (name, value, t) => {
    const { items, deleted } = asSet(value, t);
    for (const [id, item] of Object.entries(items)) {
      const path = legacyPath(name, item?.v, id);
      if (path) regs[path] = [at(item.t), item.v];
    }
    for (const [id, when] of Object.entries(deleted)) {
      const path = legacyPath(name, null, id);
      if (path) regs[path] = [at(when)];
    }
  };

  const settings = entry('undistracted_settings');
  for (const [field, item] of Object.entries(asFields(settings.v, settings.t))) {
    for (const [path, value] of legacyPath.setting(field, item?.v)) regs[path] = [at(item.t), value];
  }

  const widgets = entry('widget_instances');
  const state = widgets.v?.state ?? widgets.v ?? {};
  addList('w', state.instances, widgets.t);
  const own = state.widgetSettings ?? {};
  const ownItems = own.items ?? (own.deleted ? {} : Object.fromEntries(
    Object.entries(own).map(([id, v]) => [id, { v, t: widgets.t }])));
  for (const [id, item] of Object.entries(ownItems)) {
    for (const [path, value] of legacyPath.widget(id, item?.v)) regs[path] = [at(item.t), value];
  }

  for (const [key, name] of [['widget_events', 'ev'], ['widget_bookmarks', 'bm'], ['countdown_events', 'cd']]) {
    const { v, t } = entry(key);
    addList(name, v, t);
  }

  const focus = entry('focus_mode');
  const fields = isObject(focus.v) && !focus.v.fields && !focus.v.state
    ? Object.fromEntries(Object.entries(focus.v).map(([k, v]) => [k, { v, t: focus.t }]))
    : asFields(focus.v, focus.t);
  for (const [field, item] of Object.entries(fields)) {
    if (FOCUS_KEYS[field] && typeof item?.v === 'string') regs[`k/${FOCUS_KEYS[field]}`] = [at(item.t), item.v];
  }

  const pocket = entry('pocket');
  for (const [part, name] of [['items', 'pi'], ['folders', 'pf']]) {
    for (const item of Array.isArray(pocket.v?.[part]) ? pocket.v[part] : []) {
      const path = legacyPath(name, item, item?.id);
      if (path) regs[path] = [at(item.updatedAt ?? pocket.t), item];
    }
  }
  return regs;
}

/** An old note: the last edit time was all it knew. */
export const legacyNote = (note) => {
  const t = Number(note.updatedAt) || 0;
  return [`n/notes/${encodeURIComponent(note.id)}`, [at(t), note, { [FROM]: t }]];
};

async function readJson(drive, file) {
  const text = await drive.read(file.id);
  try {
    return text == null ? null : JSON.parse(text);
  } catch {
    return null; // a broken old file has nothing to bring over
  }
}

/** Read the shared files. Throws when Drive cannot be read. */
export async function readLegacyFiles(files, drive) {
  let shards = files.filter((file) => SHARD_FILE.test(file.name));
  if (!shards.length) shards = files.filter((file) => file.name === SINGLE_FILE);
  const payloads = await Promise.all(shards.map((file) => readJson(drive, file)));
  const regs = legacyToRegs(Object.assign({}, ...payloads.map((payload) => payload?.keys ?? {})));

  const notes = files.filter((file) => NOTE_FILE.test(file.name));
  for (let i = 0; i < notes.length; i += 6) {
    const batch = await Promise.all(notes.slice(i, i + 6).map((file) => readJson(drive, file)));
    for (const note of batch) {
      if (!note?.id) continue;
      const text = note.title ? mergeNote(note.title, note.body ?? '') : (note.body ?? '');
      if (!text.trim()) continue;
      const [path, reg] = legacyNote({ id: note.id, text, updatedAt: note.updatedAt });
      regs[path] = reg;
    }
  }
  return regs;
}
