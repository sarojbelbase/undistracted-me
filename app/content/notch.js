/**
 * Notch content script: a slim Dynamic Island-style dock of the user's top
 * sites, injected into every http(s) page.
 *
 * - Reads `notch_settings` ({ enabled, position }) from chrome.storage.local
 *   and reacts live to changes (mirrored there by the settings store).
 * - Fetches top sites from the background service worker, since chrome.topSites
 *   is not available inside a content script.
 * - Renders inside a Shadow DOM root so page CSS cannot break it, or vice versa.
 *
 * Collapsed it is a small black pill; hovering or keyboard-focusing it springs
 * it open to reveal the top-site favicons.
 */

let host = null;
let shadow = null;
let sitesEl = null;
let settings = { enabled: true, position: 'top' };
let sites = [];

const GENERIC_SUBDOMAINS = new Set([
  'www', 'app', 'web', 'm', 'mobile', 'my', 'go', 'login', 'auth',
  'api', 'dev', 'staging', 'beta', 'secure', 'portal',
]);

const FAVICON_API = 'https://api.undistracted.me/favicon';

function getHostname(url) {
  try {
    return new URL(url.startsWith('http') ? url : `https://${url}`).hostname;
  } catch {
    return url;
  }
}

/** Human-readable label for a top site, e.g. "Github", "Youtube". */
function shortName(url) {
  const hostname = getHostname(url);
  const parts = hostname.split('.');
  const label =
    parts.find((p) => p && !GENERIC_SUBDOMAINS.has(p)) || parts[0] || hostname;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Consistent vivid HSL color for a site name, used by the letter fallback. */
function nameToColor(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (str.codePointAt(i) ?? 0) + ((hash << 5) - hash);
  }
  return `hsl(${Math.abs(hash) % 360}, 62%, 48%)`;
}

function faviconUrl(hostname) {
  return `${FAVICON_API}?domain=${encodeURIComponent(hostname)}&sz=64`;
}

/** Silently swallow calls made after the extension is reloaded/updated. */
function contextInvalidated(e) {
  return !!e && String(e?.message ?? '').includes('Extension context invalidated');
}

async function loadSettings() {
  try {
    const res = await chrome.storage.local.get('notch_settings');
    if (res?.notch_settings) settings = { ...settings, ...res.notch_settings };
  } catch (e) {
    contextInvalidated(e);
  }
}

async function fetchTopSites() {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'NOTCH_GET_TOPSITES' });
    return res?.sites ?? [];
  } catch (e) {
    contextInvalidated(e);
    return [];
  }
}

function positionHost() {
  if (!host) return;
  host.style.top = settings.position === 'bottom' ? 'auto' : '14px';
  host.style.bottom = settings.position === 'bottom' ? '14px' : 'auto';
}

function renderSites() {
  if (!sitesEl) return;
  sitesEl.textContent = '';

  for (const site of sites) {
    const name = shortName(site.url);
    const hostname = getHostname(site.url);

    const a = document.createElement('a');
    a.href = site.url;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.title = name;
    a.setAttribute('aria-label', name);

    const img = document.createElement('img');
    img.src = faviconUrl(hostname);
    img.alt = '';
    img.loading = 'lazy';

    const fallback = document.createElement('span');
    fallback.className = 'notch__fallback';
    fallback.textContent = (name.charAt(0) || '?').toUpperCase();
    fallback.style.background = nameToColor(name);

    img.addEventListener('load', () => {
      fallback.style.display = 'none';
    });
    img.addEventListener('error', () => {
      img.style.display = 'none';
    });

    a.appendChild(img);
    a.appendChild(fallback);
    sitesEl.appendChild(a);
  }
}

function mount() {
  if (host) return;

  host = document.createElement('div');
  host.id = 'um-notch';
  host.style.all = 'initial';
  host.style.position = 'fixed';
  host.style.left = '50%';
  host.style.transform = 'translateX(-50%)';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'none';
  positionHost();

  shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = CSS;
  shadow.appendChild(style);

  const nav = document.createElement('nav');
  nav.className = 'notch';
  nav.setAttribute('role', 'navigation');
  nav.setAttribute('aria-label', 'Quick access');
  nav.setAttribute('tabindex', '0');

  const grip = document.createElement('span');
  grip.className = 'notch__grip';
  grip.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) grip.appendChild(document.createElement('i'));

  sitesEl = document.createElement('span');
  sitesEl.className = 'notch__sites';

  nav.appendChild(grip);
  nav.appendChild(sitesEl);
  shadow.appendChild(nav);

  document.documentElement.appendChild(host);
  renderSites();
}

function unmount() {
  if (host) {
    host.remove();
    host = null;
    shadow = null;
    sitesEl = null;
  }
}

function applyState() {
  if (!settings.enabled || sites.length === 0) {
    unmount();
    return;
  }
  if (!host) mount();
  positionHost();
}

function subscribe() {
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.notch_settings) return;
      settings = { ...settings, ...changes.notch_settings.newValue };
      applyState();
    });
  } catch (e) {
    contextInvalidated(e);
  }
}

async function init() {
  if (window !== window.top) return;

  await loadSettings();
  sites = await fetchTopSites();

  if (settings.enabled && sites.length > 0) mount();
  subscribe();
}

const CSS = `
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
}

.notch {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(18, 18, 20, 0.9);
  box-shadow:
    0 2px 10px rgba(0, 0, 0, 0.3),
    inset 0 0 0 1px rgba(255, 255, 255, 0.06);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  transition: box-shadow 0.25s ease;
}

.notch:hover,
.notch:focus-within {
  box-shadow:
    0 4px 18px rgba(0, 0, 0, 0.36),
    inset 0 0 0 1px rgba(255, 255, 255, 0.1);
}

.notch:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.6);
  outline-offset: 2px;
}

.notch__grip {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 0 2px;
  max-width: 14px;
  opacity: 1;
  overflow: hidden;
  transition: max-width 0.25s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease;
}

.notch__grip i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.5);
  flex-shrink: 0;
}

.notch__sites {
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: 0;
  opacity: 0;
  overflow: hidden;
  visibility: hidden;
  transition:
    max-width 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.2s ease,
    visibility 0s 0.28s;
}

.notch:hover .notch__sites,
.notch:focus-within .notch__sites {
  max-width: 320px;
  opacity: 1;
  visibility: visible;
  transition:
    max-width 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.2s ease,
    visibility 0s 0s;
}

.notch:hover .notch__grip,
.notch:focus-within .notch__grip {
  max-width: 0;
  opacity: 0;
}

.notch__sites a {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  flex-shrink: 0;
  text-decoration: none;
  transition: background 0.15s ease;
}

.notch__sites a:hover {
  background: rgba(255, 255, 255, 0.14);
}

.notch__sites img {
  position: absolute;
  inset: 0;
  margin: auto;
  width: 15px;
  height: 15px;
  border-radius: 4px;
}

.notch__fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  border-radius: 4px;
  font-size: 8px;
  font-weight: 700;
  color: #fff;
}

@media (prefers-reduced-motion: reduce) {
  .notch,
  .notch__grip,
  .notch__sites {
    transition: none !important;
  }
}
`;

init();
