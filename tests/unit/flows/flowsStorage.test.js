import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../../app/flows/vault.js', async (importOriginal) => {
  const actual = await importOriginal();
  const vault = actual.createVault(actual.memoryKeyStore());
  return {
    ...actual,
    encryptJson: vault.encryptJson,
    decryptJson: vault.decryptJson,
    deleteVaultKey: vault.deleteKey,
  };
});

import {
  listFlows,
  getFlow,
  getFlowMeta,
  saveFlow,
  updateFlowFlags,
  markTested,
  removeFlow,
  duplicateFlow,
  canRunFlowUnattended,
  listRuns,
  recordRun,
  getDraft,
  saveDraft,
  clearDraft,
  getActiveRun,
  setActiveRun,
  clearActiveRun,
  requestOpenFlow,
  takeOpenRequest,
  deleteAllFlows,
  FlowError,
} from '../../../app/flows/flowsStorage.js';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys.js';

function area() {
  const data = new Map();
  return {
    data,
    async get(keys) {
      if (keys == null) return Object.fromEntries(data);
      if (typeof keys === 'string') return data.has(keys) ? { [keys]: data.get(keys) } : {};
      if (Array.isArray(keys)) {
        const out = {};
        for (const key of keys) if (data.has(key)) out[key] = data.get(key);
        return out;
      }
      const out = {};
      for (const [key, fallback] of Object.entries(keys)) out[key] = data.has(key) ? data.get(key) : fallback;
      return out;
    },
    async set(values) {
      for (const [key, value] of Object.entries(values)) data.set(key, value);
    },
    async remove(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
    },
  };
}

const local = area();
const session = area();

beforeEach(() => {
  local.data.clear();
  session.data.clear();
  globalThis.chrome = {
    storage: {
      local,
      session,
      onChanged: { addListener() {}, removeListener() {} },
    },
  };
});

const baseFlow = {
  name: 'Morning report',
  startUrl: 'https://example.com/login',
  steps: [
    { type: 'goto', url: 'https://example.com/login', origin: 'https://example.com', label: 'Open example.com' },
    {
      type: 'click',
      origin: 'https://example.com',
      label: 'Click "Sign in"',
      target: { sel: [{ k: 'id', v: '#signin' }], tag: 'button', name: 'Sign in' },
    },
  ],
};

describe('flowsStorage', () => {
  it('saves, lists and decrypts a flow', async () => {
    const meta = await saveFlow(baseFlow);
    expect(meta.stepCount).toBe(2);
    expect(meta.name).toBe('Morning report');
    expect(local.data.has(STORAGE_KEYS.flowKey(meta.id))).toBe(true);
    expect(local.data.get(STORAGE_KEYS.FLOW_ORDER)).toEqual([meta.id]);

    const flows = await listFlows();
    expect(flows).toHaveLength(1);
    const { payload } = await getFlow(meta.id);
    expect(payload.startUrl).toBe('https://example.com/login');
    expect(payload.steps).toHaveLength(2);
  });

  it('counts nested steps when reporting stepCount', async () => {
    const target = { sel: [{ k: 'id', v: '#signin' }], tag: 'button', name: 'Sign in' };
    const meta = await saveFlow({
      name: 'Branchy',
      startUrl: 'https://example.com/login',
      steps: [
        {
          type: 'if',
          origin: 'https://example.com',
          label: 'If present',
          condition: { kind: 'exists', target },
          then: [{ type: 'click', target }, { type: 'wait', ms: 1000 }],
          else: [],
        },
      ],
    });
    expect(meta.stepCount).toBe(3);
  });

  it('stores no plaintext step content in the record', async () => {
    const meta = await saveFlow(baseFlow);
    const raw = JSON.stringify(local.data.get(STORAGE_KEYS.flowKey(meta.id)));
    expect(raw).not.toContain('Sign in');
    expect(raw).not.toContain('example.com/login');
    expect(raw).toContain('"enc"');
  });

  it('updates an existing flow in place and keeps createdAt', async () => {
    const first = await saveFlow(baseFlow);
    const second = await saveFlow({ id: first.id, ...baseFlow, name: 'Renamed' });
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(first.createdAt);
    expect(second.name).toBe('Renamed');
    expect(await listFlows()).toHaveLength(1);
  });

  it('rejects a payload over the size cap', async () => {
    const steps = Array.from({ length: 200 }, () => ({
      type: 'type',
      origin: 'https://example.com',
      target: { sel: [{ k: 'id', v: '#field' }], tag: 'input' },
      value: 'x'.repeat(2000),
    }));
    await expect(saveFlow({ ...baseFlow, steps })).rejects.toMatchObject({ code: 'too_large' });
  });

  it('updates flags and only unlocks unattended after a test', async () => {
    const meta = await saveFlow(baseFlow);
    expect(await canRunFlowUnattended(meta.id)).toBe(false);
    await updateFlowFlags(meta.id, { allowUnattended: true });
    expect(await canRunFlowUnattended(meta.id)).toBe(false);
    await markTested(meta.id);
    expect(await canRunFlowUnattended(meta.id)).toBe(true);
  });

  it('removes a flow and its order entry', async () => {
    const meta = await saveFlow(baseFlow);
    await removeFlow(meta.id);
    expect(local.data.has(STORAGE_KEYS.flowKey(meta.id))).toBe(false);
    expect(local.data.get(STORAGE_KEYS.FLOW_ORDER)).toEqual([]);
  });

  it('duplicates a flow with fresh step ids', async () => {
    const meta = await saveFlow(baseFlow);
    const copy = await duplicateFlow(meta.id);
    expect(copy.id).not.toBe(meta.id);
    const { payload } = await getFlow(copy.id);
    expect(payload.steps[1].id).toMatch(/^s_/);
    expect(await listFlows()).toHaveLength(2);
  });

  it('records runs newest first and caps history', async () => {
    const meta = await saveFlow(baseFlow);
    for (let i = 0; i < 35; i += 1) {
      await recordRun({ flowId: meta.id, ok: i % 2 === 0, at: 1000 + i, ms: 10 });
    }
    const runs = await listRuns();
    expect(runs).toHaveLength(30);
    expect(runs[0].at).toBe(1034);
    expect(runs[0]).not.toHaveProperty('value');
  });

  it('keeps the recorder draft in the session area', async () => {
    await saveDraft({ name: 'Draft', startUrl: 'https://example.com', steps: [{ type: 'click' }] });
    expect(session.data.has(STORAGE_KEYS.FLOW_REC)).toBe(true);
    expect(local.data.has(STORAGE_KEYS.FLOW_REC)).toBe(false);
    expect((await getDraft()).stepCount).toBe(1);
    await clearDraft();
    expect(await getDraft()).toBeNull();
  });

  it('tracks the active run in session and clears it', async () => {
    await setActiveRun({ flowId: 'f_1', i: 2 });
    expect(await getActiveRun()).toMatchObject({ flowId: 'f_1', i: 2 });
    await clearActiveRun();
    expect(await getActiveRun()).toBeNull();
  });

  it('hands an open request to the Flows tab once', async () => {
    await requestOpenFlow('f_1');
    expect(await takeOpenRequest()).toBe('f_1');
    expect(await takeOpenRequest()).toBeNull();
  });

  it('delete all removes every flow key, order, runs, session state', async () => {
    const meta = await saveFlow(baseFlow);
    await recordRun({ flowId: meta.id, ok: true });
    await setActiveRun({ flowId: meta.id });
    await deleteAllFlows();
    const remaining = [...local.data.keys()].filter((k) => k.startsWith('um_flow'));
    expect(remaining).toEqual([]);
    expect(session.data.size).toBe(0);
    expect(await listFlows()).toEqual([]);
  });

  it('throws a typed error when storage is unavailable', async () => {
    delete globalThis.chrome;
    await expect(saveFlow(baseFlow)).rejects.toBeInstanceOf(FlowError);
    expect(await getFlowMeta('x')).toBeNull();
  });
});

describe('open request expiry', () => {
  it('opens a fresh request once and never again', async () => {
    await requestOpenFlow('f_1', 1_000);
    expect(await takeOpenRequest(1_000 + 5_000)).toBe('f_1');
    expect(await takeOpenRequest(1_000 + 6_000)).toBeNull();
  });

  it('ignores a stale request so the editor does not pop open days later', async () => {
    await requestOpenFlow('f_1', 1_000);
    expect(await takeOpenRequest(1_000 + 10 * 60 * 1000)).toBeNull();
    expect(local.data.has(STORAGE_KEYS.FLOW_OPEN)).toBe(false); // cleared either way
  });

  it('treats a legacy plain-string request as stale', async () => {
    local.data.set(STORAGE_KEYS.FLOW_OPEN, 'f_old');
    expect(await takeOpenRequest()).toBeNull();
  });
});
