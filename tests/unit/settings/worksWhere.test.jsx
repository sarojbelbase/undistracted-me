/**
 * What works only in the extension says so on the website and on phones: the
 * Settings page, the row, the widget's card and the widget itself.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { Settings } from '../../../app/components/Settings';
import { COPY } from '../../../app/components/settings/copy';
import { hintOf } from '../../../app/components/settings/copy/read';
import { buildIndex } from '../../../app/components/settings/searchIndex';
import { EMPTY_STATES, nextStep } from '../../../app/constants/emptyStates';
import { useSettingsStore } from '../../../app/store';
import { CATALOG_COPY } from '../../../app/widgets/catalog/copy';
import { WIDGET_REGISTRY } from '../../../app/widgets';
import { WidgetCatalog } from '../../../app/widgets/WidgetCatalog';
import { Widget as WatcherWidget } from '../../../app/widgets/watcher/Widget';

const settings = useSettingsStore.getState();
const realChrome = globalThis.chrome;

const inExtension = () => { globalThis.chrome = { runtime: { id: 'test', sendMessage: vi.fn(async () => {}) } }; };
const onWebsite = () => { delete globalThis.chrome; };

beforeEach(onWebsite);
afterEach(() => {
  globalThis.chrome = realChrome;
  useSettingsStore.setState(settings, true);
});

const openAt = async (tab) => {
  render(<Settings onClose={() => {}} initialTab={tab} />);
  await vi.waitFor(() => expect(document.querySelector('.settings-body').children.length).toBeGreaterThan(0));
  return document.querySelector('.settings-body');
};

const LOCKED = ['blockedSites', 'notch', 'notifications', 'flows', 'ai'];

describe('Settings pages', () => {
  it('the ones that do nothing on a website all say so', () => {
    expect(Object.keys(COPY).filter((id) => COPY[id].tab.elsewhere?.locked).sort()).toEqual([...LOCKED].sort());
    for (const { tab } of Object.values(COPY)) {
      if (tab.elsewhere) expect(tab.elsewhere).toMatchObject({ title: expect.any(String), text: expect.any(String) });
    }
  });

  it.each(LOCKED)('%s shows the note, and its controls cannot be used', async (id) => {
    const body = await openAt(id);
    expect(screen.getByRole('complementary', { name: COPY[id].tab.elsewhere.title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get the extension' })).toHaveAttribute('href', expect.stringMatching(/^https:/));
    expect(body).toHaveAttribute('inert');
  });

  it('routines say what is left, and can still be made', async () => {
    const body = await openAt('routines');
    expect(screen.getByRole('complementary', { name: COPY.routines.tab.elsewhere.title })).toBeInTheDocument();
    expect(body).not.toHaveAttribute('inert');
  });

  it('nothing of it shows inside the extension', async () => {
    inExtension();
    const body = await openAt('notch');
    expect(body).not.toHaveAttribute('inert');
    expect(screen.queryByRole('link', { name: 'Get the extension' })).toBeNull();
    expect(document.querySelector('.settings-rail__mark')).toBeNull();
  });
});

describe('Settings rows', () => {
  it('say what is different here in place of the usual hint', () => {
    const row = COPY.focusMode.rows['focus-top-sites'];
    expect(hintOf(row)).toBe(row.elsewhere);
    inExtension();
    expect(hintOf(row)).not.toBe(row.elsewhere);
  });

  it('nothing on the website tells you to do what only the extension can', () => {
    const only = /right-click|on any page|in any tab/i;
    const found = Object.entries({ ...EMPTY_STATES.pocket, ...EMPTY_STATES.media }).filter(([, state]) => only.test(nextStep(state)));
    expect(found).toEqual([]);
    inExtension();
    expect(nextStep(EMPTY_STATES.pocket.widget)).toMatch(only);
  });

  it('every search result reads as one line of text', () => {
    for (const entry of buildIndex()) expect(entry.description, entry.key).toEqual(expect.any(String));
    const pages = buildIndex().filter((entry) => !entry.id && COPY[entry.tab].tab.elsewhere);
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) expect(page.description).toBe(COPY[page.tab].tab.elsewhere.title);
  });
});

describe('Widget place', () => {
  const cards = (instances = []) => {
    render(<WidgetCatalog instances={instances} onAddInstance={() => {}} onRemoveInstance={() => {}} onClose={() => {}} />);
    return new Map(WIDGET_REGISTRY.map((w) => [w.type, screen.getByRole('heading', { level: 4, name: w.title }).closest('li')]));
  };

  it('every card says where the widget works', () => {
    const { works, outside } = CATALOG_COPY;
    for (const [type, card] of cards()) {
      const kind = WIDGET_REGISTRY.find((w) => w.type === type).outside;
      const line = kind === 'no' ? works.extension : kind === 'part' ? outside[type] : works.everywhere;
      expect(line, type).toEqual(expect.any(String));
      expect(within(card).getByText(line), type).toBeInTheDocument();
    }
  });

  it('offers the extension in place of Add for what does nothing here', () => {
    const watcher = cards().get('watcher');
    expect(within(watcher).queryByRole('button', { name: 'Add' })).toBeNull();
    expect(within(watcher).getByRole('link', { name: 'Get the extension' })).toBeInTheDocument();
  });

  it('one that came along with the layout can still be taken away', () => {
    const watcher = cards([{ id: 'watcher_1', type: 'watcher' }]).get('watcher');
    expect(within(watcher).getByRole('button', { name: 'Remove one' })).toBeEnabled();
    expect(within(watcher).getByRole('button', { name: CATALOG_COPY.works.extension })).toBeDisabled();
  });

  it('has a plain Add for everything in the extension', () => {
    inExtension();
    for (const [type, card] of cards()) expect(within(card).getByRole('button', { name: 'Add' }), type).toBeEnabled();
  });
});

describe('The widget itself', () => {
  it('Page Watcher says why it is quiet and offers no page to add', async () => {
    render(<WatcherWidget id="watcher" onRemove={() => {}} />);
    expect(await screen.findByText('Page Watcher needs the extension')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Watch a page' })).toBeNull();
  });
});
