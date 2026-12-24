/** Cmd+K lists the browser's top sites, as the Focus search bar does. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../../app/utilities/index', () => ({
  getTopSites: () => Promise.resolve([{ url: 'https://gitlab.com/', title: 'GitLab' }]),
}));
vi.mock('../../../app/utilities/online', async (original) => ({
  ...await original(),
  netFetch: () => Promise.reject(new Error('offline')),
}));

const { CommandPalette } = await import('../../../app/components/CommandPalette');
const { useSettingsStore } = await import('../../../app/store');
const settings = useSettingsStore.getState();

beforeEach(() => localStorage.clear());
afterEach(() => useSettingsStore.setState(settings, true));

const type = async (text) => {
  render(<CommandPalette onClose={() => {}} />);
  await act(async () => {});
  fireEvent.change(screen.getByRole('textbox', { name: 'Search the web' }), { target: { value: text } });
};

describe('command palette sites', () => {
  it('lists a matching top site', async () => {
    await type('gitl');
    expect(screen.getByRole('menuitem', { name: /GitLab/ })).toBeInTheDocument();
  });

  it('leaves them out when Top sites is off', async () => {
    useSettingsStore.setState({ focusSearchTopSites: false });
    await type('gitl');
    expect(screen.queryByRole('menuitem', { name: /GitLab/ })).not.toBeInTheDocument();
  });
});
