/**
 * The service worker stops pre-fetching feeds and charts once no widget (or
 * Focus Mode) shows them.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { stopUnusedFeeds } from '../../../app/utilities/backgroundFeeds';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';

const NO_RSS = { type: 'RSS_CONFIG_SYNC', feeds: [] };
const NO_STOCKS = { type: 'STOCKS_CONFIG_SYNC', symbols: [] };

let send;
let stop = () => {};

const widgets = (...types) =>
  useWidgetInstancesStore.setState({ instances: types.map((type) => ({ id: type, type })) });
const sent = () => send.mock.calls.map(([message]) => message);

beforeEach(() => {
  send = vi.fn(() => Promise.resolve());
  vi.stubGlobal('chrome', { runtime: { id: 'test-ext', sendMessage: send } });
  useSettingsStore.setState({ defaultView: 'canvas', focusPanels: { stock: true } });
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

describe('stopUnusedFeeds', () => {
  it('empties the lists an older version left behind', () => {
    widgets('clock');
    stop = stopUnusedFeeds();
    expect(sent()).toEqual([NO_RSS, NO_STOCKS]);
  });

  it('sends nothing while the widgets are there, then once when one is removed', () => {
    widgets('rss', 'stock');
    stop = stopUnusedFeeds();
    expect(sent()).toEqual([]);

    widgets('stock');
    widgets('stock', 'clock');

    expect(sent()).toEqual([NO_RSS]);
  });

  it('keeps the charts for Focus Mode when new tabs open there', () => {
    useSettingsStore.setState({ defaultView: 'focus' });
    widgets('clock');
    stop = stopUnusedFeeds();
    expect(sent()).toEqual([NO_RSS]);

    useSettingsStore.setState({ focusPanels: { stock: false } });

    expect(sent()).toEqual([NO_RSS, NO_STOCKS]);
  });
});
