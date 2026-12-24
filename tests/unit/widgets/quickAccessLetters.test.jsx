/** Top sites tiles: a site's first letter in the accent under a Theme background, its favicon otherwise. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, cleanup, act } from '@testing-library/react';

vi.mock('../../../app/widgets/BaseWidget', () => ({
  BaseWidget: ({ children }) => <div>{children}</div>,
}));
vi.mock('../../../app/components/ui/FaviconIcon', async () => {
  const { useEffect } = await import('react');
  return {
    // Reports a favicon colour once mounted, as the real icon does after it loads.
    FaviconIcon: ({ url, onColor }) => {
      useEffect(() => { onColor?.(['#ff0000']); }, []);
      return <span data-testid="favicon" data-url={url} />;
    },
  };
});
vi.mock('../../../app/utilities/index', async (orig) => ({
  ...(await orig()),
  getTopSites: vi.fn(async () => [{ url: 'https://github.com/' }, { url: 'https://nytimes.com/' }]),
}));

import { useSettingsStore } from '../../../app/store';
import { getTopSites } from '../../../app/utilities/index';
import { focusSites } from '../../../app/components/FocusMode/panels/siteList';
import { Widget } from '../../../app/widgets/quickAccess/Widget';

beforeEach(() => {
  localStorage.clear();
  cleanup();
});

describe('quickAccess tiles under a Theme background', () => {
  it('shows the first letter of each site in the accent instead of its favicon', async () => {
    useSettingsStore.setState({ canvasBg: { type: 'theme', palette: 'nord' } });
    render(<Widget id="qa" />);

    await waitFor(() => expect(screen.getByText('G')).toBeTruthy());
    expect(screen.getByText('N')).toBeTruthy();
    expect(screen.getByText('G').style.color).toBe('var(--w-accent)');
    expect(screen.queryByTestId('favicon')).toBeNull();
    expect(document.querySelector('.qa-tile__icon-wrap--loading')).toBeNull();
  });

  it('keeps the favicon when no Theme background is on', async () => {
    useSettingsStore.setState({ canvasBg: { type: 'solid', orbId: 'accent', url: null } });
    render(<Widget id="qa" />);

    await waitFor(() => expect(screen.getAllByTestId('favicon').length).toBe(2));
    expect(screen.queryByText('G')).toBeNull();
  });

  it('drops the favicon tint when a Theme background is switched on while mounted', async () => {
    useSettingsStore.setState({ canvasBg: { type: 'solid', orbId: 'accent', url: null } });
    const { container } = render(<Widget id="qa" />);
    await waitFor(() => expect(screen.getAllByTestId('favicon').length).toBe(2));

    await waitFor(() => expect(container.querySelector('.qa-tile__icon-wrap').style.backgroundColor).not.toBe(''));

    act(() => {
      useSettingsStore.setState({ canvasBg: { type: 'theme', palette: 'nord' } });
    });

    await waitFor(() => expect(screen.getByText('G')).toBeTruthy());
    const letterWrap = container.querySelector('.qa-tile__icon-wrap');
    expect(letterWrap.style.backgroundColor).toBe('var(--panel-bg)');
    expect(letterWrap.style.border).toBe('1px solid var(--card-border)');
  });

  it('shows the same letter as Focus Mode for a subdomain address', async () => {
    getTopSites.mockResolvedValueOnce([{ url: 'https://app.example.com/' }]);
    useSettingsStore.setState({ canvasBg: { type: 'theme', palette: 'nord' } });
    render(<Widget id="qa" />);

    const focusLetter = focusSites([], [{ url: 'https://app.example.com/' }])[0].letter;
    await waitFor(() => expect(screen.getByText(focusLetter)).toBeTruthy());
    expect(focusLetter).toBe('A');
  });
});
