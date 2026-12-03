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
} from "./localTasks";
import { isLocalTask, sortLocalTasks, taskNotchStats } from "./utils";
import { writeNotchTasks } from "../../utilities/notchMirrors";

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
    writeNotchTasks(taskNotchStats(tasks));
  }, [tasks]);

  const add = useCallback(async (title, source = "local") => {
    const trimmed = (title ?? "").trim();
    if (!trimmed) return null;
    if (source === "google") {
      const optimistic = {
        id: `opt-${Date.now()}`,
        title: trimmed,
        completed: false,
        due: null,
        notes: null,
        listId: "@default",
      };
      setGoogle((prev) => [optimistic, ...prev]);
      try {
        const created = await addGoogleTask(trimmed);
        setGoogle((prev) => prev.map((t) => (t.id === optimistic.id ? created : t)));
        return created;
      } catch {
        setGoogle((prev) => prev.filter((t) => t.id !== optimistic.id));
        return null;
      }
    }
    return addLocalTask(trimmed);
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

  const edit = useCallback(
    async (task, title) => {
      const trimmed = (title ?? "").trim();
      if (!task || !trimmed) return;
      if (isLocalTask(task)) {
        updateLocalTask(task.id, { title: trimmed });
        return;
      }
      setGoogle((prev) => prev.map((t) => (t.id === task.id ? { ...t, title: trimmed } : t)));
      try {
        await updateGoogleTask(task.id, { title: trimmed }, task.listId);
      } catch {
        load();
      }
    },
    [load],
  );

  const remove = useCallback(
    async (task) => {
      if (!task) return;
      if (isLocalTask(task)) {
        removeLocalTask(task.id);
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

  return { tasks, local, google, connected, loading, add, toggle, edit, remove, reload: load };
}
