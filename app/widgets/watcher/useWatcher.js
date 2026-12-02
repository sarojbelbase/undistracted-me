import { useSyncExternalStore } from "react";
import { getSnapshot, subscribe } from "./watcherStore";

/**
 * Subscribes a component to the watcher store. Returns the live snapshot:
 * { items, meta, hydrated }.
 */
export function useWatcher() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
