#!/usr/bin/env bun
// Extension devices for the Kotlin live sync test: the real app/sync, driven by JSON lines.
//
// The test sends one command per line: {"cmd", "dev", "now", ...}. While a device syncs, its
// Drive calls go back to the test as {"call", ...} and the test answers {"ok"} or {"error"},
// so JS and Kotlin devices share one Drive. Every command ends with one {"done"} line.
//
// Commands: new, clone, edit, sync, clock, dump, read, write, local.
// `read` and `write` take a storage key as the extension names it. A key with ':' is in
// extension storage and holds JSON, any other is in localStorage and holds text.

import { createInterface } from 'node:readline';
import { device } from '../../tests/unit/sync/helpers.js';
import { readLocal } from '../../app/sync/map.js';

const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const say = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
// Anything the extension logs must not break the protocol.
console.log = console.warn = console.info = console.error;

const readLine = async () => {
  const { value, done } = await lines.next();
  if (done) process.exit(0);
  return JSON.parse(value);
};

/** Answers come in the order the calls were made. */
const waiting = [];
let reading = null;
async function pump() {
  while (waiting.length) {
    const answer = await readLine();
    const { resolve, reject } = waiting.shift();
    if (answer.error) reject(Object.assign(new Error(answer.error), { code: answer.error }));
    else resolve(answer.ok ?? null);
  }
  reading = null;
}
const call = (name, args = {}) =>
  new Promise((resolve, reject) => {
    say({ call: name, ...args });
    waiting.push({ resolve, reject });
    reading ??= pump();
  });

const drive = {
  port: {
    list: () => call('list'),
    read: (id) => call('read', { id }),
    create: (name, text) => call('create', { name, text }),
    update: (id, text) => call('update', { id, text }),
    remove: (id) => call('remove', { id }),
  },
};

const clock = { now: 0 };
const devices = new Map();

// ─── Edits, made on storage the way the extension's pages make them ────────────

const LISTS = {
  ev: 'widget_events', bm: 'um_bookmarks', cd: 'countdown_events', bd: 'birthdays_manual',
  tk: 'local_tasks', rt: 'um_routines',
};
const CL_LISTS = { pi: 'pocket:items', pf: 'pocket:folders', sb: 'subscriptions:items' };
const PREFS = { pm: 'pocket:meta', sm: 'subscriptions:meta' };

const parse = (text, fallback) => (text == null ? fallback : JSON.parse(text));

function editList(self, table, widget, change) {
  if (CL_LISTS[table]) {
    const key = CL_LISTS[table];
    self.cl[key] = change(structuredClone(self.cl[key] ?? []));
  } else {
    const key = table === 'x' ? `expense_data_${widget}` : LISTS[table];
    const before = parse(self.ls[key], null);
    const after = change(structuredClone(before ?? []));
    if (before || after.length) self.ls[key] = JSON.stringify(after);
  }
}

const widgets = (self) => parse(self.ls.widget_instances, { state: { instances: [], widgetSettings: {} } });
const saveWidgets = (self, all) => { self.ls.widget_instances = JSON.stringify(all); };

const idOf = (item) => String(item.url ?? item.id);

const EDITS = {
  setting(self, { field, part, value }) {
    const all = parse(self.ls.undistracted_settings, { state: {}, version: 4 });
    all.state[field] = part ? { ...all.state[field], [part]: value } : value;
    self.ls.undistracted_settings = JSON.stringify(all);
  },
  widgetSetting(self, { widget, field, value }) {
    const all = widgets(self);
    const own = (all.state.widgetSettings ??= {});
    own[widget] = { ...own[widget], [field]: value };
    saveWidgets(self, all);
  },
  instance(self, { id, item }) {
    const all = widgets(self);
    const rest = (all.state.instances ?? []).filter((w) => w.id !== id);
    all.state.instances = item ? [...rest, item] : rest;
    saveWidgets(self, all);
  },
  layout(self, { size, value }) {
    const all = parse(self.ls.widget_grid_layouts, {});
    all[size] = value;
    self.ls.widget_grid_layouts = JSON.stringify(all);
  },
  plain(self, { key, value }) {
    self.ls[key] = value;
  },
  profile(self, { field, value }) {
    self.profile = { ...self.profile, [field]: value };
  },
  pref(self, { table, field, value }) {
    const key = PREFS[table];
    self.cl[key] = { ...self.cl[key], prefs: { ...self.cl[key]?.prefs, [field]: value } };
  },
  add(self, { table, widget, item, front }) {
    editList(self, table, widget, (items) => (front ? [item, ...items] : [...items, item]));
  },
  change(self, { table, widget, pick, patch }) {
    editList(self, table, widget, (items) => {
      const own = items.filter((item) => !item.calendarId);
      const target = own[pick % Math.max(1, own.length)];
      return items.map((item) => (item === target ? { ...item, ...patch } : item));
    });
  },
  /** @returns the id that went, if any */
  drop(self, { table, widget, pick }) {
    let gone = null;
    editList(self, table, widget, (items) => {
      if (!items.length) return items;
      const target = items[pick % items.length];
      gone = idOf(target);
      return items.filter((item) => item !== target);
    });
    return { gone };
  },
  reverse(self, { table, widget }) {
    editList(self, table, widget, (items) => items.reverse());
  },
  /** Types `add` at the end of a note, making the note when it is not there. */
  type(self, { widget, id, add }) {
    const notes = widgets(self).state.widgetSettings?.[widget]?.notes ?? [];
    const text = (notes.find((n) => n.id === id)?.text ?? '') + add;
    writeNotes(self, widget, notes.some((n) => n.id === id)
      ? notes.map((n) => (n.id === id ? { ...n, text, updatedAt: clock.now + self.skew } : n))
      : [...notes, { id, text, updatedAt: clock.now + self.skew }]);
  },
  /** @returns the text of the note that went */
  dropNote(self, { widget, pick }) {
    const notes = widgets(self).state.widgetSettings?.[widget]?.notes ?? [];
    // The extension always keeps one note: without any, a removal can not be told apart.
    if (notes.length < 2) return {};
    const target = notes[pick % notes.length];
    writeNotes(self, widget, notes.filter((n) => n !== target));
    return { text: target.text };
  },
};

function writeNotes(self, widget, notes) {
  const all = widgets(self);
  const own = (all.state.widgetSettings ??= {});
  own[widget] = { ...own[widget], notes };
  saveWidgets(self, all);
}

const apply = (self, edit) => EDITS[edit.kind](self, edit) ?? {};

// ─── Commands ─────────────────────────────────────────────────────────────────

const COMMANDS = {
  new({ dev, profile }) {
    devices.set(dev, device(drive, clock, { profile }));
  },
  /** `dev` becomes a copy of the browser `from`. */
  clone({ dev, from }) {
    const source = devices.get(from);
    const twin = device(drive, clock, { ls: source.ls, cl: source.cl, profile: structuredClone(source.profile) });
    twin.record = structuredClone(source.record);
    twin.skew = source.skew;
    devices.set(dev, twin);
  },
  clock({ dev, skew }) {
    devices.get(dev).skew = skew;
  },
  edit({ dev, edit }) {
    return apply(devices.get(dev), edit);
  },
  /** `during`: an edit made while the round reads Drive. */
  async sync({ dev, during }) {
    const self = devices.get(dev);
    let made = {};
    if (during) self.beforeRead = () => { self.beforeRead = null; made = apply(self, during); };
    let error;
    let result;
    try {
      result = await self.sync();
    } catch (e) {
      error = e.code ?? `${e.stack ?? e}`;
    }
    self.beforeRead = null;
    return { error, result, made, joined: !!self.record?.joined, device: self.record?.device };
  },
  read({ dev, key }) {
    const self = devices.get(dev);
    return { value: (key.includes(':') ? self.cl : self.ls)[key] ?? null };
  },
  /** A null `value` removes the key. */
  write({ dev, key, value }) {
    const self = devices.get(dev);
    const store = key.includes(':') ? self.cl : self.ls;
    if (value === null) delete store[key];
    else store[key] = value;
  },
  dump({ dev }) {
    const self = devices.get(dev);
    return { regs: self.record?.regs ?? {}, device: self.record?.device };
  },
  /** What the extension's own readLocal gives for its storage: `values` by register path. */
  local({ dev }) {
    const self = devices.get(dev);
    return { values: readLocal({ ls: self.ls, cl: self.cl, profile: null }).values };
  },
};

for (;;) {
  const message = await readLine();
  clock.now = message.now ?? clock.now;
  let done;
  try {
    done = (await COMMANDS[message.cmd](message)) ?? {};
  } catch (e) {
    done = { error: `${e.stack ?? e}` };
  }
  // A round that failed may still have reads under way: take their answers first.
  await reading;
  say({ done });
}
