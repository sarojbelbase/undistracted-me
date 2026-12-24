/**
 * What a browser will say about memory, for Settings, About & privacy.
 *
 * No browser API gives a page its real RAM use. The JavaScript heap is measured
 * (Chrome only) and pictures are worked out from their size. Every reader takes
 * the browser object it asks and returns null when that browser cannot answer,
 * so the screen can leave the line out.
 */

const MB = 1024 * 1024;

/** "0 MB", "< 0.1 MB", "0.4 MB", "12 MB", "1.3 GB". */
export const formatSize = (bytes) => {
  const mb = bytes / MB;
  if (mb < 0.05) return bytes ? '< 0.1 MB' : '0 MB';
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  // 9.96 would print as "10.0"
  return mb >= 9.95 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
};

export const readHeap = (perf = globalThis.performance) => {
  const memory = perf?.memory;
  if (!memory?.usedJSHeapSize) return null;
  return { used: memory.usedJSHeapSize, total: memory.totalJSHeapSize };
};

// A picture's size never changes, so each CSS background is measured once.
const sizes = new Map();

const measure = (url) => {
  if (!sizes.has(url)) {
    sizes.set(url, 0);
    const img = new Image();
    img.onload = () => sizes.set(url, img.naturalWidth * img.naturalHeight * 4);
    img.src = url;
  }
  return sizes.get(url);
};

/** The files a computed background-image paints on a screen of this density. */
export const backgroundUrls = (value, density = 1) => {
  if (!value || value === 'none') return [];
  // image-set() lists one file per density and only one of them is loaded.
  const one = value.replace(/image-set\(((?:url\("(?:[^"\\]|\\.)*"\)[^,()]*,?\s*)+)\)/g, (_, list) => {
    const choices = [...list.matchAll(/url\("((?:[^"\\]|\\.)*)"\)\s*([\d.]+)?/g)]
      .map(([, url, x]) => ({ url, x: Number(x) || 1 }))
      .sort((a, b) => a.x - b.x);
    const best = choices.find((c) => c.x >= density) ?? choices.at(-1);
    return `url("${best.url}")`;
  });
  return [...one.matchAll(/url\("((?:[^"\\]|\\.)*)"\)/g)].map((m) => m[1]);
};

/**
 * Bytes of the decoded pictures on the page: each different image and CSS
 * background once, plus every canvas. Drawings in SVG have no pixel size and
 * are left out. Reads styles only, never layout.
 */
export const pictureBytes = (doc = globalThis.document, sizeOf = measure) => {
  const view = doc.defaultView ?? globalThis;
  const found = new Map();
  let canvases = 0;
  for (const el of doc.getElementsByTagName('*')) {
    const tag = el.localName;
    if (tag === 'img') {
      const src = el.currentSrc || el.src;
      if (el.complete && el.naturalWidth) found.set(src, el.naturalWidth * el.naturalHeight * 4);
    } else if (tag === 'canvas') {
      canvases += el.width * el.height * 4;
    }
    for (const url of backgroundUrls(view.getComputedStyle(el).backgroundImage, view.devicePixelRatio)) {
      if (!url.startsWith('data:image/svg') && !found.has(url)) found.set(url, sizeOf(url));
    }
  }
  return [...found.values()].reduce((sum, bytes) => sum + bytes, canvases);
};

/**
 * Our open new tabs: how many and whether they share this page's heap. A page
 * can only reach another page's window when both run in one process.
 */
export const readOurTabs = async (api = globalThis.chrome, path = globalThis.location?.pathname) => {
  const views = api?.extension?.getViews?.({ type: 'tab' })
    ?.filter((view) => view.location.pathname === path);
  let all = null;
  if (api?.runtime?.getContexts) {
    const contexts = await api.runtime.getContexts({ contextTypes: ['TAB'] }).catch(() => null);
    all = contexts?.filter((c) => c.documentUrl && new URL(c.documentUrl).pathname === path).length ?? null;
  }
  const open = Math.max(all ?? 0, views?.length ?? 0);
  return open ? { open, sharing: views?.length ?? null } : null;
};

/** 'awake' or 'asleep'. Asking the browser does not wake it; a message would. */
export const readBackground = async (api = globalThis.chrome) => {
  if (!api?.runtime?.getContexts) return null;
  const contexts = await api.runtime.getContexts({ contextTypes: ['BACKGROUND'] }).catch(() => null);
  if (!contexts) return null;
  return contexts.length ? 'awake' : 'asleep';
};

/** Tabs and windows open in this browser. Only counted, never read. */
export const readOpenTabs = async (api = globalThis.chrome) => {
  const tabs = await api?.tabs?.query?.({})?.catch(() => null);
  if (!tabs?.length) return null;
  return { tabs: tabs.length, windows: new Set(tabs.map((t) => t.windowId)).size };
};

// The fallback loads every stored value, so it runs once a page.
let counted = null;

const extensionBytes = async (area) => {
  if (!area) return 0;
  if (area.getBytesInUse) return area.getBytesInUse(null);
  counted ??= area.get(null).then((all) =>
    Object.entries(all).reduce((sum, [k, v]) => sum + k.length + JSON.stringify(v).length, 0));
  return counted;
};

const pageStorageBytes = (store) => {
  let sum = 0;
  for (let i = 0; i < (store?.length ?? 0); i += 1) {
    const key = store.key(i);
    sum += key.length + (store.getItem(key)?.length ?? 0);
  }
  return sum;
};

/**
 * Settings and data kept on this computer: extension storage, localStorage and
 * the browser's databases and caches. The cached copy of our own worker script
 * is code, not the person's data.
 */
export const readSaved = async ({
  api = globalThis.chrome,
  local = globalThis.localStorage,
  storage = globalThis.navigator?.storage,
} = {}) => {
  const [extension, estimate] = await Promise.all([
    extensionBytes(api?.storage?.local).catch(() => 0),
    storage?.estimate?.().catch(() => null),
  ]);
  const rest = (estimate?.usage ?? 0) - (estimate?.usageDetails?.serviceWorkerRegistrations ?? 0);
  return extension + pageStorageBytes(local) + Math.max(0, rest) || null;
};

/**
 * The computer's memory in the browser's rough steps. 8 is where older Chrome
 * stops counting and 32 where newer Chrome does.
 */
export const readDeviceMemory = (nav = globalThis.navigator) => {
  const gb = nav?.deviceMemory;
  return gb ? { gb, orMore: gb === 8 || gb >= 32 } : null;
};

export const browserName = (ua = globalThis.navigator?.userAgent ?? '') => {
  // Edge and Opera also call themselves Chrome, so their own name is asked first.
  const match = ua.match(/(Edg|OPR)\/(\d+)/) ?? ua.match(/(Firefox|Chrome)\/(\d+)/);
  if (!match) return 'Unknown';
  return `${{ Edg: 'Edge', OPR: 'Opera' }[match[1]] ?? match[1]} ${match[2]}`;
};

/** One reading of everything. Lines the browser cannot answer are null. */
export const readMemory = async () => {
  const heap = readHeap();
  const pictures = pictureBytes();
  const [ourTabs, background, openTabs, saved] = await Promise.all(
    [readOurTabs(), readBackground(), readOpenTabs(), readSaved()].map((p) => p.catch(() => null)),
  );
  return {
    heap,
    pictures,
    total: (heap?.used ?? 0) + pictures,
    ourTabs,
    background,
    openTabs,
    saved,
    device: readDeviceMemory(),
  };
};
