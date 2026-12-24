/**
 * The Google side of the Tasks widget: one list for the whole page, with its age.
 *
 * The card and the full view read the same snapshot, so opening the full view
 * asks Google nothing. What was there is shown at once and a refresh replaces it
 * when it arrives. One request at a time, at most once per TASKS_FRESH_MS unless
 * somebody asks for it.
 *
 * Snapshot: { list, at, loading, failed }
 *   at      when Google last answered, null when it never has
 *   failed  the last try got no usable answer; `list` is still what we had
 */
import {
  TASKS_FRESH_MS,
  addGoogleTask,
  completeGoogleTask,
  deleteGoogleTask,
  googleTaskWrites,
  loadGoogleTasks,
  saveGoogleTasks,
  savedGoogleTasks,
  updateGoogleTask,
} from '../../utilities/googleTasks';
import { isOfflineError, isOnline } from '../../utilities/online';

const NOTHING = Object.freeze({ list: Object.freeze([]), at: null, loading: false, failed: false });

let state = NOTHING;
let running = null; // the refresh on its way
let account = 0; // goes up when the account goes, so a late answer is dropped
let changes = 0; // goes up with every edit made here
let triedAt = 0;
let ours = googleTaskWrites(); // changes sent from here; more means Focus Mode sent one
const writes = new Set();
const listeners = new Set();

const set = (patch) => {
  state = { ...state, ...patch };
  for (const fn of [...listeners]) fn();
};

export const getGoogleTasks = () => state;

export const subscribeGoogleTasks = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Signed out: nothing of that account stays. */
export function clearGoogleTasks() {
  account += 1;
  running = null;
  triedAt = 0;
  if (state !== NOTHING) {
    state = NOTHING;
    for (const fn of [...listeners]) fn();
  }
}

const recent = (time) => Boolean(time) && Date.now() - time < TASKS_FRESH_MS;

/** Rows of a list that did not answer stay as they were. */
const merge = ({ list, missing }) =>
  (missing.length ? [...list, ...state.list.filter((t) => missing.includes(t.listId))] : list);

async function refresh(force) {
  const mine = account;
  if (state.at === null) {
    const saved = await savedGoogleTasks().catch(() => null);
    if (mine !== account) return;
    if (saved?.list && state.at === null) set({ list: saved.list, at: saved.at });
  }
  const elsewhere = googleTaskWrites() !== ours;
  if (!force && !elsewhere && (recent(state.at) || recent(triedAt))) return;
  if (!isOnline()) return;

  ours = googleTaskWrites();
  set({ loading: true });
  try {
    for (;;) {
      const before = changes;
      const answer = await loadGoogleTasks(); // NOSONAR: one after the other on purpose
      if (mine !== account) return;
      triedAt = Date.now();
      // Something was edited meanwhile: this answer may be older than that.
      if (before !== changes || writes.size) {
        await Promise.allSettled([...writes]);
        if (mine !== account) return;
        continue;
      }
      const nothing = !answer.complete && !answer.list.length;
      if (!nothing) {
        set({ list: merge(answer), at: Date.now(), failed: false });
        if (answer.complete) saveGoogleTasks(answer.list).catch(() => {});
      } else {
        set({ failed: true });
      }
      return;
    }
  } catch (err) {
    // Without internet nothing was tried: the next chance is as good as this one.
    if (mine === account && !isOfflineError(err)) {
      triedAt = Date.now();
      set({ failed: true });
    }
  } finally {
    if (mine === account) set({ loading: false });
  }
}

/** Show what is saved and get a newer list if this one is old, or `force`. */
export function refreshGoogleTasks({ force = false } = {}) {
  if (!running) {
    const run = refresh(force).finally(() => {
      if (running === run) running = null;
    });
    running = run;
  }
  return running;
}

/** Change the list here first, then at Google. Undone, and null, when Google refuses. */
async function write(change, request, undo) {
  const mine = account;
  changes += 1;
  set({ list: change(state.list) });
  const call = request();
  writes.add(call);
  try {
    const result = await call;
    ours += 1;
    if (mine === account) await saveGoogleTasks(state.list, state.at ?? 0);
    return result;
  } catch {
    if (mine === account) set({ list: undo(state.list) });
    return null;
  } finally {
    writes.delete(call);
  }
}

const swap = (id, next) => (list) => list.map((t) => (t.id === id ? next : t));

export async function addToGoogle(title, { notes, due }) {
  const draft = { id: `new-${Date.now()}`, title, completed: false, due, notes, listId: '@default' };
  const created = await write(
    (list) => [draft, ...list],
    () => addGoogleTask(title, { notes, due }),
    (list) => list.filter((t) => t.id !== draft.id),
  );
  if (created) set({ list: swap(draft.id, created)(state.list) });
  return created;
}

export const updateAtGoogle = (task, patch) => write(
  swap(task.id, { ...task, ...patch }),
  () => updateGoogleTask(task.id, patch, task.listId),
  swap(task.id, task),
);

export const completeAtGoogle = (task) => write(
  swap(task.id, { ...task, completed: !task.completed }),
  () => completeGoogleTask(task.id, !task.completed, task.listId),
  swap(task.id, task),
);

export const removeAtGoogle = (task) => {
  const at = state.list.findIndex((t) => t.id === task.id);
  return write(
    (list) => list.filter((t) => t.id !== task.id),
    async () => { await deleteGoogleTask(task.id, task.listId); return task; },
    (list) => list.toSpliced(at < 0 ? 0 : at, 0, task),
  );
};
