/**
 * useTasks: the Tasks widget's data-access hook.
 *
 * Puts the Google list (googleTasksStore.js) and the local one (localTasks.js)
 * behind one API. Both are shared by every place that shows tasks, so the card
 * and the full view always agree. A change goes to Google or stays local by the
 * task's `listId`. A Google change shows at once and is undone if Google refuses.
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useGoogleAccountStore } from "../../store/useGoogleAccountStore";
import { useOnline } from "../../hooks/useOnline";
import {
  addToGoogle,
  clearGoogleTasks,
  completeAtGoogle,
  getGoogleTasks,
  refreshGoogleTasks,
  removeAtGoogle,
  subscribeGoogleTasks,
  updateAtGoogle,
} from "./googleTasksStore";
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
import { TASKS_COPY } from "./copy";
import { writeNotchTasks } from "../../utilities/notchMirrors";
import { snackbar } from "../../components/ui/Snackbar";

const NONE = Object.freeze([]);

/** Tell somebody when Google did not take a change. */
const sayIfRefused = (result) => {
  if (!result) snackbar(TASKS_COPY.failed.change);
};

const reload = () => refreshGoogleTasks({ force: true });

export function useTasks() {
  const connected = useGoogleAccountStore((s) => s.connected);
  const online = useOnline();
  const local = useSyncExternalStore(subscribeLocalTasks, getLocalTasks, getLocalTasks);
  const remote = useSyncExternalStore(subscribeGoogleTasks, getGoogleTasks, getGoogleTasks);

  // The store decides whether this asks Google at all.
  useEffect(() => {
    if (connected) refreshGoogleTasks();
    else clearGoogleTasks();
  }, [connected, online]);

  const google = connected ? remote.list : NONE;

  // Local tasks (newest first), then Google's in its own order.
  const tasks = useMemo(() => [...sortLocalTasks(local), ...google], [local, google]);

  // Mirror pending/due counts for the new-tab notch. `tasks` changes on mount,
  // after each Google load and after every local/Google add, toggle or remove,
  // so this one effect keeps the mirror in sync with the merged list.
  useEffect(() => {
    writeNotchTasks(taskNotchStats(tasks), { soon: true });
  }, [tasks]);

  /**
   * `extra` is `{ notes, due }`; `due` is YYYY-MM-DD from the date picker.
   * Gives the new task back, or null when Google did not take it.
   */
  const add = useCallback(async (title, source = "local", extra = {}) => {
    const trimmed = (title ?? "").trim();
    if (!trimmed) return null;
    const notes = (extra.notes ?? "").trim() || null;
    const due = extra.due || null;
    if (source === "google") return addToGoogle(trimmed, { notes, due: dueToRfc3339(due) });
    return addLocalTask(trimmed, { notes, due });
  }, []);

  const toggle = useCallback((task) => {
    if (!task) return;
    if (isLocalTask(task)) toggleLocalTask(task.id);
    else completeAtGoogle(task).then(sayIfRefused);
  }, []);

  // Patch any of `{ title, notes, due }`. `due` is YYYY-MM-DD ("" clears it);
  // empty notes clear them.
  const update = useCallback((task, patch) => {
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
    const sent = "due" in next ? { ...next, due: dueToRfc3339(next.due) } : next;
    updateAtGoogle(task, sent).then(sayIfRefused);
  }, []);

  const edit = useCallback((task, title) => update(task, { title }), [update]);

  const remove = useCallback((task) => {
    if (!task) return;
    if (isLocalTask(task)) {
      removeLocalTask(task.id);
      snackbar(TASKS_COPY.deleted(task.title), { action: TASKS_COPY.undo, onAction: () => restoreLocalTask(task) });
      return;
    }
    removeAtGoogle(task).then(sayIfRefused);
  }, []);

  return {
    tasks,
    local,
    google,
    connected,
    online,
    /** Nothing to show yet: with rows on screen a refresh stays quiet. */
    loading: connected && remote.loading && !remote.list.length,
    refreshing: remote.loading,
    failed: connected && remote.failed,
    updatedAt: connected ? remote.at : null,
    add, toggle, edit, update, remove, reload,
  };
}
