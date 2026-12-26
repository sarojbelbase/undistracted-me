import { describe, it, expect, beforeEach, vi } from 'vitest';
import { runManualRoutine, runRoutineActions } from '../../../app/profiles/routinesRuntime.js';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore.js';

const routine = { id: 'rout_1', actions: [{ type: 'runFlow', params: { flowId: 'f_1' } }] };

describe('runFlow action source', () => {
  let send;
  beforeEach(() => {
    send = vi.fn();
    globalThis.chrome = { runtime: { sendMessage: send, lastError: undefined } };
  });

  it('is a manual run when the user pressed Run', async () => {
    const [result] = await runManualRoutine(routine);
    expect(result).toMatchObject({ type: 'runFlow', ok: true });
    expect(send.mock.calls[0][0]).toEqual({ type: 'um_flow_run', flowId: 'f_1', source: 'manual' });
  });

  it('is unattended for any other trigger', async () => {
    await runRoutineActions(routine);
    expect(send.mock.calls[0][0]).toEqual({ type: 'um_flow_run', flowId: 'f_1', source: 'routine' });
  });

  it('reports a missing flow without sending anything', async () => {
    const [result] = await runManualRoutine({ id: 'r', actions: [{ type: 'runFlow', params: {} }] });
    expect(result).toMatchObject({ ok: false, detail: 'No flow selected' });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('activateProfile action', () => {
  const switchTo = vi.fn(async () => true);
  const activate = (profileId) => ({ type: 'activateProfile', params: { profileId } });

  beforeEach(() => {
    switchTo.mockClear();
    useProfilesStore.setState({ profiles: [{ id: 'home' }, { id: 'work' }], activeId: 'home', switchTo });
  });

  it('switches last, whatever its position', async () => {
    const results = await runRoutineActions({
      id: 'r',
      actions: [activate('work'), { type: 'embedUrl', params: { url: 'https://example.com/' } }],
    });
    expect(results.map((r) => r.type)).toEqual(['embedUrl', 'activateProfile']);
    expect(switchTo).toHaveBeenCalledWith('work', { source: 'routine' });
  });

  it('fails for an unknown profile', async () => {
    const [result] = await runRoutineActions({ id: 'r', actions: [activate('gone')] });
    expect(result).toMatchObject({ ok: false, detail: 'Unknown profile' });
    expect(switchTo).not.toHaveBeenCalled();
  });

  it('is done already for the profile in use', async () => {
    const [result] = await runRoutineActions({ id: 'r', actions: [activate('home')] });
    expect(result.ok).toBe(true);
    expect(switchTo).not.toHaveBeenCalled();
  });
});

describe('openTabGroup action', () => {
  it('groups the sites without asking for the tab groups permission', async () => {
    let id = 0;
    const group = vi.fn(async () => 7);
    globalThis.chrome = { runtime: {}, tabs: { create: vi.fn(async () => ({ id: ++id })), group } };
    const [result] = await runManualRoutine({
      id: 'r',
      actions: [{ type: 'openTabGroup', params: { urls: ['https://a.example/', 'https://b.example/'], title: 'Morning' } }],
    });
    expect(result).toMatchObject({ ok: true, detail: '2 tabs' });
    expect(group).toHaveBeenCalledWith({ tabIds: [1, 2] });
  });
});
