/**
 * An in-memory `chrome` for tests that load the real service worker (app/bg.js).
 *
 * `loadWorker()` imports bg.js fresh, so each call behaves like the browser
 * starting the worker again: module state is gone, the storage is not.
 */
import { vi } from 'vitest';

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function createEvent() {
  const listeners = [];
  return {
    addListener: (fn) => listeners.push(fn),
    removeListener: (fn) => {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    },
    hasListener: (fn) => listeners.includes(fn),
    dispatch: (...args) => listeners.map((fn) => fn(...args)),
    reset: () => listeners.splice(0),
  };
}

/** Return the value through a callback when one is given, else as a promise. */
const reply = (value, cb) => {
  if (typeof cb === 'function') {
    queueMicrotask(() => cb(value));
    return undefined;
  }
  return Promise.resolve(value);
};

function createArea(data, onChanged, name) {
  const read = (keys) => {
    if (keys == null) return clone(data);
    if (typeof keys === 'string') keys = [keys];
    if (Array.isArray(keys)) {
      return Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, clone(data[k])]));
    }
    return Object.fromEntries(Object.entries(keys).map(([k, d]) => [k, k in data ? clone(data[k]) : d]));
  };
  const change = (changes) => {
    if (Object.keys(changes).length) queueMicrotask(() => onChanged.dispatch(changes, name));
  };
  return {
    get: vi.fn((keys, cb) => reply(read(keys), cb)),
    set: vi.fn((items, cb) => {
      const changes = {};
      for (const [k, v] of Object.entries(items)) {
        if (JSON.stringify(data[k]) === JSON.stringify(v)) continue;
        changes[k] = { oldValue: clone(data[k]), newValue: clone(v) };
        data[k] = clone(v);
      }
      change(changes);
      return reply(undefined, cb);
    }),
    remove: vi.fn((keys, cb) => {
      const changes = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        if (!(k in data)) continue;
        changes[k] = { oldValue: clone(data[k]) };
        delete data[k];
      }
      change(changes);
      return reply(undefined, cb);
    }),
    data,
  };
}

/**
 * @param {{ local?: object, session?: object, tabs?: object[], alarms?: object[] }} [seed]
 */
export function createChromeMock(seed = {}) {
  const onChanged = createEvent();
  const local = createArea(clone(seed.local ?? {}), onChanged, 'local');
  const session = createArea(clone(seed.session ?? {}), onChanged, 'session');

  const alarms = new Map((seed.alarms ?? []).map((a) => [a.name, { ...a }]));
  let tabs = seed.tabs ?? [];
  let rules = [];
  const notifications = [];
  const openedTabs = [];
  const sent = [];

  const chrome = {
    storage: { local, session, onChanged },
    alarms: {
      create: vi.fn((name, info = {}) => {
        const scheduledTime = info.when
          ?? Date.now() + (info.delayInMinutes ?? info.periodInMinutes ?? 0) * 60_000;
        alarms.set(name, { name, scheduledTime, periodInMinutes: info.periodInMinutes });
      }),
      get: vi.fn((name, cb) => reply(clone(alarms.get(name)), cb)),
      getAll: vi.fn((cb) => reply(clone([...alarms.values()]), cb)),
      clear: vi.fn((name, cb) => reply(alarms.delete(name), cb)),
      onAlarm: createEvent(),
    },
    notifications: {
      create: vi.fn((id, options, cb) => {
        notifications.push({ id, ...options });
        return reply(id, cb);
      }),
      clear: vi.fn((id, cb) => reply(true, cb)),
      onClicked: createEvent(),
      onButtonClicked: createEvent(),
      onClosed: createEvent(),
    },
    runtime: {
      id: 'test-ext',
      getURL: (path) => `chrome-extension://test-ext/${String(path).replace(/^\//, '')}`,
      getManifest: () => ({ version: '5.3.0', content_scripts: [] }),
      sendMessage: vi.fn((message) => {
        sent.push(message);
        return Promise.resolve();
      }),
      setUninstallURL: vi.fn(() => Promise.resolve()),
      onMessage: createEvent(),
      onMessageExternal: createEvent(),
      onInstalled: createEvent(),
      onStartup: createEvent(),
    },
    tabs: {
      query: vi.fn((_query, cb) => reply(clone(tabs), cb)),
      get: vi.fn((id, cb) => reply(clone(tabs.find((t) => t.id === id)), cb)),
      create: vi.fn((props, cb) => {
        const tab = { id: 1000 + openedTabs.length, ...props };
        openedTabs.push(tab);
        return reply(tab, cb);
      }),
      update: vi.fn(() => Promise.resolve()),
      remove: vi.fn(() => Promise.resolve()),
      sendMessage: vi.fn(() => Promise.reject(new Error('no content script'))),
      group: vi.fn(() => Promise.resolve(1)),
      onUpdated: createEvent(),
      onActivated: createEvent(),
      onRemoved: createEvent(),
      onCreated: createEvent(),
    },
    tabGroups: { update: vi.fn(() => Promise.resolve()) },
    windows: {
      WINDOW_ID_NONE: -1,
      getLastFocused: vi.fn((cb) => reply({ id: 1, focused: true }, cb)),
      onFocusChanged: createEvent(),
    },
    idle: {
      queryState: vi.fn((_seconds, cb) => reply('active', cb)),
      onStateChanged: createEvent(),
    },
    declarativeNetRequest: {
      getDynamicRules: vi.fn(() => Promise.resolve(clone(rules))),
      updateDynamicRules: vi.fn(({ removeRuleIds = [], addRules = [] }) => {
        rules = rules.filter((r) => !removeRuleIds.includes(r.id));
        for (const rule of addRules) {
          if (rules.some((r) => r.id === rule.id)) return Promise.reject(new Error(`duplicate id ${rule.id}`));
          rules.push(clone(rule));
        }
        return Promise.resolve();
      }),
    },
    contextMenus: {
      create: vi.fn(),
      update: vi.fn(),
      removeAll: vi.fn((cb) => reply(undefined, cb)),
      onClicked: createEvent(),
    },
    scripting: { executeScript: vi.fn(() => Promise.resolve()) },
    topSites: { get: vi.fn(() => Promise.resolve([])) },
  };

  return {
    chrome,
    local: local.data,
    session: session.data,
    notifications,
    openedTabs,
    sent,
    alarms,
    rules: () => rules,
    setTabs: (next) => { tabs = next; },
    /** Deliver an alarm event, as the browser would when it goes off. */
    fireAlarm: (name, extra = {}) => {
      const alarm = alarms.get(name) ?? { name, scheduledTime: Date.now() };
      if (!alarm.periodInMinutes) alarms.delete(name);
      chrome.alarms.onAlarm.dispatch({ ...alarm, scheduledTime: Date.now(), ...extra });
    },
    /** Deliver a runtime message and resolve with the response, if any. */
    message: (msg, sender = { id: 'test-ext' }) =>
      new Promise((resolve) => {
        const results = chrome.runtime.onMessage.dispatch(msg, sender, resolve);
        if (!results.includes(true)) resolve(undefined);
      }),
  };
}

/** Let pending promise chains and storage events run. */
export async function settle(rounds = 12) {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/** Forget every listener: what happens to them when the worker is stopped. */
function dropListeners(node, seen = new Set()) {
  for (const value of Object.values(node)) {
    if (!value || typeof value !== 'object' || seen.has(value)) continue;
    seen.add(value);
    if (typeof value.reset === 'function' && typeof value.dispatch === 'function') value.reset();
    else dropListeners(value, seen);
  }
}

/** Start the service worker against `mock`, as the browser does. */
export async function loadWorker(mock) {
  dropListeners(mock.chrome);
  vi.resetModules();
  vi.stubGlobal('chrome', mock.chrome);
  // Tests never reach the network.
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network is off in tests'))));
  await import('../../../app/bg.js');
  await settle();
  return mock;
}
