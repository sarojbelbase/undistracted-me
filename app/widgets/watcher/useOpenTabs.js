import { useEffect, useState } from 'react';

const NONE = Object.freeze([]);
const WEB = /^https?:/;

/**
 * The web pages among these tabs, the last looked at first, each address once.
 * The icon is the tab's own: asking the favicon service would tell it every tab.
 */
export function webPages(tabs) {
  const seen = new Set();
  return [...tabs]
    .sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))
    .filter(({ url }) => WEB.test(url ?? '') && !seen.has(url) && seen.add(url))
    .map(({ url, title, favIconUrl }) => ({ url, title: title || url, icon: /^(https:|data:)/.test(favIconUrl ?? '') ? favIconUrl : '' }));
}

/** The pages open right now. None on the website, which cannot see tabs. Never stored. */
export function useOpenTabs(wanted) {
  const [tabs, setTabs] = useState(NONE);
  useEffect(() => {
    if (!wanted || !globalThis.chrome?.tabs?.query) return undefined;
    let gone = false;
    Promise.resolve(chrome.tabs.query({}))
      .then((all) => { if (!gone && all?.length) setTabs(webPages(all)); })
      .catch(() => {});
    return () => { gone = true; };
  }, [wanted]);
  return tabs;
}
