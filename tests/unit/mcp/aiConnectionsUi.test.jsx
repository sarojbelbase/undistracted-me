/**
 * UI contract for the AI access tab (T5): the five connection states,
 * pairing and forgetting through the same `um_mcp` write, humanized activity
 * and locked change chips under "Read only". chrome.storage.local is faked and
 * left installed, because the hooks read it in effects on unmount.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { AiConnections } from '../../../app/components/settings/AiConnections.jsx';
import { deriveConnection, BRIDGE_COMMANDS } from '../../../app/components/settings/ai/mcpCopy.js';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys.js';

function installChrome({ config, activity = [], status } = {}) {
  const store = {
    [STORAGE_KEYS.MCP]: config,
    [STORAGE_KEYS.MCP_ACTIVITY]: activity,
    [STORAGE_KEYS.MCP_STATUS]: status,
  };
  const listeners = new Set();
  const set = (obj) => {
    for (const [k, v] of Object.entries(obj)) {
      const oldValue = store[k];
      store[k] = v;
      listeners.forEach((l) => l({ [k]: { oldValue, newValue: v } }, 'local'));
    }
    return Promise.resolve();
  };
  globalThis.chrome = {
    storage: {
      local: {
        get: (key) => Promise.resolve({ [key]: store[key] }),
        set,
      },
      onChanged: {
        addListener: (f) => listeners.add(f),
        removeListener: (f) => listeners.delete(f),
      },
    },
    permissions: { request: () => Promise.resolve(true) },
  };
  return store;
}

const CONFIG = { enabled: true, token: 'abc', allowWrites: false, groups: {} };

describe('deriveConnection', () => {
  it('maps the five states', () => {
    expect(deriveConnection({ enabled: false, token: 'a' }, null)).toBe('off');
    expect(deriveConnection({ enabled: true, token: '' }, null)).toBe('needs-pairing');
    expect(deriveConnection({ enabled: true, token: 'a' }, null)).toBe('waiting');
    expect(deriveConnection({ enabled: true, token: 'a' }, { state: 'connected' })).toBe('connected');
    expect(deriveConnection({ enabled: true, token: 'a' }, { state: 'error' })).toBe('error');
  });
});

describe('AiConnections', () => {
  const STATES = [
    {
      name: 'off',
      config: { enabled: false, token: '', allowWrites: false, groups: {} },
      status: null,
      title: 'Off',
      line: 'AI access is off.',
    },
    {
      name: 'needs pairing',
      config: { enabled: true, token: '', allowWrites: false, groups: {} },
      status: null,
      title: 'Almost there',
      line: 'This browser is not paired with the bridge yet.',
    },
    {
      name: 'waiting',
      config: CONFIG,
      status: null,
      title: 'Waiting for your AI app',
      line: 'This browser is paired and waiting for the bridge.',
    },
    {
      name: 'connected',
      config: CONFIG,
      status: { state: 'connected', port: 51234, since: Date.now() - 60000 },
      title: 'Connected',
      line: 'This browser is connected to the bridge.',
    },
    {
      name: 'error',
      config: CONFIG,
      status: { state: 'error' },
      title: 'Could not reach the bridge',
      line: 'This browser could not reach the bridge.',
    },
  ];

  it.each(STATES)('renders the $name state', async ({ config, status, title, line }) => {
    installChrome({ config, status });
    render(<AiConnections />);
    await waitFor(() => expect(screen.getByText(title)).toBeTruthy());
    expect(screen.getByRole('img', { name: line })).toBeTruthy();
  });

  it('hides setup while off', async () => {
    installChrome({ config: { enabled: false, token: '', allowWrites: false, groups: {} } });
    render(<AiConnections />);
    await waitFor(() => expect(screen.getByText('Off')).toBeTruthy());
    expect(screen.queryByText('Set up')).toBeNull();
  });

  it('makes the access section inert while off', async () => {
    installChrome({ config: { enabled: false, token: '', allowWrites: false, groups: {} } });
    render(<AiConnections />);
    await waitFor(() =>
      expect(document.querySelector('.um-ai__access').hasAttribute('inert')).toBe(true),
    );
  });

  it('shows connected with the time it started, not the port', async () => {
    installChrome({
      config: CONFIG,
      status: { state: 'connected', port: 51234, since: Date.now() - 60000 },
    });
    render(<AiConnections />);
    await waitFor(() => expect(screen.getByText('Connected')).toBeTruthy());
    expect(screen.queryByText(/51234/)).toBeNull();
    expect(screen.getByText(/Since /)).toBeTruthy();
  });

  const openSetup = async (name = 'Set up') => {
    fireEvent.click(await screen.findByRole('button', { name }));
    return screen.getByRole('dialog', { name: 'Set up AI access' });
  };

  it('copies the pairing command and announces Copied', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    installChrome({ config: { ...CONFIG, token: '' } });
    render(<AiConnections />);
    await openSetup();
    fireEvent.click(screen.getByRole('button', { name: /Copy pairing command/i }));
    expect(writeText).toHaveBeenCalledWith(BRIDGE_COMMANDS.pair);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy());
  });

  it('pairs through the same storage write, then leads to the AI app', async () => {
    const store = installChrome({ config: { ...CONFIG, token: '' } });
    render(<AiConnections />);
    await openSetup();
    const next = screen.getByRole('button', { name: 'Next: Your AI app' });
    expect(next).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Pairing code'), { target: { value: 'tok-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pair' }));
    await waitFor(() => expect(store[STORAGE_KEYS.MCP].token).toBe('tok-1'));
    await waitFor(() => expect(next).toBeEnabled());
    fireEvent.click(next);
    expect(await screen.findByLabelText('Claude Desktop config')).toHaveTextContent('mcpServers');
    fireEvent.click(screen.getByRole('radio', { name: 'Cursor and others' }));
    expect(screen.getByLabelText('Run command')).toHaveTextContent(BRIDGE_COMMANDS.run);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the old pairing while a new code is asked for', async () => {
    const store = installChrome({ config: CONFIG });
    render(<AiConnections />);
    await openSetup('Show steps');
    fireEvent.click(screen.getByRole('button', { name: 'Pair again' }));
    expect(screen.getByLabelText('Pairing code')).toHaveValue('');
    expect(store[STORAGE_KEYS.MCP].token).toBe('abc');
  });

  it('forgets only after asking once more', async () => {
    const store = installChrome({ config: CONFIG });
    render(<AiConnections />);
    const forget = await screen.findByRole('button', { name: 'Forget this pairing' });
    fireEvent.click(forget);
    expect(store[STORAGE_KEYS.MCP].token).toBe('abc');
    fireEvent.click(forget);
    await waitFor(() => expect(store[STORAGE_KEYS.MCP].token).toBe(''));
    expect(screen.getByRole('button', { name: 'Set up' })).toBeTruthy();
  });

  it('shows humanized activity, never raw tool names', async () => {
    installChrome({
      config: CONFIG,
      status: { state: 'connected' },
      activity: [{ tool: 'save_to_pocket', time: Date.now(), ok: true }],
    });
    render(<AiConnections />);
    await waitFor(() => expect(screen.getByText('Saved to Pocket')).toBeTruthy());
    expect(screen.queryByText(/save_to_pocket/)).toBeNull();
  });

  it('locks change chips while read only', async () => {
    installChrome({ config: { ...CONFIG, allowWrites: false } });
    render(<AiConnections />);
    await waitFor(() => expect(screen.getByText('Make changes')).toBeTruthy());
    const locked = document.querySelectorAll('.um-cap--change.is-locked');
    expect(locked.length).toBe(3);
  });
});

describe('AiConnections on the web build', () => {
  it('greys out the feature and disables the switch', () => {
    delete globalThis.chrome;
    render(<AiConnections />);
    expect(screen.getByText('Only in the browser extension')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'AI access' })).toBeDisabled();
    expect(document.querySelector('.um-ai__body').hasAttribute('inert')).toBe(true);
  });
});
