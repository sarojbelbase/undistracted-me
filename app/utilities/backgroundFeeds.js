/**
 * The service worker pre-fetches news feeds and stock charts from the lists the
 * widgets send it. A removed widget sends nothing, so this sends an empty list
 * then, and once at start for lists already left behind.
 */
import { useSettingsStore } from '../store/useSettingsStore';
import { useWidgetInstancesStore } from '../store/useWidgetInstancesStore';

const send = (message) => chrome.runtime.sendMessage(message)?.catch?.(() => {});

/** Start watching for removed widgets. Returns the function that stops it. */
export function stopUnusedFeeds() {
  if (!globalThis.chrome?.runtime?.id) return () => {};
  let had = { rss: true, stocks: true };
  const check = () => {
    const { instances } = useWidgetInstancesStore.getState();
    const { defaultView, focusPanels } = useSettingsStore.getState();
    const has = (type) => instances.some((i) => i.type === type);
    const now = {
      rss: has('rss'),
      // Focus Mode shows a ticker of its own.
      stocks: has('stock') || (defaultView === 'focus' && focusPanels?.stock !== false),
    };
    if (had.rss && !now.rss) send({ type: 'RSS_CONFIG_SYNC', feeds: [] });
    if (had.stocks && !now.stocks) send({ type: 'STOCKS_CONFIG_SYNC', symbols: [] });
    had = now;
  };
  check();
  const unsubscribe = [useWidgetInstancesStore.subscribe(check), useSettingsStore.subscribe(check)];
  return () => unsubscribe.forEach((fn) => fn());
}
