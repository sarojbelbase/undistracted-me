import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { webPages } from '../../../app/widgets/watcher/useOpenTabs';
import { AddDialog } from '../../../app/widgets/watcher/AddDialog';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const TABS = [
  { url: 'chrome://settings', title: 'Settings', lastAccessed: 9 },
  { url: 'https://shop.test/a', title: 'A lamp', lastAccessed: 2 },
  { url: 'https://news.test/', title: 'News', lastAccessed: 5 },
  { url: 'https://shop.test/a', title: 'A lamp', lastAccessed: 1 },
];
const stubTabs = () => vi.stubGlobal('chrome', { tabs: { query: vi.fn(() => Promise.resolve(TABS)) } });

describe('the open tabs to watch', () => {
  it('keeps web pages only, each once, the last used first', () => {
    expect(webPages(TABS).map((t) => t.title)).toEqual(['News', 'A lamp']);
  });

  it('fills the address when one is picked', async () => {
    stubTabs();
    render(<AddDialog onClose={() => {}} />);
    fireEvent.click(await screen.findByRole('radio', { name: /A lamp/ }));
    expect(screen.getByRole('textbox', { name: 'Page address' }).value).toBe('https://shop.test/a');
  });

  it('asks only for an address where there are no tabs', () => {
    render(<AddDialog onClose={() => {}} />);
    expect(screen.queryByText('Or pick an open tab')).toBeNull();
  });
});
