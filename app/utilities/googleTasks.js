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
import { getGoogleAuthToken, removeGoogleAuthToken } from './googleAuth';
import { track, TELEMETRY_EVENTS } from './telemetry';
import { GOOGLE_TASKS_API } from '../constants/urls.js';
import { STORAGE_KEYS } from '../constants/storageKeys';

const BASE = GOOGLE_TASKS_API;

// A list this recent is good enough for another new tab. Session storage: kept
// in memory, gone with the browser.
const REUSE_MS = 5 * 60 * 1000;
const session = () => globalThis.chrome?.storage?.session ?? null;
const forgetTasks = () => session()?.remove(STORAGE_KEYS.GTASKS_CACHE);

async function apiFetch(path, options = {}, retried = false, interactive = false) {
  let token;
  try {
    token = await getGoogleAuthToken(interactive);
  } catch {
    throw new Error('Not authenticated with Google');
  }

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  // 401 = expired token; 403 = stale token missing tasks scope. The token is
  // shared with Calendar, Contacts and Drive, so only a click replaces it.
  const byHand = Boolean(options.method) && options.method !== 'GET';
  if ((res.status === 401 || res.status === 403) && byHand && !retried) {
    await removeGoogleAuthToken();
    return apiFetch(path, options, true, true);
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
 * Fetch tasks from ALL of the user's task lists.
 * Returns an array of task objects: { id, title, completed, due, notes, listId }.
 * Falls back to @default if the lists endpoint fails.
 */
export async function fetchGoogleTasks() {
  const saved = session() && (await session().get(STORAGE_KEYS.GTASKS_CACHE))[STORAGE_KEYS.GTASKS_CACHE];
  if (saved && Date.now() - saved.at < REUSE_MS) return saved.list;

  let lists;
  let complete = true;
  try {
    lists = await fetchGoogleTaskLists();
  } catch {
    lists = [];
    complete = false;
  }
  if (!lists.length) lists = [{ id: '@default' }];

  const results = await Promise.allSettled(
    lists.map(list =>
      apiFetch(`/lists/${list.id}/tasks?showCompleted=true&showAssigned=true&maxResults=100`)
        .then(data => (data.items ?? []).map(item => normalizeTask(item, list.id)))
    )
  );

  const seen = new Set();
  const tasks = results
    .filter(r => r.status === 'fulfilled')
    .flatMap(r => r.value)
    .filter(t => !seen.has(t.id) && seen.add(t.id));
  // Only a complete answer is worth keeping.
  if (complete && results.every(r => r.status === 'fulfilled')) {
    await session()?.set({ [STORAGE_KEYS.GTASKS_CACHE]: { at: Date.now(), list: tasks } });
  }
  return tasks;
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
