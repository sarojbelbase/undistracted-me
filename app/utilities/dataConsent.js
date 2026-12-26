/**
 * Firefox asks its own question before a kind of data leaves the device
 * (`data_collection_permissions.optional` in the manifest). Nothing else does.
 */
import { detectBrowser } from './telemetry/browser';

/**
 * Ask for one kind of data. Call it on a click, before anything is awaited:
 * Firefox only shows its question while the click is fresh.
 *
 * @param {'authenticationInfo'} type
 * @returns {true|Promise<boolean>} `true` at once where there is no question.
 */
export function askDataConsent(type) {
  const api = typeof chrome !== 'undefined' ? chrome?.permissions : null;
  if (!api?.request || detectBrowser() !== 'firefox') return true;
  let asked;
  try {
    asked = Promise.resolve(api.request({ data_collection: [type] }));
  } catch (err) {
    asked = Promise.reject(err);
  }
  // Without a click there is no question: go by what was answered before.
  return asked.catch(async () => {
    const all = await api.getAll?.().catch(() => null);
    return all?.data_collection?.includes(type) === true;
  });
}
