/**
 * Google Tasks REST API v1 wrapper.
 *
 * Uses the shared getGoogleAuthToken() helper: same auth flow as Google
 * Calendar and Contacts, so no extra consent is needed beyond adding the
 * tasks scope to GOOGLE_SCOPES in googleAuth.js.
 *
 * A write (something the person just did) that gets 401/403 replaces the token
 * through a sign-in window and retries once: 403 covers a token older than the
 * tasks scope. A list loaded on its own never does.
 */
import { getGoogleAuthToken, getGoogleTokenState } from './googleAuth';
import { track, TELEMETRY_EVENTS } from './telemetry';
import { GOOGLE_TASKS_API } from '../constants/urls.js';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { isOfflineError, netFetch } from './online';

const BASE = GOOGLE_TASKS_API;

/** A list this recent is good enough: for another new tab and for opening the full view. */
export const TASKS_FRESH_MS = 5 * 60 * 1000;

// Session storage: kept in memory, gone with the browser.
const session = () => globalThis.chrome?.storage?.session ?? null;
let writes = 0;
/** Goes up with every change sent to Google from this page, by any part of it. */
export const googleTaskWrites = () => writes;
const forgetTasks = () => {
  writes += 1;
  return session()?.remove(STORAGE_KEYS.GTASKS_CACHE);
};

/** The list from before, whatever its age: { at, list } or null. */
export async function savedGoogleTasks() {
  const all = await session()?.get(STORAGE_KEYS.GTASKS_CACHE);
  return all?.[STORAGE_KEYS.GTASKS_CACHE] ?? null;
}

export const saveGoogleTasks = async (list, at = Date.now()) => {
  await session()?.set({ [STORAGE_KEYS.GTASKS_CACHE]: { at, list } });
};

async function apiFetch(path, options = {}, renewed = null) {
  const token = renewed ?? (await getGoogleAuthToken().catch(() => null));
  if (!token) throw new Error('Not authenticated with Google');

  const res = await netFetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  // The token is shared with Calendar, Contacts and sync: renew it, never drop it.
  if (res.status === 401 && !renewed) {
    const { token: next } = await getGoogleTokenState({ renew: true });
    if (next) return apiFetch(path, options, next);
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`Google Tasks API error: ${body.error?.message || res.status}`);
  }

  // DELETE returns 204 No Content
  if (res.status === 204) return null;
  return res.json();
}

/**
 * Fetch all task lists for the authenticated user.
 */
export async function fetchGoogleTaskLists() {
  const data = await apiFetch('/users/@me/lists?maxResults=100');
  return data.items ?? [];
}

/**
 * Ask Google for the tasks of every list.
 * @returns {Promise<{ list: object[], missing: string[], complete: boolean }>}
 *   `missing` names the lists that did not answer. A task looks like
 *   { id, title, completed, due, notes, listId }.
 */
export async function loadGoogleTasks() {
  let lists;
  let complete = true;
  try {
    lists = await fetchGoogleTaskLists();
  } catch (err) {
    if (isOfflineError(err)) throw err;
    lists = [];
    complete = false;
  }
  if (!lists.length) lists = [{ id: '@default' }];

  const results = await Promise.allSettled(
    lists.map((list) =>
      apiFetch(`/lists/${list.id}/tasks?showCompleted=true&showAssigned=true&maxResults=100`)
        .then((data) => (data.items ?? []).map((item) => normalizeTask(item, list.id)))
    )
  );

  const seen = new Set();
  const missing = lists.filter((_, i) => results[i].status === 'rejected').map((l) => l.id);
  return {
    list: results
      .flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
      .filter((t) => !seen.has(t.id) && seen.add(t.id)),
    missing,
    complete: complete && !missing.length,
  };
}

/** The tasks, from before when that is recent enough. Empty when Google refuses. */
export async function fetchGoogleTasks() {
  const saved = await savedGoogleTasks();
  if (saved && Date.now() - saved.at < TASKS_FRESH_MS) return saved.list;
  const { list, complete } = await loadGoogleTasks();
  // Only a complete answer is worth keeping.
  if (complete) await saveGoogleTasks(list);
  return list;
}

/**
 * Add a new task to the default list.
 */
export async function addGoogleTask(title, { notes, due } = {}) {
  const body = { title };
  if (notes) body.notes = notes;
  if (due) body.due = due;
  const data = await apiFetch('/lists/@default/tasks', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  await forgetTasks();
  track(TELEMETRY_EVENTS.TASK_ADDED);
  return normalizeTask(data, '@default');
}

/**
 * Update a task's fields. Uses the task's own listId when available.
 */
export async function updateGoogleTask(taskId, updates, listId = '@default') {
  const data = await apiFetch(`/lists/${listId}/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  await forgetTasks();
  return normalizeTask(data, listId);
}

/**
 * Mark a task as completed (or uncompleted).
 */
export async function completeGoogleTask(taskId, done, listId = '@default') {
  if (done) track(TELEMETRY_EVENTS.TASK_COMPLETED);
  return updateGoogleTask(taskId, {
    status: done ? 'completed' : 'needsAction',
    completed: done ? new Date().toISOString() : null,
  }, listId);
}

/**
 * Delete a task permanently.
 */
export async function deleteGoogleTask(taskId, listId = '@default') {
  await apiFetch(`/lists/${listId}/tasks/${taskId}`, { method: 'DELETE' });
  await forgetTasks();
}

function normalizeTask(raw, listId = '@default') {
  return {
    id: raw.id,
    title: raw.title || '',
    completed: raw.status === 'completed',
    due: raw.due ?? null,
    notes: raw.notes ?? null,
    listId,
  };
}
