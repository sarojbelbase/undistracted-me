/**
 * useTasks: the Tasks widget's data-access hook.
 *
 * Merges the Google Tasks list (live, via googleTasks.js) with the local,
 * offline list (localTasks.js) behind one API. Mutations route to Google or
 * Local based on the task's `listId`; Google mutations are optimistic with a
 * refetch-on-error fallback, local mutations are synchronous.
 */
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { useSyncExternalStore } from "react";
import { useGoogleAccountStore } from "../../store/useGoogleAccountStore";
import {
  fetchGoogleTasks,
  addGoogleTask,
  updateGoogleTask,
  completeGoogleTask,
  deleteGoogleTask,
} from "../../utilities/googleTasks";
import {
  getLocalTasks,
  subscribeLocalTasks,
  addLocalTask,
  updateLocalTask,
  toggleLocalTask,
  removeLocalTask,
  restoreLocalTask,
} from "./localTasks";
import { isLocalTask, sortLocalTasks, taskNotchStats, dueToRfc3339 } from "./utils";
import { writeNotchTasks } from "../../utilities/notchMirrors";
import { snackbar } from "../../components/ui/Snackbar";

export function useTasks() {
  const connected = useGoogleAccountStore((s) => s.connected);
  const local = useSyncExternalStore(subscribeLocalTasks, getLocalTasks, getLocalTasks);

  const [google, setGoogle] = useState([]);
  const [loading, setLoading] = useState(false);

  // Ref mirror of the google list so mutation callbacks can read the current
  // task (for listId routing / revert) without depending on `google`.
  const googleRef = useRef(google);
  useEffect(() => {
    googleRef.current = google;
  }, [google]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchGoogleTasks();
      if (useGoogleAccountStore.getState().connected) setGoogle(list ?? []);
    } catch {
      if (useGoogleAccountStore.getState().connected) setGoogle([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // React to auth state: connected → load; disconnected → drop Google tasks.
  useEffect(() => {
    if (connected) {
      load();
    } else {
      setGoogle([]);
      setLoading(false);
    }
  }, [connected, load]);

  // Merged list: local (newest first) then Google (API order). When
  // disconnected, Google tasks are excluded even if state lingers from a
  // just-finished load, so the card never shows stale remote rows.
  const tasks = useMemo(
    () => (connected ? [...sortLocalTasks(local), ...google] : sortLocalTasks(local)),
    [connected, local, google],
  );

  // Mirror pending/due counts for the new-tab notch. `tasks` changes on mount,
  // after each Google load and after every local/Google add, toggle or remove,
  // so this one effect keeps the mirror in sync with the merged list.
  useEffect(() => {
    writeNotchTasks(taskNotchStats(tasks), { soon: true });
  }, [tasks]);

  // `extra` is `{ notes, due }`; `due` is YYYY-MM-DD from the date picker.
  const add = useCallback(async (title, source = "local", extra = {}) => {
    const trimmed = (title ?? "").trim();
    if (!trimmed) return null;
    const notes = (extra.notes ?? "").trim() || null;
    const due = extra.due || null;
    if (source === "google") {
      const optimistic = {
        id: `opt-${Date.now()}`,
        title: trimmed,
        completed: false,
        due: dueToRfc3339(due),
        notes,
        listId: "@default",
      };
      setGoogle((prev) => [optimistic, ...prev]);
      try {
        const created = await addGoogleTask(trimmed, { notes, due: dueToRfc3339(due) });
        setGoogle((prev) => prev.map((t) => (t.id === optimistic.id ? created : t)));
        return created;
      } catch {
        setGoogle((prev) => prev.filter((t) => t.id !== optimistic.id));
        return null;
      }
    }
    return addLocalTask(trimmed, { notes, due });
  }, []);

  const toggle = useCallback(async (task) => {
    if (!task) return;
    if (isLocalTask(task)) {
      toggleLocalTask(task.id);
      return;
    }
    const done = !task.completed;
    setGoogle((prev) => prev.map((t) => (t.id === task.id ? { ...t, completed: done } : t)));
    try {
      await completeGoogleTask(task.id, done, task.listId);
    } catch {
      setGoogle((prev) => prev.map((t) => (t.id === task.id ? { ...t, completed: !done } : t)));
    }
  }, []);

  // Patch any of `{ title, notes, due }`. `due` is YYYY-MM-DD ("" clears it);
  // empty notes clear them. Google edits are optimistic with a refetch on error.
  const update = useCallback(
    async (task, patch) => {
      if (!task || !patch) return;
      const next = {};
      if (patch.title !== undefined) {
        const title = (patch.title ?? "").trim();
        if (!title) return;
        next.title = title;
      }
      if (patch.notes !== undefined) next.notes = (patch.notes ?? "").trim() || null;
      if (patch.due !== undefined) next.due = patch.due || null;

      if (isLocalTask(task)) {
        updateLocalTask(task.id, next);
        return;
      }
      const remote = "due" in next ? { ...next, due: dueToRfc3339(next.due) } : next;
      setGoogle((prev) => prev.map((t) => (t.id === task.id ? { ...t, ...remote } : t)));
      try {
        await updateGoogleTask(task.id, remote, task.listId);
      } catch {
        load();
      }
    },
    [load],
  );

  const edit = useCallback((task, title) => update(task, { title }), [update]);

  const remove = useCallback(
    async (task) => {
      if (!task) return;
      if (isLocalTask(task)) {
        removeLocalTask(task.id);
        snackbar(`Deleted “${task.title || "task"}”.`, { action: "Undo", onAction: () => restoreLocalTask(task) });
        return;
      }
      setGoogle((prev) => prev.filter((t) => t.id !== task.id));
      try {
        await deleteGoogleTask(task.id, task.listId);
      } catch {
        load();
      }
    },
    [load],
  );

  return { tasks, local, google, connected, loading, add, toggle, edit, update, remove, reload: load };
}
