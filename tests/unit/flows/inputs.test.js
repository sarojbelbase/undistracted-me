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
  liftSecrets,
  redactInputs,
  mergeInputValues,
  inputsReady,
  needsYou,
  resolveLeaf,
  usedInputIds,
  mapSteps,
} from '../../../app/flows/inputs.js';
import { normalizeFlow, normalizeInput, normalizeMeta, unattendedBlockers, MAX_INPUTS } from '../../../app/flows/schema.js';
import {
  saveFlow,
  getFlow,
  getFlowForEdit,
  getFlowMeta,
  markTested,
  duplicateFlow,
  canRunFlowUnattended,
} from '../../../app/flows/flowsStorage.js';

const ORIGIN = 'https://meroshare.cdsc.com.np';
const TARGET = { sel: [{ k: 'id', v: '#pw' }], tag: 'input', name: 'Password' };

const goto = { type: 'goto', url: `${ORIGIN}/`, origin: ORIGIN, label: 'Open meroshare' };
const typeSecret = (value = 'hunter2') => ({
  type: 'type',
  origin: ORIGIN,
  label: 'Type in "Password"',
  target: TARGET,
  value,
  secret: true,
});
const typePlain = {
  type: 'type',
  origin: ORIGIN,
  label: 'Type in "Username"',
  target: { sel: [{ k: 'id', v: '#user' }], tag: 'input', name: 'Username' },
  value: 'saroj',
};

describe('liftSecrets', () => {
  it('moves a recorded password into a hidden input and drops the step value', () => {
    const { steps, inputs } = liftSecrets([goto, typeSecret()]);
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({ label: 'Password', kind: 'secret', origin: ORIGIN, ask: false, value: 'hunter2' });
    expect(steps[1].input).toBe(inputs[0].id);
    expect(steps[1]).not.toHaveProperty('value');
    expect(steps[1]).not.toHaveProperty('secret');
  });

  it('leaves ordinary typed values alone and is idempotent', () => {
    const first = liftSecrets([goto, typePlain, typeSecret()]);
    expect(first.steps[1].value).toBe('saroj');
    const second = liftSecrets(first.steps, first.inputs);
    expect(second.inputs).toHaveLength(1);
    expect(second.steps).toEqual(first.steps);
  });

  it('gives two passwords different labels', () => {
    const { inputs } = liftSecrets([typeSecret('a'), typeSecret('b')]);
    expect(inputs.map((i) => i.label)).toEqual(['Password', 'Password 2']);
  });

  it('lifts a password inside a nested block', () => {
    const block = { type: 'each', body: [typeSecret()] };
    const { steps, inputs } = liftSecrets([block]);
    expect(inputs).toHaveLength(1);
    expect(steps[0].body[0].input).toBe(inputs[0].id);
  });
});

describe('normalization', () => {
  it('keeps a bound step only when its input exists', () => {
    const { steps, inputs } = liftSecrets([goto, typeSecret()]);
    const ok = normalizeFlow({ v: 1, startUrl: `${ORIGIN}/`, steps, inputs });
    expect(ok.steps).toHaveLength(2);
    expect(ok.inputs).toHaveLength(1);
    const orphan = normalizeFlow({ v: 1, startUrl: `${ORIGIN}/`, steps, inputs: [] });
    expect(orphan.steps).toHaveLength(1);
  });

  it('drops an input with no label and caps the list', () => {
    expect(normalizeInput({ id: 'in_abc', label: '   ' })).toBeNull();
    const many = Array.from({ length: MAX_INPUTS + 5 }, (_, n) => ({ label: `Detail ${n}` }));
    const flow = normalizeFlow({ v: 1, startUrl: `${ORIGIN}/`, steps: [goto], inputs: many });
    expect(flow.inputs).toHaveLength(MAX_INPUTS);
  });

  it('normalizes kind, hint and origin', () => {
    const input = normalizeInput({ label: 'DP number', hint: '  Your   broker   ', kind: 'bogus', origin: `${ORIGIN}/login` });
    expect(input).toMatchObject({ kind: 'text', hint: 'Your broker', origin: ORIGIN, ask: false });
  });

  it('adds input counts to meta and defaults to ready', () => {
    const meta = normalizeMeta({ id: 'f1', name: 'x', inputCount: 3, inputsReady: false, needsYou: true }, 'f1');
    expect(meta).toMatchObject({ inputCount: 3, inputsReady: false, needsYou: true });
    expect(normalizeMeta({ id: 'f2', name: 'y' }, 'f2')).toMatchObject({ inputCount: 0, inputsReady: true, needsYou: false });
  });

  it('lists blockers, most useful fix first', () => {
    expect(unattendedBlockers({ inputsReady: false, needsYou: true, flags: {} })).toEqual([
      'missing_details',
      'needs_you',
      'untested',
    ]);
    expect(unattendedBlockers({ flags: { testedAt: 1 } })).toEqual([]);
  });
});

describe('redact, merge and ready', () => {
  const stored = [
    { id: 'in_a', label: 'Password', hint: '', kind: 'secret', origin: ORIGIN, ask: false, value: 'hunter2' },
    { id: 'in_b', label: 'Username', hint: '', kind: 'text', origin: ORIGIN, ask: false, value: 'saroj' },
  ];

  it('hides secret values and keeps plain ones', () => {
    const [secret, plain] = redactInputs(stored);
    expect(secret).not.toHaveProperty('value');
    expect(secret.hasValue).toBe(true);
    expect(plain.value).toBe('saroj');
  });

  it('keeps the stored secret when the editor never touched it', () => {
    const merged = mergeInputValues(redactInputs(stored), stored);
    expect(merged[0].value).toBe('hunter2');
    expect(merged[0]).not.toHaveProperty('hasValue');
  });

  it('replaces or clears a secret when the editor sets a value', () => {
    const next = redactInputs(stored);
    next[0] = { ...next[0], value: 'new-pass' };
    expect(mergeInputValues(next, stored)[0].value).toBe('new-pass');
    next[0] = { ...next[0], value: '' };
    expect(mergeInputValues(next, stored)[0].value).toBe('');
  });

  it('does not invent a value for a new input', () => {
    const merged = mergeInputValues([{ id: 'in_new', label: 'New', kind: 'text' }], stored);
    expect(merged[0]).not.toHaveProperty('value');
  });

  it('is ready only when every non-ask input has a value', () => {
    expect(inputsReady(stored)).toBe(true);
    expect(inputsReady([{ ...stored[0], value: undefined }])).toBe(false);
    expect(inputsReady([{ ...stored[0], value: undefined, ask: true }])).toBe(true);
    expect(inputsReady([])).toBe(true);
  });

  it('finds used inputs and flags flows that need the user', () => {
    const steps = [{ type: 'if', then: [{ type: 'type', input: 'in_a' }], else: [] }];
    expect([...usedInputIds(steps)]).toEqual(['in_a']);
    expect(needsYou({ steps: [goto], inputs: [{ ask: true }] })).toBe(true);
    expect(needsYou({ steps: [{ type: 'handoff' }], inputs: [] })).toBe(true);
    expect(needsYou({ steps: [goto], inputs: stored })).toBe(false);
  });

  it('maps a nested tree without mutating it', () => {
    const tree = [{ type: 'each', body: [{ type: 'click' }] }];
    const out = mapSteps(tree, (s) => (s.type === 'click' ? { ...s, label: 'x' } : s));
    expect(out[0].body[0].label).toBe('x');
    expect(tree[0].body[0]).not.toHaveProperty('label');
  });
});

describe('resolveLeaf', () => {
  const input = { id: 'in_a', label: 'Password', kind: 'secret', origin: ORIGIN, ask: false, value: 'hunter2' };
  const step = { type: 'type', origin: ORIGIN, input: 'in_a', target: TARGET };

  it('plays a plain step as is', () => {
    expect(resolveLeaf(typePlain, [])).toEqual({ mode: 'play', step: typePlain });
  });

  it('fills the saved value and drops the reference', () => {
    const out = resolveLeaf(step, [input]);
    expect(out.mode).toBe('play');
    expect(out.step.value).toBe('hunter2');
    expect(out.step).not.toHaveProperty('input');
  });

  it('asks when the input is "ask every time" or empty', () => {
    expect(resolveLeaf(step, [{ ...input, ask: true }])).toEqual({ mode: 'ask', label: 'Enter Password' });
    expect(resolveLeaf(step, [{ ...input, value: undefined }]).mode).toBe('ask');
  });

  it('fails when the input is gone or locked to another site', () => {
    expect(resolveLeaf(step, [])).toEqual({ mode: 'fail', reason: 'input_missing' });
    expect(resolveLeaf({ ...step, origin: '' }, [input]).mode).toBe('fail');
    expect(resolveLeaf({ ...step, origin: 'https://evil.example' }, [input])).toEqual({
      mode: 'fail',
      reason: 'input_site',
    });
  });
});

describe('flows storage with inputs', () => {
  let local;
  beforeEach(() => {
    const data = new Map();
    local = {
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
    globalThis.chrome = { storage: { local, session: { ...local, data: new Map() }, onChanged: { addListener() {}, removeListener() {} } } };
  });

  const recorded = () => ({
    name: 'MeroShare',
    startUrl: `${ORIGIN}/`,
    steps: [goto, typePlain, typeSecret()],
  });

  it('encrypts a recorded password and keeps it out of plaintext storage', async () => {
    const meta = await saveFlow(recorded());
    expect(meta.inputCount).toBe(1);
    expect(meta.inputsReady).toBe(true);
    expect(JSON.stringify([...local.data.entries()])).not.toContain('hunter2');
    const { payload } = await getFlow(meta.id);
    expect(payload.inputs[0].value).toBe('hunter2');
    expect(payload.steps[2].input).toBe(payload.inputs[0].id);
    expect(payload.steps[2]).not.toHaveProperty('value');
  });

  it('never hands a hidden value to the editor', async () => {
    const meta = await saveFlow(recorded());
    const { payload } = await getFlowForEdit(meta.id);
    expect(payload.inputs[0]).not.toHaveProperty('value');
    expect(payload.inputs[0].hasValue).toBe(true);
    expect(JSON.stringify(payload)).not.toContain('hunter2');
  });

  it('keeps the stored password when the editor saves without touching it', async () => {
    const meta = await saveFlow(recorded());
    const { payload } = await getFlowForEdit(meta.id);
    await saveFlow({ ...payload, id: meta.id, name: 'MeroShare' });
    const stored = (await getFlow(meta.id)).payload;
    expect(stored.inputs[0].value).toBe('hunter2');
  });

  it('keeps the stored details when a caller sends steps without inputs', async () => {
    const meta = await saveFlow(recorded());
    const { payload } = await getFlowForEdit(meta.id);
    await saveFlow({ id: meta.id, name: 'MeroShare', startUrl: payload.startUrl, steps: payload.steps });
    const stored = (await getFlow(meta.id)).payload;
    expect(stored.steps).toHaveLength(3);
    expect(stored.inputs[0].value).toBe('hunter2');
  });

  it('marks a flow not ready when a detail has no value', async () => {
    const meta = await saveFlow({
      ...recorded(),
      steps: [goto, { ...typePlain, value: undefined, input: 'in_dp' }],
      inputs: [{ id: 'in_dp', label: 'DP number', kind: 'text', origin: ORIGIN }],
    });
    expect(meta.inputsReady).toBe(false);
    expect(unattendedBlockers(meta)).toContain('missing_details');
  });

  it('only lets a tested, ready, self-contained flow run on its own', async () => {
    const meta = await saveFlow(recorded());
    await markTested(meta.id);
    const on = await saveFlow({
      ...(await getFlowForEdit(meta.id)).payload,
      id: meta.id,
      name: 'MeroShare',
      flags: { allowUnattended: true },
    });
    expect(on.flags.allowUnattended).toBe(true);
    expect(await canRunFlowUnattended(meta.id)).toBe(true);

    const { payload } = await getFlowForEdit(meta.id);
    const asks = await saveFlow({
      ...payload,
      id: meta.id,
      name: 'MeroShare',
      inputs: payload.inputs.map((i) => ({ ...i, ask: true })),
      flags: { allowUnattended: true },
    });
    expect(asks.needsYou).toBe(true);
    expect(asks.flags.allowUnattended).toBe(false);
    expect(await canRunFlowUnattended(meta.id)).toBe(false);
  });

  it('forgets the test when the steps change', async () => {
    const meta = await saveFlow(recorded());
    await markTested(meta.id);
    expect((await getFlowMeta(meta.id)).flags.testedAt).toBeTruthy();
    const { payload } = await getFlowForEdit(meta.id);
    const edited = await saveFlow({
      ...payload,
      id: meta.id,
      name: 'MeroShare',
      steps: [...payload.steps, { type: 'wait', ms: 500 }],
    });
    expect(edited.flags.testedAt).toBeNull();
  });

  it('keeps the test when only the name changes', async () => {
    const meta = await saveFlow(recorded());
    await markTested(meta.id);
    const { payload } = await getFlowForEdit(meta.id);
    const renamed = await saveFlow({ ...payload, id: meta.id, name: 'MeroShare daily' });
    expect(renamed.flags.testedAt).toBeTruthy();
  });

  it('copies inputs when duplicating, still bound to the copied steps', async () => {
    const meta = await saveFlow(recorded());
    const copy = await duplicateFlow(meta.id);
    const { payload } = await getFlow(copy.id);
    expect(payload.inputs).toHaveLength(1);
    expect(payload.inputs[0].value).toBe('hunter2');
    expect(payload.steps[2].input).toBe(payload.inputs[0].id);
  });
});
