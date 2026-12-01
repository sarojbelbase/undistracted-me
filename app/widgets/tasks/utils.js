/**
 * Tasks widget: pure, unit-tested helpers.
 * No React, no storage, no DOM. Shared by the local store and the useTasks
 * hook; each function is small enough to verify in isolation.
 */

/** Local tasks always carry this source marker (vs. a Google task list id). */
export const LOCAL_LIST_ID = "local";

/** Fallback id when crypto.randomUUID is unavailable (very old engines). */
function makeId(now) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `local-${now}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * createLocalTask(title, now?) → a local task object sharing the Google task
 * shape (`id, title, completed, due, notes, listId`) plus local-only
 * `createdAt` / `updatedAt` timestamps used for ordering.
 */
export function createLocalTask(title, now = Date.now()) {
  return {
    id: makeId(now),
    title: (title ?? "").trim(),
    completed: false,
    due: null,
    notes: null,
    listId: LOCAL_LIST_ID,
    createdAt: now,
    updatedAt: now,
  };
}

/** True when a task lives in the local list rather than a Google task list. */
export function isLocalTask(task) {
  return task != null && task.listId === LOCAL_LIST_ID;
}

/**
 * Sort tasks newest-first by their local `updatedAt` / `createdAt` timestamp.
 * Tasks without a timestamp (Google tasks) keep their relative order (stable
 * sort) and sort after timestamped local tasks.
 */
export function sortLocalTasks(tasks) {
  return [...(tasks ?? [])].sort(
    (a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0),
  );
}

/** Split a list into `{ pending, completed }`, preserving input order. */
export function partitionTasks(tasks) {
  const pending = [];
  const completed = [];
  for (const t of tasks ?? []) {
    (t.completed ? completed : pending).push(t);
  }
  return { pending, completed };
}

/** Count of incomplete tasks in a list. */
export function pendingCount(tasks) {
  let n = 0;
  for (const t of tasks ?? []) if (!t.completed) n += 1;
  return n;
}

/** Case-insensitive substring match over a task's title. */
export function searchTasks(tasks, query) {
  const q = (query ?? "").trim().toLowerCase();
  if (!q) return tasks ?? [];
  return (tasks ?? []).filter((t) => (t.title ?? "").toLowerCase().includes(q));
}
