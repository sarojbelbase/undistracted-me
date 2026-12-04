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

  it('shows connected with port and since time', async () => {
    installChrome({
      config: CONFIG,
      status: { state: 'connected', port: 51234, since: Date.now() - 60000 },
    });
    render(<AiConnections />);
    await waitFor(() => expect(screen.getByText('Connected')).toBeTruthy());
    expect(screen.getByText(/port 51234/)).toBeTruthy();
    expect(screen.getByText(/since /)).toBeTruthy();
  });

  it('copies the pairing command and announces Copied', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    installChrome({ config: { ...CONFIG, token: '' } });
    render(<AiConnections />);
    fireEvent.click(await screen.findByRole('button', { name: /Copy pairing command/i }));
    expect(writeText).toHaveBeenCalledWith(BRIDGE_COMMANDS.pair);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy());
  });

  it('pairs through the same storage write', async () => {
    const store = installChrome({ config: { ...CONFIG, token: '' } });
    render(<AiConnections />);
    await waitFor(() => expect(screen.getByLabelText('Pairing code')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Pairing code'), { target: { value: 'tok-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pair' }));
    await waitFor(() => expect(store[STORAGE_KEYS.MCP].token).toBe('tok-1'));
  });

  it('forgets only after the inline confirm', async () => {
    const store = installChrome({ config: CONFIG });
    render(<AiConnections />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Forget/ })).toBeTruthy());
    expect(store[STORAGE_KEYS.MCP].token).toBe('abc');
    fireEvent.click(screen.getByRole('button', { name: /Forget/ }));
    await waitFor(() => expect(screen.getByText('Forget this pairing?')).toBeTruthy());
    const buttons = screen.getAllByRole('button', { name: /Forget/ });
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(store[STORAGE_KEYS.MCP].token).toBe(''));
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
    await waitFor(() => expect(screen.getByText('Can make changes')).toBeTruthy());
    const locked = document.querySelectorAll('.um-cap--change.is-locked');
    expect(locked.length).toBe(3);
  });
});

describe('AiConnections on the web build', () => {
  it('greys out the feature and disables the switch', () => {
    delete globalThis.chrome;
    render(<AiConnections />);
    expect(screen.getByText('AI access is only available in the browser extension.')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'AI access' })).toBeDisabled();
    expect(document.querySelector('.um-ai__body').hasAttribute('inert')).toBe(true);
  });
});
