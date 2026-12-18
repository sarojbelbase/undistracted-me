/**
 * Flows page store: metadata list, run history, active run and recorder draft.
 *
 * Decrypted step content is never held here; `FlowEditor` loads one flow on
 * demand through `getFlow`. Storage changes are mirrored live so the list
 * updates while a run is in progress.
 *
 * @since 5.4.0
 */

import { create } from 'zustand';
import { STORAGE_KEYS } from '../constants/storageKeys.js';
import {
  clearDraft as clearDraftStorage,
  duplicateFlow,
  exportFlow,
  importSharedFlow,
  getActiveRun,
  getDraft,
  listFlows,
  listRuns,
  recordRun,
  removeFlow,
  requestOpenFlow,
  saveFlow,
  takeOpenRequest,
  updateFlowFlags,
} from './flowsStorage.js';

function messageSW(payload) {
  return new Promise((resolve) => {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
        resolve(null);
        return;
      }
      chrome.runtime.sendMessage(payload, (response) => {
        // Reading lastError prevents an unchecked-error warning when no
        // service worker is listening (web build / dev server).
        void chrome.runtime.lastError;
        resolve(response ?? null);
      });
    } catch {
      resolve(null);
    }
  });
}

function groupRuns(runs) {
  const map = {};
  for (const run of runs) {
    if (!map[run.flowId] || run.at > map[run.flowId].at) map[run.flowId] = run;
  }
  return map;
}

export const useFlowsStore = create((set, get) => ({
  loaded: false,
  error: false,
  flows: [],
  runs: {},
  allRuns: [],
  activeRun: null,
  draft: null,
  openRequested: null,

  async load() {
    // Keep the list on screen when revisiting the tab: only the first load shows a skeleton.
    if (!get().loaded) set({ error: false });
    try {
      const [flows, runs, activeRun, draft, openId] = await Promise.all([
        listFlows(),
        listRuns(),
        getActiveRun(),
        getDraft(),
        takeOpenRequest(),
      ]);
      set({
        loaded: true,
        error: false,
        flows,
        allRuns: runs,
        runs: groupRuns(runs),
        activeRun: activeRun ?? null,
        draft: draft && draft.stepCount > 0 ? draft : null,
        // A request already waiting in memory must survive a second load.
        openRequested: openId ?? get().openRequested ?? null,
      });
    } catch {
      set({ loaded: true, error: true });
    }
  },

  async refresh() {
    try {
      const [flows, runs, activeRun, draft] = await Promise.all([
        listFlows(),
        listRuns(),
        getActiveRun(),
        getDraft(),
      ]);
      set({
        error: false,
        flows,
        allRuns: runs,
        runs: groupRuns(runs),
        activeRun: activeRun ?? null,
        draft: draft && draft.stepCount > 0 ? draft : null,
      });
    } catch {
      set({ error: true });
    }
  },

  async saveDraft() {
    const { draft } = get();
    if (!draft) return null;
    const meta = await saveFlow({
      name: draft.name || 'Recorded flow',
      startUrl: draft.startUrl,
      steps: draft.steps,
    });
    await clearDraftStorage();
    await requestOpenFlow(meta.id);
    set({ draft: null, openRequested: meta.id });
    await get().refresh();
    return meta;
  },

  async discardDraft() {
    await clearDraftStorage();
    set({ draft: null });
  },

  clearOpenRequest() {
    set({ openRequested: null });
  },

  async deleteFlow(id) {
    await removeFlow(id);
    set((state) => ({
      flows: state.flows.filter((flow) => flow.id !== id),
      activeRun: state.activeRun?.flowId === id ? null : state.activeRun,
    }));
  },

  async duplicate(id) {
    const meta = await duplicateFlow(id);
    await get().refresh();
    return meta;
  },

  async exportFlow(id) {
    return exportFlow(id);
  },

  async importFlow(parsed, name) {
    const meta = await importSharedFlow(parsed, name);
    await get().refresh();
    return meta;
  },

  async updateFlags(id, patch) {
    const meta = await updateFlowFlags(id, patch);
    set((state) => ({
      flows: state.flows.map((flow) => (flow.id === id ? meta : flow)),
    }));
    return meta;
  },

  async runFlow(id, source = 'manual') {
    const response = await messageSW({ type: 'um_flow_run', flowId: id, source });
    if (response?.ok !== false) {
      set((state) => {
        const flow = state.flows.find((f) => f.id === id);
        return {
          activeRun: {
            flowId: id,
            name: flow?.name ?? '',
            i: 0,
            total: flow?.stepCount ?? 0,
            waiting: false,
            source,
          },
        };
      });
    }
    return response;
  },

  async stopFlow() {
    await messageSW({ type: 'um_flow_stop' });
    set({ activeRun: null });
  },

  async loadSteps(id) {
    const { getFlowForEdit } = await import('./flowsStorage.js');
    return getFlowForEdit(id);
  },

  async recordRun(result) {
    await recordRun(result);
    await get().refresh();
  },
}));

let _subscribed = false;

/** Subscribe to storage changes once (settings page mount). */
export function initFlowsStorageSync() {
  if (_subscribed) return;
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged?.addListener) return;
  _subscribed = true;

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' && area !== 'session') return;
    const relevant =
      Object.keys(changes).some(
        (key) =>
          key.startsWith('um_flow:') ||
          key === STORAGE_KEYS.FLOW_ORDER ||
          key === STORAGE_KEYS.FLOW_RUNS ||
          key === STORAGE_KEYS.FLOW_REC ||
          key === STORAGE_KEYS.FLOW_RUN,
      );
    if (relevant) useFlowsStore.getState().refresh().catch(() => {});
  });
}
