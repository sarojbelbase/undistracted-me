/**
 * Tasks widget: pure, unit-tested helpers.
 * No React, no storage, no DOM. Shared by the local store and the useTasks
 * hook; each function is small enough to verify in isolation.
 */
import dayjs from "dayjs";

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

/** Most task titles the notch mirror carries (plan 9.2). */
const MAX_NOTCH_TASKS = 3;

/** Longest task title the notch mirror carries. */
const MAX_NOTCH_TITLE_LENGTH = 80;

/** Recency key: `updatedAt` first, then `createdAt`, then 0. */
function notchRecency(task) {
  return task?.updatedAt ?? task?.createdAt ?? 0;
}

/** Title clipped to the notch limit; `due` stays untouched. */
function notchTaskEntry(task) {
  return {
    id: task?.id,
    title: String(task?.title ?? "").slice(0, MAX_NOTCH_TITLE_LENGTH),
    due: task?.due ?? null,
  };
}

/**
 * Rank pending tasks for the notch: overdue first, then earliest due, then
 * the most recently updated. Tasks without a parseable due date come last.
 * Returns a fresh array of `{ id, title, due }`, never the input tasks.
 */
function rankNotchTasks(pending) {
  const rows = pending.map((task) => ({
    task,
    due: task?.due ? Date.parse(task.due) : Number.NaN,
  }));
  rows.sort((a, b) => {
    const aDated = !Number.isNaN(a.due);
    const bDated = !Number.isNaN(b.due);
    if (aDated && bDated && a.due !== b.due) return a.due - b.due;
    if (aDated !== bDated) return aDated ? -1 : 1;
    return notchRecency(b.task) - notchRecency(a.task);
  });
  return rows.slice(0, MAX_NOTCH_TASKS).map(({ task }) => notchTaskEntry(task));
}

/**
 * Summarise pending tasks for the notch badge.
 *
 * `dueSoon` counts pending tasks due within the next 24 hours (not yet past),
 * `overdue` counts pending tasks whose due timestamp is already in the past.
 * Tasks without a parseable due date only contribute to `pending`.
 *
 * `top` holds up to three pending tasks for the notch strip, ordered overdue
 * first, then earliest due, then most recently updated. Each entry is
 * `{ id, title, due }` with the title clipped to 80 characters and `due`
 * copied verbatim. The input array is never mutated.
 *
 * @param {Array<{id?: string, title?: string, completed?: boolean, due?: string|null, updatedAt?: number, createdAt?: number}>} tasks
 * @param {number} [now] - epoch ms, injectable for tests
 * @returns {{
 *   pending: number,
 *   dueSoon: number,
 *   overdue: number,
 *   top: Array<{id?: string, title: string, due: string|null}>,
 * }}
 */
export function taskNotchStats(tasks, now = Date.now()) {
  const dayMs = 24 * 60 * 60 * 1000;
  const stats = { pending: 0, dueSoon: 0, overdue: 0 };
  const pending = [];
  for (const t of tasks ?? []) {
    if (t?.completed) continue;
    stats.pending += 1;
    pending.push(t);
    if (!t?.due) continue;
    const due = Date.parse(t.due);
    if (Number.isNaN(due)) continue;
    if (due < now) stats.overdue += 1;
    else if (due - now <= dayMs) stats.dueSoon += 1;
  }
  stats.top = rankNotchTasks(pending);
  return stats;
}

/** Case-insensitive substring match over a task's title. */
export function searchTasks(tasks, query) {
  const q = (query ?? "").trim().toLowerCase();
  if (!q) return tasks ?? [];
  return (tasks ?? []).filter((t) => (t.title ?? "").toLowerCase().includes(q));
}

/**
 * Longer due label for the expanded row's detail line: "Today", "Tomorrow",
 * "Overdue · Dec 3" or "Fri, Dec 12". Same tone values as `dueLabel`.
 */
export function dueDetail(due, now = dayjs()) {
  const short = dueLabel(due, now);
  if (!short) return null;
  const d = dayjs(String(due).slice(0, 10));
  if (short.tone === "overdue") return { text: `Overdue · ${d.format("MMM D")}`, tone: "overdue" };
  if (short.text === "Today" || short.text === "Tomorrow") return short;
  return { text: d.format("ddd, MMM D"), tone: short.tone };
}

/** Google Tasks wants RFC 3339 for `due`; the date picker gives YYYY-MM-DD. */
export function dueToRfc3339(date) {
  return date ? `${date}T00:00:00.000Z` : null;
}

/**
 * Short human label for a task's due date, for the row's trailing chip.
 * Google Tasks returns `due` as UTC midnight, so only the leading date part is
 * used: parsing the full timestamp would read Dec 3 as Dec 2 west of UTC.
 *
 * Returns `{ text, tone }` where tone is "today" | "overdue" | "later",
 * or null when the task has no due date.
 */
export function dueLabel(due, now = dayjs()) {
  if (!due) return null;
  const d = dayjs(String(due).slice(0, 10)).startOf("day");
  const diff = d.diff(now.startOf("day"), "day");
  if (diff === 0) return { text: "Today", tone: "today" };
  if (diff === 1) return { text: "Tomorrow", tone: "later" };
  if (diff < 0) return { text: d.format("MMM D"), tone: "overdue" };
  return { text: diff < 7 ? d.format("ddd") : d.format("MMM D"), tone: "later" };
}

/**
 * How many task rows fit on the card face for a size in cells. Whole rows only:
 * the list divides the card height evenly between exactly this many rows.
 * 2x2 -> 3, 2x3 -> 6, 3x3 -> 8 (see .docs/plans/2026-12-11-widget-sizes.md).
 */
export function taskFaceSlots(cols, rows) {
  if (rows >= 3) return cols >= 3 ? 8 : 6;
  if (rows === 2) return cols >= 3 ? 4 : 3;
  return 1;
}

/**
 * The tasks shown on the face: pending first, then the completed tail fills
 * whatever slots are left. Returns { shown, pendingCount, completedCount }.
 */
export function faceTasks(pending, completed, slots) {
  const shownPending = pending.slice(0, slots);
  const shown = shownPending.concat(completed.slice(0, Math.max(0, slots - shownPending.length)));
  return { shown, pendingCount: pending.length, completedCount: completed.length };
}
