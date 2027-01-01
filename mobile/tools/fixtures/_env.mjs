// What the extension's modules expect of a browser, kept in memory, plus a clock that
// stands still. Import this before any module of the extension.

const RealDate = Date;
let clock = 1798800000000;

export const DEFAULT_NOW = clock;

/** `Date.now()` and `new Date()` give `now` until the next call. */
export function setClock(now) {
  clock = now;
}

globalThis.Date = new Proxy(RealDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [clock], newTarget),
  apply: () => new RealDate(clock).toString(),
  get: (target, key) => (key === 'now' ? () => clock : Reflect.get(target, key)),
});

const nothing = () => {};
const listeners = () => ({ addListener: nothing, removeListener: nothing, hasListener: () => false });

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem: (k, v) => void map.set(String(k), String(v)),
    removeItem: (k) => void map.delete(String(k)),
    clear: () => map.clear(),
    key: (i) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
}

function chromeArea() {
  let data = {};
  const reply = (value, callback) => {
    callback?.(value);
    return Promise.resolve(value);
  };
  return {
    get(keys, callback) {
      if (typeof keys === 'function') return reply({ ...data }, keys);
      if (keys === null || keys === undefined) return reply({ ...data }, callback);
      const fallback = typeof keys === 'object' && !Array.isArray(keys) ? keys : {};
      const names = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
      const found = names.filter((k) => k in data).map((k) => [k, data[k]]);
      return reply({ ...fallback, ...Object.fromEntries(found) }, callback);
    },
    set(items, callback) {
      data = { ...data, ...items };
      return reply(undefined, callback);
    },
    remove(keys, callback) {
      for (const k of [keys].flat()) delete data[k];
      return reply(undefined, callback);
    },
    clear(callback) {
      data = {};
      return reply(undefined, callback);
    },
  };
}

const element = () => ({
  style: { setProperty: nothing, removeProperty: nothing },
  classList: { add: nothing, remove: nothing, toggle: nothing, contains: () => false },
  dataset: {},
  setAttribute: nothing,
  getAttribute: () => null,
  appendChild: nothing,
  append: nothing,
  remove: nothing,
  addEventListener: nothing,
  removeEventListener: nothing,
  querySelector: () => null,
  querySelectorAll: () => [],
  getContext: () => null,
});

/** A fresh, empty browser. Called before every case. */
export function resetEnv() {
  globalThis.localStorage = memoryStorage();
  globalThis.sessionStorage = memoryStorage();
  globalThis.chrome = {
    storage: { local: chromeArea(), sync: chromeArea(), session: chromeArea(), onChanged: listeners() },
    runtime: {
      id: 'fixtures',
      getURL: (p) => p,
      getManifest: () => ({ version: '0.0.0' }),
      sendMessage: () => Promise.resolve(),
      onMessage: listeners(),
    },
  };
  globalThis.document = {
    ...element(),
    documentElement: element(),
    head: element(),
    body: element(),
    createElement: element,
    getElementById: () => null,
    visibilityState: 'visible',
  };
}

resetEnv();
