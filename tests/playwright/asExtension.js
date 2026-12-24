/**
 * Lets the web build think it runs inside the extension: `chrome.runtime.id` is
 * set and chrome.storage is kept in memory. Pages that need the extension are
 * only a note on the website, so a spec that uses one starts with
 * `await page.addInitScript(asExtension)`.
 */
export function asExtension() {
  const area = () => {
    const data = {};
    return {
      get: (keys, done) => {
        const wanted = keys == null ? Object.keys(data) : [].concat(keys);
        const found = Object.fromEntries(
          wanted.filter((k) => k in data).map((k) => [k, structuredClone(data[k])]),
        );
        done?.(found);
        return Promise.resolve(found);
      },
      set: (values, done) => {
        Object.assign(data, structuredClone(values));
        done?.();
        return Promise.resolve();
      },
      remove: (keys, done) => {
        for (const k of [].concat(keys)) delete data[k];
        done?.();
        return Promise.resolve();
      },
    };
  };
  const onChanged = { addListener() {}, removeListener() {} };
  window.chrome = {
    ...window.chrome,
    runtime: {
      id: 'test',
      sendMessage: (message, done) => {
        done?.();
        return Promise.resolve();
      },
      getURL: (path) => path,
      getManifest: () => ({ version: '0.0.0' }),
      onMessage: onChanged,
    },
    storage: { local: area(), session: area(), onChanged },
  };
}
