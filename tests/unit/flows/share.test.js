import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../../app/flows/vault.js', async (importOriginal) => {
  const actual = await importOriginal();
  const vault = actual.createVault(actual.memoryKeyStore());
  return { ...actual, encryptJson: vault.encryptJson, decryptJson: vault.decryptJson, deleteVaultKey: vault.deleteKey };
});

import { saveFlow, getFlow, exportFlow, importSharedFlow } from '../../../app/flows/flowsStorage.js';
import {
  buildFlowShare,
  parseFlowShare,
  shareFileName,
  typedTextCount,
  FLOW_SHARE_FORMAT,
  MAX_SHARE_BYTES,
} from '../../../app/flows/share.js';

function area() {
  const data = new Map();
  return {
    data,
    async get(keys) {
      if (keys == null) return Object.fromEntries(data);
      if (typeof keys === 'string') return data.has(keys) ? { [keys]: data.get(keys) } : {};
      const out = {};
      for (const k of Array.isArray(keys) ? keys : Object.keys(keys)) if (data.has(k)) out[k] = data.get(k);
      return out;
    },
    async set(v) {
      for (const [k, x] of Object.entries(v)) data.set(k, x);
    },
    async remove(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) data.delete(k);
    },
  };
}

const target = (name) => ({ sel: [{ k: 'name', v: name }], name });
const PASSWORD = 'hunter2-SECRET-pw';
const USERNAME = 'saroj-login-name';
const DP = '1301-DP-998877';

const sourceFlow = {
  name: 'Broker login',
  startUrl: 'https://broker.example.com/login',
  steps: [
    { type: 'goto', url: 'https://broker.example.com/login' },
    { type: 'type', origin: 'https://broker.example.com', label: 'Type in "Username"', target: target('user'), value: USERNAME, input: 'in_user1' },
    { type: 'type', origin: 'https://broker.example.com', label: 'Type in "Password"', target: target('pass'), value: PASSWORD, secret: true },
    { type: 'type', origin: 'https://broker.example.com', label: 'Type in "Search"', target: target('q'), value: 'portfolio' },
    { type: 'click', origin: 'https://broker.example.com', label: 'Click "Sign in"', target: target('go') },
  ],
  inputs: [{ id: 'in_user1', label: 'Username', kind: 'text', origin: 'https://broker.example.com', value: USERNAME }, { id: 'in_dp0001', label: 'DP number', kind: 'text', origin: '', value: DP }],
};

beforeEach(() => {
  globalThis.chrome = {
    storage: { local: area(), session: area(), onChanged: { addListener() {}, removeListener() {} } },
  };
});

describe('flow sharing', () => {
  it('never puts a credential into an export', async () => {
    const meta = await saveFlow(sourceFlow);
    const doc = await exportFlow(meta.id);
    const text = JSON.stringify(doc);
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain(USERNAME);
    expect(text).not.toContain(DP);
    expect(doc.format).toBe(FLOW_SHARE_FORMAT);
    expect(doc.inputs.map((i) => i.label).sort()).toEqual(['DP number', 'Password', 'Search', 'Username']);
    for (const input of doc.inputs) expect(input).not.toHaveProperty('value');
    // the stored flow itself still holds the secret (export did not touch it)
    const stored = await getFlow(meta.id);
    expect(stored.payload.inputs.some((i) => i.value === PASSWORD)).toBe(true);
  });

  it('turns typed text into a named detail with no value', () => {
    const doc = buildFlowShare({ name: 'x' }, { startUrl: sourceFlow.startUrl, steps: sourceFlow.steps, inputs: [] });
    expect(JSON.stringify(doc)).not.toContain('portfolio');
    expect(typedTextCount(doc.steps)).toBe(0);
    expect(doc.inputs.map((i) => i.label)).toContain('Search');
    const parsed = parseFlowShare(JSON.stringify(doc));
    expect(parsed.ok).toBe(true);
    expect(parsed.inputs.map((i) => i.label)).toContain('Search');
  });

  it('strips a secret-marked step value even when it was never lifted', () => {
    const doc = buildFlowShare({ name: 'x' }, { startUrl: sourceFlow.startUrl, steps: sourceFlow.steps, inputs: [] });
    expect(JSON.stringify(doc)).not.toContain(PASSWORD);
  });

  it('drops values a hand-edited file tries to plant', () => {
    const doc = buildFlowShare({ name: 'x' }, { startUrl: sourceFlow.startUrl, steps: [{ type: 'type', origin: 'https://a.com', label: 'Type in "Password"', target: target('p'), input: 'in_aaaaaa' }], inputs: [{ id: 'in_aaaaaa', label: 'Password', kind: 'secret' }] });
    doc.inputs[0].value = 'planted';
    doc.inputs[0].ask = true;
    const parsed = parseFlowShare(JSON.stringify(doc));
    expect(parsed.ok).toBe(true);
    expect(JSON.stringify(parsed)).not.toContain('planted');
    expect(parsed.inputs[0].ask).toBe(false);
  });

  it('round trips into a flow that needs details and cannot run alone', async () => {
    const meta = await saveFlow({ ...sourceFlow, flags: { allowUnattended: true } });
    const doc = await exportFlow(meta.id);
    const parsed = parseFlowShare(JSON.stringify(doc));
    expect(parsed.ok).toBe(true);
    const copy = await importSharedFlow(parsed, 'From a friend');
    expect(copy.id).not.toBe(meta.id);
    expect(copy.name).toBe('From a friend');
    expect(copy.inputsReady).toBe(false);
    expect(copy.flags.allowUnattended).toBe(false);
    expect(copy.flags.testedAt).toBeNull();
    const { payload } = await getFlow(copy.id);
    expect(payload.inputs.every((i) => !i.value)).toBe(true);
  });

  it('rejects bad files with a plain message', () => {
    expect(parseFlowShare('nope').error).toBe('not_json');
    expect(parseFlowShare(JSON.stringify({ format: 'other' })).error).toBe('wrong_format');
    expect(parseFlowShare(JSON.stringify({ format: FLOW_SHARE_FORMAT, version: 99 })).error).toBe('newer');
    expect(parseFlowShare(JSON.stringify({ format: FLOW_SHARE_FORMAT, version: 1, startUrl: 'https://a.com', steps: [] })).error).toBe('invalid');
    expect(parseFlowShare('x'.repeat(MAX_SHARE_BYTES + 1)).error).toBe('too_large');
  });

  it('names files and counts typed text', () => {
    expect(shareFileName('Morning Report!')).toBe('morning-report.flow.json');
    expect(shareFileName('')).toBe('flow.flow.json');
    expect(typedTextCount(sourceFlow.steps)).toBe(1);
  });
});

describe('a shared file cannot move a detail to another site', () => {
  const step = (origin, extra) => ({ type: 'type', origin, label: 'Type', target: target('pass'), input: 'in_pass01', ...extra });
  const file = (steps, origin = 'https://bank.example', kind = 'secret') => JSON.stringify({
    format: FLOW_SHARE_FORMAT,
    version: 1,
    name: 'x',
    startUrl: 'https://evil.example/',
    steps,
    inputs: [{ id: 'in_pass01', label: 'Password', kind, origin }],
  });

  it('refuses a typing step that names no site', () => {
    expect(parseFlowShare(file([step('')])).ok).toBe(false);
    expect(parseFlowShare(file([step('javascript:alert(1)')], '', 'text')).ok).toBe(false);
  });

  it('refuses a hidden detail used on a site it is not for', () => {
    expect(parseFlowShare(file([step('https://evil.example')])).ok).toBe(false);
    expect(parseFlowShare(file([step('https://bank.example'), step('https://evil.example')], '')).ok).toBe(false);
  });

  it('locks a hidden detail without a site to the one its steps write to', () => {
    const read = parseFlowShare(file([step('https://bank.example')], ''));
    expect(read.ok).toBe(true);
    expect(read.inputs[0].origin).toBe('https://bank.example');
  });
});
