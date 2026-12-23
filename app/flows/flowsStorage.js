/**
 * Flow persistence: per-flow encrypted records, order, run history, drafts.
 *
 * Storage layout (all `chrome.storage.local` unless noted):
 *   um_flow:<id>   plaintext metadata + `enc` ciphertext payload
 *   um_flows_order string[] (newest first)
 *   um_flow_runs   last 30 run results (no values, no URLs)
 *   um_flow_rec    recorder draft (chrome.storage.session, RAM only)
 *   um_flow_run    active run pointer (chrome.storage.session)
 *   um_flow_open   {id, at} the Flows tab should open right after a save (expires)
 *
 * Everything device-local. Flows are never written to storage.sync.
 *
 * @since 5.4.0
 */

import { STORAGE_KEYS } from '../constants/storageKeys.js';
import {
  MAX_FLOWS,
  MAX_FLOW_BYTES,
  MAX_RUN_HISTORY,
  jsonByteSize,
  normalizeFlow,
  normalizeMeta,
  normalizeRunResult,
  newFlowId,
  canRunUnattended,
  unattendedBlockers,
  flattenSteps,
} from './schema.js';
import { buildFlowShare } from './share.js';
import { liftSecrets, mergeInputValues, redactInputs, inputsReady, needsYou } from './inputs.js';

/** An open request older than this is ignored (the user did not just record). */
const OPEN_REQUEST_TTL_MS = 2 * 60 * 1000;
import { decryptJson, encryptJson, flowAad, deleteVaultKey, VaultError } from './vault.js';

export { VaultError };

/** A typed storage failure (`limit`, `too_large`, `no_storage`). */
export class FlowError extends Error {
  constructor(code) {
    super(code);
    this.name = 'FlowError';
    this.code = code;
  }
}

function local() {
  const area = globalThis.chrome?.storage?.local;
  return area?.get && area?.set ? area : null;
}

function sessionArea() {
  const area = globalThis.chrome?.storage?.session;
  return area?.get && area?.set ? area : null;
}

export function hasStorage() {
  return Boolean(local());
}

function requireStorage() {
  const area = local();
  if (!area) throw new FlowError('no_storage');
  return area;
}

async function read(key) {
  const area = requireStorage();
  const result = await area.get(key);
  return result?.[key];
}

async function write(values) {
  const area = requireStorage();
  await area.set(values);
}

async function remove(keys) {
  const area = requireStorage();
  await area.remove(keys);
}

async function readSession(key) {
  const area = sessionArea();
  if (!area) return read(key);
  const result = await area.get(key);
  return result?.[key];
}

async function writeSession(values) {
  const area = sessionArea();
  if (!area) {
    await write(values);
    return;
  }
  await area.set(values);
}

async function removeSession(keys) {
  const area = sessionArea();
  if (!area) {
    const localArea = local();
    if (localArea?.remove) await localArea.remove(keys);
    return;
  }
  await area.remove(keys);
}

// ─── Order ───────────────────────────────────────────────────────────────────

async function readOrder() {
  const order = await read(STORAGE_KEYS.FLOW_ORDER);
  return Array.isArray(order) ? order.filter((id) => typeof id === 'string') : [];
}

async function writeOrder(order) {
  await write({ [STORAGE_KEYS.FLOW_ORDER]: order });
}

/** Append an id at the front (newest first), deduped. */
async function pushOrder(id) {
  const order = await readOrder();
  const next = [id, ...order.filter((x) => x !== id)];
  await writeOrder(next);
}

// ─── Flows ───────────────────────────────────────────────────────────────────

/** List plaintext flow metadata, newest first. */
export async function listFlows() {
  if (!hasStorage()) return [];
  const order = await readOrder();
  if (order.length === 0) return [];
  const keys = order.map((id) => STORAGE_KEYS.flowKey(id));
  const area = requireStorage();
  const stored = await area.get(keys);
  const out = [];
  for (const id of order) {
    const meta = normalizeMeta(stored?.[STORAGE_KEYS.flowKey(id)], id);
    if (meta) out.push(meta);
  }
  return out;
}

/** Read one flow record (metadata only, no decryption). */
export async function getFlowMeta(id) {
  if (!hasStorage() || typeof id !== 'string' || !id) return null;
  const raw = await read(STORAGE_KEYS.flowKey(id));
  return normalizeMeta(raw, id);
}

/**
 * Load and decrypt one flow.
 *
 * @param {string} id
 * @returns {Promise<{meta:object,payload:object}>}
 */
export async function getFlow(id) {
  const meta = await getFlowMeta(id);
  if (!meta || !meta.enc) throw new VaultError('missing_key');
  const raw = await decryptJson(meta.enc, flowAad(id));
  const payload = normalizeFlow(raw);
  if (!payload) throw new VaultError('corrupt');
  return { meta, payload };
}

/**
 * Load a flow for the editor. Hidden input values are stripped here, so the
 * editor state never holds a saved password; saving merges the stored value
 * back in for any input the editor did not change.
 *
 * @param {string} id
 * @returns {Promise<{meta:object,payload:object}>}
 */
export async function getFlowForEdit(id) {
  const { meta, payload } = await getFlow(id);
  return { meta, payload: { ...payload, inputs: redactInputs(payload.inputs) } };
}

/**
 * Create or update a flow. Validates, encrypts, writes the record and moves
 * the id to the front of the order.
 *
 * @param {{id?:string,name:string,startUrl:string,steps:object[],flags?:object}} input
 * @returns {Promise<object>} The stored metadata.
 */
export async function saveFlow(input) {
  if (!hasStorage()) throw new FlowError('no_storage');

  const id = typeof input?.id === 'string' && input.id ? input.id : newFlowId();
  const existing = await getFlowMeta(id);

  // Recorded passwords become hidden inputs; an untouched hidden input keeps
  // the value already stored (the editor never receives it).
  let stored = null;
  if (existing?.enc) {
    try {
      stored = (await getFlow(id)).payload;
    } catch {
      stored = null;
    }
  }
  // A caller that sends no `inputs` is not editing them: keep what is stored,
  // or steps bound to those inputs would be dropped.
  const lifted = liftSecrets(input?.steps, input?.inputs === undefined ? stored?.inputs : input.inputs);
  const payload = normalizeFlow({
    v: 1,
    startUrl: input?.startUrl,
    steps: lifted.steps,
    inputs: mergeInputValues(lifted.inputs, stored?.inputs),
  });
  if (!payload) throw new FlowError('invalid');

  if (jsonByteSize(payload) > MAX_FLOW_BYTES) throw new FlowError('too_large');
  const order = await readOrder();
  if (!existing && order.length >= MAX_FLOWS) throw new FlowError('limit');

  const now = Date.now();
  const previousFlags = existing?.flags ?? {};
  const ready = inputsReady(payload.inputs);
  const needs = needsYou(payload);
  // A passing test only vouches for the steps it ran. Change the steps or the
  // start page and the test no longer counts: test again before it runs alone.
  const stepsChanged =
    Boolean(existing) &&
    (!stored ||
      JSON.stringify([stored.startUrl, stored.steps]) !== JSON.stringify([payload.startUrl, payload.steps]));
  const testedAt = stepsChanged ? null : (input?.flags?.testedAt ?? previousFlags.testedAt ?? null);
  const flags = {
    visible: input?.flags?.visible !== false,
    // On its own needs a passing test, every detail saved and nobody to ask.
    allowUnattended: input?.flags?.allowUnattended === true && Boolean(testedAt) && ready && !needs,
    waitMs: input?.flags?.waitMs ?? previousFlags.waitMs ?? 10_000,
    testedAt,
  };

  const enc = await encryptJson(payload, flowAad(id));
  const meta = normalizeMeta(
    {
      id,
      name: input?.name,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      stepCount: flattenSteps(payload.steps).length,
      inputCount: payload.inputs.length,
      inputsReady: ready,
      needsYou: needs,
      flags,
      enc,
    },
    id,
  );

  await write({ [STORAGE_KEYS.flowKey(id)]: meta });
  if (!existing) await pushOrder(id);
  return meta;
}

/** Patch the plaintext flags of an existing flow. */
export async function updateFlowFlags(id, patch) {
  const meta = await getFlowMeta(id);
  if (!meta) return null;
  const next = normalizeMeta(
    { ...meta, flags: { ...meta.flags, ...patch }, updatedAt: Date.now() },
    id,
  );
  await write({ [STORAGE_KEYS.flowKey(id)]: next });
  return next;
}

/** Mark a successful manual test run. */
export async function markTested(id) {
  return updateFlowFlags(id, { testedAt: Date.now() });
}

/** Remove one flow and its order entry. */
export async function removeFlow(id) {
  if (typeof id !== 'string' || !id) return;
  await remove(STORAGE_KEYS.flowKey(id));
  const order = await readOrder();
  if (order.includes(id)) await writeOrder(order.filter((x) => x !== id));
}

/** Duplicate a flow under a new id. Returns the new metadata, or null. */
export async function duplicateFlow(id) {
  const { meta, payload } = await getFlow(id);
  return saveFlow({
    name: `${meta.name} copy`.slice(0, 80),
    startUrl: payload.startUrl,
    steps: payload.steps.map((step) => ({ ...step, id: undefined })),
    // Inputs keep their ids so the copied steps stay bound to the copied
    // inputs. Ids only need to be unique inside one flow.
    inputs: payload.inputs,
    flags: { visible: meta.flags.visible, waitMs: meta.flags.waitMs },
  });
}

/**
 * Build the shareable document for one flow. Carries the steps and the names
 * of the details it needs, never a value for any of them.
 */
export async function exportFlow(id) {
  const { meta, payload } = await getFlow(id);
  return buildFlowShare(meta, payload);
}

/**
 * Save a parsed shared flow as a new flow. Every detail comes in empty, so the
 * flow reports "Add your details" until the user fills them in. It starts
 * untested and cannot run on its own.
 *
 * @param {{startUrl:string,steps:object[],inputs:object[]}} parsed From `parseFlowShare`.
 * @param {string} name Chosen flow name.
 */
export async function importSharedFlow(parsed, name) {
  return saveFlow({
    name,
    startUrl: parsed.startUrl,
    steps: parsed.steps,
    inputs: parsed.inputs,
    flags: { visible: true, allowUnattended: false },
  });
}

/** True when the flow may run from a non-manual trigger. */
export async function canRunFlowUnattended(id) {
  const meta = await getFlowMeta(id);
  return canRunUnattended(meta?.flags) && unattendedBlockers(meta).length === 0;
}

// ─── Runs ────────────────────────────────────────────────────────────────────

/** All run results, newest first. */
export async function listRuns() {
  if (!hasStorage()) return [];
  const raw = await read(STORAGE_KEYS.FLOW_RUNS);
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeRunResult).filter(Boolean).slice(0, MAX_RUN_HISTORY);
}

/** Prepend a run result, keeping the last 30. */
export async function recordRun(input) {
  if (!hasStorage()) return;
  const result = normalizeRunResult({ id: `r_${Date.now().toString(36)}`, ...input });
  if (!result) return;
  const runs = await listRuns();
  await write({ [STORAGE_KEYS.FLOW_RUNS]: [result, ...runs].slice(0, MAX_RUN_HISTORY) });
}

// ─── Draft (session) ─────────────────────────────────────────────────────────

export async function getDraft() {
  if (!hasStorage()) return null;
  const draft = await readSession(STORAGE_KEYS.FLOW_REC);
  if (!draft || typeof draft !== 'object') return null;
  const steps = Array.isArray(draft.steps) ? draft.steps : [];
  return {
    name: typeof draft.name === 'string' ? draft.name : '',
    startUrl: typeof draft.startUrl === 'string' ? draft.startUrl : '',
    steps,
    startedAt: Number.isFinite(draft.startedAt) ? draft.startedAt : Date.now(),
    stepCount: steps.length,
    // Set while the recording is live, so a restarted worker can pick it up.
    tabId: Number.isInteger(draft.tabId) ? draft.tabId : null,
    paused: draft.paused === true,
    lastUrl: typeof draft.lastUrl === 'string' ? draft.lastUrl : '',
    lastStepAt: Number.isFinite(draft.lastStepAt) ? draft.lastStepAt : null,
  };
}

export async function saveDraft(draft) {
  if (!hasStorage()) return;
  await writeSession({ [STORAGE_KEYS.FLOW_REC]: draft });
}

export async function clearDraft() {
  if (!hasStorage()) return;
  await removeSession(STORAGE_KEYS.FLOW_REC);
}

// ─── Active run (session) ────────────────────────────────────────────────────

export async function getActiveRun() {
  if (!hasStorage()) return null;
  const run = await readSession(STORAGE_KEYS.FLOW_RUN);
  return run && typeof run === 'object' ? run : null;
}

export async function setActiveRun(run) {
  if (!hasStorage()) return;
  await writeSession({ [STORAGE_KEYS.FLOW_RUN]: run });
}

export async function clearActiveRun() {
  if (!hasStorage()) return;
  await removeSession(STORAGE_KEYS.FLOW_RUN);
}

// ─── Open request ────────────────────────────────────────────────────────────

export async function requestOpenFlow(id, at = Date.now()) {
  if (!hasStorage()) return;
  await write({ [STORAGE_KEYS.FLOW_OPEN]: { id, at } });
}

/**
 * Read and clear the open request once. A request older than two minutes is
 * dropped without opening anything: the dashboard must not pop an editor open
 * days after a recording just because the Flows tab was visited.
 *
 * @param {number} [now]
 * @returns {Promise<string|null>}
 */
export async function takeOpenRequest(now = Date.now()) {
  if (!hasStorage()) return null;
  const raw = await read(STORAGE_KEYS.FLOW_OPEN);
  if (raw == null) return null;
  await remove(STORAGE_KEYS.FLOW_OPEN);
  const id = typeof raw === 'string' ? raw : raw?.id;
  const at = typeof raw === 'object' && raw ? raw.at : 0;
  if (typeof id !== 'string' || !id) return null;
  if (!Number.isFinite(at) || now - at > OPEN_REQUEST_TTL_MS) return null;
  return id;
}

// ─── Delete all ──────────────────────────────────────────────────────────────

/** Remove every flow record, the order, the run history and the vault key. */
export async function deleteAllFlows() {
  if (!hasStorage()) return;
  const area = requireStorage();
  const all = await area.get(null);
  const keys = Object.keys(all ?? {}).filter(
    (key) => key.startsWith('um_flow:') || key === STORAGE_KEYS.FLOW_ORDER || key === STORAGE_KEYS.FLOW_RUNS,
  );
  if (keys.length > 0) await remove(keys);
  await removeSession([STORAGE_KEYS.FLOW_REC, STORAGE_KEYS.FLOW_RUN]);
  try {
    await deleteVaultKey();
  } catch {
    /* best-effort: the records are already gone */
  }
}
