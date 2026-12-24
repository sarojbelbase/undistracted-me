import { API_BASE_URL } from '../constants/env.js';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { iconFill, READ_SIZE } from './iconFill';

const PRIVATE_HOST_RE = /^localhost$|\.local$|\.internal$|^127\.|^192\.168\.|^10\.|^\[?::1\]?$/;

// ── Shared favicon helpers ────────────────────────────────────────────────────

// External favicon service URLs: ordered by priority (Google → DDG → Icon Horse)
export const FAVICON_SERVICES = Object.freeze({
  google: (domain, size) => `https://www.google.com/s2/favicons?domain=${domain}&sz=${size}`,
  duckduckgo: (domain) => `https://icons.duckduckgo.com/ip3/${domain}.ico`,
  iconHorse: (domain) => `https://icon.horse/icon/${domain}`,
});

// In-session favicon cache: hostname → resolved src URL ('' means letter fallback was used)
// Capped at MAX_FAVICON_CACHE entries. Map preserves insertion order, so the
// first key is always the oldest: we evict it when the cap is reached.
export const faviconCache = new Map();
const MAX_FAVICON_CACHE = 500;
export const cacheFavicon = (hostname, src) => {
  if (faviconCache.size >= MAX_FAVICON_CACHE) {
    faviconCache.delete(faviconCache.keys().next().value);
  }
  faviconCache.set(hostname, src);
};

export const getHostname = (url) => {
  try { return new URL(url.startsWith('http') ? url : `https://${url}`).hostname; } catch { return url; }
};

export const getDefaultName = (url) => getHostname(url).replace(/^www\./, '');

// Strip one subdomain level: app.example.com → example.com
// Returns null when already a bare domain, or when the result would be a
// known public suffix (e.g. com.np, co.uk): those aren't real origins.
const PUBLIC_SUFFIX_RE = /^(com|co|org|net|gov|edu|ac|mil)\.[a-z]{2}$/;
export const parentDomain = (hostname) => {
  const parts = hostname.split('.');
  if (parts.length <= 2) return null;
  const parent = parts.slice(1).join('.');
  // Don't use a public suffix as a favicon origin: it will always 404
  if (PUBLIC_SUFFIX_RE.test(parent)) return null;
  return parent;
};

// Base URL for the server-side favicon waterfall API.
// - Web dev: relative path hits the Vite `/favicon` middleware
// - Extension dev (CRXJS): chrome-extension:// origin → absolute localhost URL
// - Extension + web production: the deployed API (api.undistracted.me)
const _isExt = typeof chrome !== 'undefined' && !!chrome.runtime?.id;
const _faviconApiBase = import.meta.env.DEV
  ? (_isExt ? 'http://localhost:3000' : '')
  : API_BASE_URL;

// One size for every place that shows an icon: a site is downloaded once and is
// sharp at the largest (72px). The API only knows a few sizes and answers any
// other number with 64.
const ICON_SIZE = 128;

/** Our own API lets the page read the pixels of its icons, others may not. */
export const isReadable = (src) => src.startsWith(`${_faviconApiBase}/favicon?`);

/**
 * Builds an ordered favicon fallback chain for a URL.
 * The first entry always routes through our server-side waterfall API so the
 * browser never makes individual service requests that could 404 in the console.
 * @param {string} url - Full or protocol-relative URL
 */
export const buildFaviconSources = (url) => {
  const hostname = getHostname(url);
  if (faviconCache.has(hostname)) {
    const cached = faviconCache.get(hostname);
    // '' means letter fallback was used: skip network entirely
    return cached ? [cached, ''] : [''];
  }
  if (PRIVATE_HOST_RE.test(hostname)) return [''];
  // Guard: non-web hostnames (e.g. chrome-extension, moz-extension) must never
  // be sent to external favicon services: they always 400/404.
  const isWebHostname = hostname.includes('.') && !hostname.startsWith('chrome-') && !hostname.startsWith('moz-');
  if (!isWebHostname) return [''];
  return [
    // Server-side waterfall (Google → DDG → Icon Horse): zero client-side 404s
    `${_faviconApiBase}/favicon?domain=${hostname}&sz=${ICON_SIZE}`,
    // Direct Icon Horse as offline fallback for extension (virtually never 404s)
    ...(_isExt ? [FAVICON_SERVICES.iconHorse(hostname)] : []),
    // Empty string → letter initial fallback
    '',
  ];
};

// ── Color helpers ─────────────────────────────────────────────────────────────

// Generates a consistent vivid HSL color from a string (site name).
// Used for the "Letter" icon mode background.
export const nameToColor = (str) => {
  if (!str) return 'hsl(220, 60%, 50%)';
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (str.codePointAt(i) ?? 0) + ((hash << 5) - hash);
  }
  const h = Math.abs(hash) % 360;
  return `hsl(${h}, 62%, 48%)`;
};

// ── The fill behind an icon ───────────────────────────────────────────────────
//
// Read once per site from the icon that is on the page (iconFill.js) and kept,
// so the next new tab paints a tile before its icon has arrived.

const FILLS_KEY = STORAGE_KEYS.ICON_COLORS;
const FILLS_VERSION = 2; // 1 kept a color per icon address, read another way
const MAX_FILLS = 200;

let fills = null; // host → '#rrggbb', read from storage once per page
const readFills = () => {
  if (fills) return fills;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(FILLS_KEY)); } catch { /* unreadable: start over */ }
  fills = new Map(saved?.v === FILLS_VERSION ? Object.entries(saved.fills) : []);
  return fills;
};

let saveTimer = null; // icons arrive together: one write for all of them
const saveFills = () => {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(FILLS_KEY, JSON.stringify({ v: FILLS_VERSION, fills: Object.fromEntries(readFills()) }));
    } catch { /* full or blocked */ }
  }, 300);
};

/** The fill of a site whose icon was read before, or null. */
export const knownFill = (url) => (url ? readFills().get(getHostname(url)) ?? null : null);

let pen = null; // one small canvas for every icon

/**
 * Read the fill from an icon that has loaded.
 * @param {HTMLImageElement} img
 * @returns {string | null} null when the browser does not let us read it
 */
export function readFill(url, img) {
  const known = knownFill(url);
  if (known) return known;
  try {
    if (!pen) {
      const canvas = document.createElement('canvas');
      canvas.width = READ_SIZE;
      canvas.height = READ_SIZE;
      pen = canvas.getContext('2d', { willReadFrequently: true });
    }
    pen.clearRect(0, 0, READ_SIZE, READ_SIZE);
    pen.drawImage(img, 0, 0, READ_SIZE, READ_SIZE);
    const fill = iconFill(pen.getImageData(0, 0, READ_SIZE, READ_SIZE).data);
    if (!fill) return null;
    const all = readFills();
    if (all.size >= MAX_FILLS) all.delete(all.keys().next().value);
    all.set(getHostname(url), fill);
    saveFills();
    return fill;
  } catch {
    pen = null; // an icon we may not read spoils the canvas for the next one
    return null;
  }
}

/** Load a site's icon again and read its fill again. */
export const forgetIcon = (url) => {
  const host = getHostname(url);
  faviconCache.delete(host);
  if (readFills().delete(host)) saveFills();
};
