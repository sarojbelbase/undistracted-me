import { checkPartWatches } from "../../utilities/watcherPage";
import { needsTab } from "./reading";

/** Pages are only checked by the extension: the web preview has no worker for it. */
export const inExtension = () => Boolean(globalThis.chrome?.runtime?.id);

/** Tell the worker something. Nobody may be listening, and that is fine. */
export function tellWorker(message) {
  try {
    chrome.runtime.sendMessage(message)?.catch?.(() => {});
  } catch {
    // The next regular check catches up.
  }
}

/** Look at a page right away: here when it needs a tab, else in the worker. */
export function checkNow(watch) {
  if (!inExtension()) return;
  if (needsTab(watch)) checkPartWatches(watch.id).catch(() => {});
  else tellWorker({ type: "WATCHER_CHECK_NOW", id: watch.id });
}
