/** Devices and a Drive in memory, for running whole sync rounds. */
import { APP_SETTINGS_DEFAULTS } from '../../../app/constants/defaults';
import { runCycle } from '../../../app/sync/cycle';

export function fakeDrive() {
  const files = new Map(); // id -> { name, text, md5, at }
  let n = 0;
  const drive = {
    files,
    clock: () => 0,
    fail: () => false,
    reads: 0,
    writes: 0,
  };
  const guard = (what) => {
    if (drive.fail(what)) throw Object.assign(new Error('offline'), { code: 'offline' });
  };
  const save = (id, name, text) => {
    files.set(id, { name, text, md5: `m${(n += 1)}`, at: drive.clock() });
    drive.writes += 1;
    return { id, md5: files.get(id).md5 };
  };
  drive.port = {
    async list() {
      guard('list');
      return [...files].map(([id, { name, md5, at }]) => ({ id, name, md5, at }));
    },
    async read(id) {
      guard('read');
      drive.reads += 1;
      return files.get(id)?.text ?? null;
    },
    async create(name, text) {
      guard('create');
      return save(`f${(n += 1)}`, name, text);
    },
    async update(id, text) {
      guard('update');
      return files.has(id) ? save(id, files.get(id).name, text) : null;
    },
    async remove(id) {
      files.delete(id);
    },
  };
  return drive;
}

let ids = 0;

export function device(drive, clock, { ls = {}, cl = {}, profile = null } = {}) {
  const self = {
    ls: { ...ls },
    cl: structuredClone(cl),
    profile,
    record: null,
    points: [],
    skew: 0,
    beforeRead: null,
  };
  const ports = {
    drive: drive.port,
    now: () => clock.now + self.skew,
    newId: () => `d${(ids += 1).toString(36)}`,
    load: async () => structuredClone(self.record),
    save: async (record) => { self.record = structuredClone(record); },
    flush: async () => {},
    read: async () => {
      self.beforeRead?.();
      return structuredClone({ ls: self.ls, cl: self.cl, profile: self.profile, guessed: self.guessed });
    },
    write: async (changes) => {
      for (const [key, value] of Object.entries(changes.ls)) {
        if (value === null) delete self.ls[key];
        else self.ls[key] = value;
      }
      Object.assign(self.cl, structuredClone(changes.cl));
      if (changes.profile) self.profile = changes.profile;
    },
    keepPoint: async (snapshot, reason) => { self.points.push({ snapshot, reason }); },
  };
  self.sync = () => runCycle(ports);
  self.json = (key) => JSON.parse(self.ls[key] ?? 'null');
  self.setSetting = (field, value) => {
    const all = self.json('undistracted_settings') ?? { state: {}, version: 4 };
    self.ls.undistracted_settings = JSON.stringify({ ...all, state: { ...all.state, [field]: value } });
  };
  self.setting = (field) => self.json('undistracted_settings')?.state?.[field];
  self.notes = () => self.json('widget_instances')?.state?.widgetSettings?.notes?.notes ?? [];
  self.setNotes = (notes) => {
    const all = self.json('widget_instances') ?? { state: { instances: [{ id: 'notes', type: 'notes' }], widgetSettings: {} } };
    all.state.widgetSettings.notes = { ...all.state.widgetSettings.notes, notes };
    self.ls.widget_instances = JSON.stringify(all);
  };
  self.write = (id, text) => {
    const rest = self.notes();
    const note = { id, text, updatedAt: clock.now };
    self.setNotes(rest.some((x) => x.id === id) ? rest.map((x) => (x.id === id ? note : x)) : [...rest, note]);
  };
  return self;
}

/** What a user would see, without what stays on the device. */
export function visible(self) {
  const { notes, instances, ws } = (() => {
    const state = self.json('widget_instances')?.state ?? {};
    const own = Object.fromEntries(Object.entries(state.widgetSettings ?? {}).map(([id, { idx: _i, ...rest }]) => [id, rest]));
    return { notes: self.notes(), instances: state.instances ?? [], ws: own };
  })();
  const state = self.json('undistracted_settings')?.state ?? {};
  return {
    // A default nobody chose is not stored for others: the app fills it in.
    settings: {
      ...APP_SETTINGS_DEFAULTS,
      ...state,
      focusPanels: { ...APP_SETTINGS_DEFAULTS.focusPanels, ...state.focusPanels },
    },
    tasks: self.json('local_tasks') ?? [],
    pocket: self.cl['pocket:items'] ?? [],
    layout: self.json('widget_grid_layouts') ?? {},
    notes, instances, ws,
  };
}
