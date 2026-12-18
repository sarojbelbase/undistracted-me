/**
 * localTasks: the single access point for the Tasks widget's offline list.
 *
 * Local tasks are user content (like notes and events), so they live in
 * localStorage (never chrome.storage.local: that is reserved for tokens/PII).
 * Mirrors the pocketStore shape (get / subscribe / mutation helpers) but is
 * synchronous, since localStorage reads are synchronous. Cross-tab changes are
 * picked up via the `storage` event.
 *
 * UI components read via `useSyncExternalStore(subscribeLocalTasks,
 * getLocalTasks)`. Nothing touches localStorage directly.
 */
import { STORAGE_KEYS } from "../../constants/storageKeys";
import { createLocalTask } from "./utils";

const KEY = STORAGE_KEYS.LOCAL_TASKS;

let tasks = read(); // hydrated eagerly: localStorage is synchronous
const listeners = new Set();

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* quota / private mode: data stays in memory only */
  }
}

function emit() {
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* a broken listener must not break the store */
    }
  }
}

function set(next) {
  tasks = next;
  write(next);
  emit();
}

export function getLocalTasks() {
  return tasks;
}

export function subscribeLocalTasks(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function addLocalTask(title, extra = {}) {
  const created = { ...createLocalTask(title), notes: extra.notes || null, due: extra.due || null };
  set([created, ...getLocalTasks()]);
  return created;
}

export function updateLocalTask(id, patch) {
  const next = getLocalTasks().map((t) =>
    t.id === id ? { ...t, ...patch, updatedAt: Date.now() } : t,
  );
  set(next);
  return next.find((t) => t.id === id);
}

export function toggleLocalTask(id) {
  const found = getLocalTasks().find((t) => t.id === id);
  if (!found) return null;
  return updateLocalTask(id, { completed: !found.completed });
}

/** Put a removed task back (Undo), newest first like addLocalTask. */
export function restoreLocalTask(task) {
  if (getLocalTasks().some((t) => t.id === task.id)) return;
  set([...getLocalTasks(), task].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)));
}

export function removeLocalTask(id) {
  set(getLocalTasks().filter((t) => t.id !== id));
}

export function clearLocalTasks() {
  set([]);
}

// Cross-tab sync: another tab rewriting the key updates this tab's snapshot.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      tasks = read();
      emit();
    }
  });
}
