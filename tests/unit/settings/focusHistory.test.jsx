/** The "Browser history" switch: always there, and only on with the permission. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { FocusMode } from '../../../app/components/settings/FocusMode';
import { focusMode } from '../../../app/components/settings/copy/focusMode';
import { hintOf } from '../../../app/components/settings/copy/read';
import { useSettingsStore } from '../../../app/store';

const settings = useSettingsStore.getState();
const realChrome = globalThis.chrome;
let granted;

beforeEach(() => {
  granted = false;
  globalThis.chrome = {
    runtime: { id: 'test', sendMessage: vi.fn(async () => {}) },
    permissions: {
      contains: vi.fn(async () => granted),
      request: vi.fn(async () => { granted = true; return true; }),
      remove: vi.fn(async () => true),
    },
  };
});
afterEach(() => {
  globalThis.chrome = realChrome;
  useSettingsStore.setState(settings, true);
});

const open = async () => {
  render(<FocusMode />);
  await act(async () => {});
  return screen.getByRole('switch', { name: focusMode.rows['focus-history'].label });
};

describe('Browser history switch', () => {
  it('shows with the Focus search bar off, since Cmd+K uses it too', async () => {
    useSettingsStore.setState({ focusSearchBar: false });
    expect(await open()).toBeInTheDocument();
    expect(focusMode.rows['focus-history'].needs).toBeUndefined();
  });

  it('is off when the setting is on but the permission is not granted', async () => {
    useSettingsStore.setState({ searchHistory: true });
    const toggle = await open();
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await act(async () => { fireEvent.click(toggle); });
    expect(globalThis.chrome.permissions.request).toHaveBeenCalled();
    expect(toggle).toHaveAttribute('aria-checked', 'true');
  });

  it('is on with the setting and the permission', async () => {
    granted = true;
    useSettingsStore.setState({ searchHistory: true });
    expect(await open()).toHaveAttribute('aria-checked', 'true');
  });
});

describe('Your sites hint', () => {
  it('says on the website that top sites need the extension', () => {
    const row = focusMode.rows['focus-sites'];
    delete globalThis.chrome;
    expect(hintOf(row)).toMatch(/top sites need the extension/i);
    globalThis.chrome = { runtime: { id: 'test' } };
    expect(hintOf(row)).toBe(row.hint);
  });
});
