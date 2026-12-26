/**
 * A new tab asks the worker to reach the AI app at once. Without it the worker
 * tries only once a minute, so the first question after opening the app failed.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createChromeMock, loadWorker, settle } from '../bg/chromeMock';
import { wakeMcpBridge } from '../../../app/mcp/wake';

const ensureMcpConnection = vi.fn(() => Promise.resolve());
vi.mock('../../../app/mcp/bridge.js', () => ({ ensureMcpConnection: (...args) => ensureMcpConnection(...args) }));

const stubChrome = (um_mcp) => {
  const sendMessage = vi.fn(() => Promise.resolve());
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    storage: { local: { get: vi.fn(() => Promise.resolve(um_mcp ? { um_mcp } : {})) } },
  });
  return sendMessage;
};

afterEach(() => {
  vi.unstubAllGlobals();
  ensureMcpConnection.mockClear();
});

describe('waking the AI access connection from a new tab', () => {
  it('asks the worker when AI access is on', async () => {
    const sendMessage = stubChrome({ enabled: true });
    await wakeMcpBridge();
    expect(sendMessage).toHaveBeenCalledWith({ type: 'MCP_WAKE' });
  });

  it('leaves the worker asleep when AI access is off or never set up', async () => {
    for (const config of [{ enabled: false }, undefined]) {
      const sendMessage = stubChrome(config);
      await wakeMcpBridge();
      expect(sendMessage).not.toHaveBeenCalled();
    }
  });

  it('does nothing where there is no extension', async () => {
    vi.stubGlobal('chrome', undefined);
    await expect(wakeMcpBridge()).resolves.toBeUndefined();
  });

  it('makes the worker connect', async () => {
    const mock = createChromeMock({ local: {} });
    await loadWorker(mock);
    ensureMcpConnection.mockClear();
    mock.message({ type: 'MCP_WAKE' });
    await settle();
    expect(ensureMcpConnection).toHaveBeenCalledTimes(1);
  });
});
