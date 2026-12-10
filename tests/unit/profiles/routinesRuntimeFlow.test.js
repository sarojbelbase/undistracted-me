import { describe, it, expect, beforeEach, vi } from 'vitest';
import { runManualRoutine, runRoutineActions } from '../../../app/profiles/routinesRuntime.js';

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
