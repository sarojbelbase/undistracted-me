/**
 * Notch content script: a slim Dynamic Island-style dock injected into every
 * http(s) page.
 *
 * - Reads `notch_settings` ({ enabled, position }) from chrome.storage.local
 *   and reacts live to changes (mirrored there by the settings store).
 * - Reads `um_profile_active_meta` ({ id, name, accent, isDefault }) so the
 *   collapsed island can name the active profile with its dark-mode accent dot.
 * - Fetches top sites from the background service worker, since chrome.topSites
 *   is not available inside a content script.
 * - Renders inside a Shadow DOM root so page CSS cannot break it, or vice versa.
 *
 * Collapsed it is a small black pill attached to the top (or bottom) edge. It
 * shows the active profile when one is set and is not Default, otherwise a
 * three-dot grip. Hovering or keyboard-focusing it springs it open to reveal up
 * to four top-site tiles and three actions: Save to Pocket, Watch this page and
 * Hide on this site.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

// Filled 16x16 glyph paths from react-bootstrap-icons 1.11.6 (MIT). The content
// script cannot import the icon package, so they are pasted here and built with
// createElementNS (never innerHTML).
const P_BOOKMARK_FILL =
  'M2 2v13.5a.5.5 0 0 0 .74.439L8 13.069l5.26 2.87A.5.5 0 0 0 14 15.5V2a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2';
const P_BINOCULARS_FILL =
  'M4.5 1A1.5 1.5 0 0 0 3 2.5V3h4v-.5A1.5 1.5 0 0 0 5.5 1zM7 4v1h2V4h4v.882a.5.5 0 0 0 .276.447l.895.447A1.5 1.5 0 0 1 15 7.118V13H9v-1.5a.5.5 0 0 1 .146-.354l.854-.853V9.5a.5.5 0 0 0-.5-.5h-3a.5.5 0 0 0-.5.5v.793l.854.853A.5.5 0 0 1 7 11.5V13H1V7.118a1.5 1.5 0 0 1 .83-1.342l.894-.447A.5.5 0 0 0 3 4.882V4zM1 14v.5A1.5 1.5 0 0 0 2.5 16h3A1.5 1.5 0 0 0 7 14.5V14zm8 0v.5a1.5 1.5 0 0 0 1.5 1.5h3a1.5 1.5 0 0 0 1.5-1.5V14zm4-11H9v-.5A1.5 1.5 0 0 1 10.5 1h1A1.5 1.5 0 0 1 13 2.5z';
const P_EYE_SLASH_A =
  'm10.79 12.912-1.614-1.615a3.5 3.5 0 0 1-4.474-4.474l-2.06-2.06C.938 6.278 0 8 0 8s3 5.5 8 5.5a7 7 0 0 0 2.79-.588M5.21 3.088A7 7 0 0 1 8 2.5c5 0 8 5.5 8 5.5s-.939 1.721-2.641 3.238l-2.062-2.062a3.5 3.5 0 0 0-4.474-4.474z';
const P_EYE_SLASH_B =
  'M5.525 7.646a2.5 2.5 0 0 0 2.829 2.829zm4.95.708-2.829-2.83a2.5 2.5 0 0 1 2.829 2.829zm3.171 6-12-12 .708-.708 12 12z';
const P_CHECK_LG =
  'M12.736 3.97a.733.733 0 0 1 1.047 0c.286.289.29.756.01 1.05L7.88 12.01a.733.733 0 0 1-1.065.02L3.217 8.384a.757.757 0 0 1 0-1.06.733.733 0 0 1 1.047 0l3.052 3.093 5.4-6.425z';

const GLYPHS = {
  save: [P_BOOKMARK_FILL],
  watch: [P_BINOCULARS_FILL],
  hide: [P_EYE_SLASH_A, P_EYE_SLASH_B],
  done: [P_CHECK_LG],
};

// Storage keys mirrored by the app. The content script is bundled separately and
// stays dependency-free, so these are literal strings, not STORAGE_KEYS imports.
const META_KEY = 'um_profile_active_meta';
const HIDDEN_HOSTS_KEY = 'notch_hidden_hosts';

const GENERIC_SUBDOMAINS = new Set([
  'www', 'app', 'web', 'm', 'mobile', 'my', 'go', 'login', 'auth',
  'api', 'dev', 'staging', 'beta', 'secure', 'portal',
]);

const FAVICON_API = 'https://api.undistracted.me/favicon';

let host = null;
let shadow = null;
let navEl = null;
let idleEl = null;
let openEl = null;
let tipEl = null;
let settings = { enabled: true, position: 'top' };
let sites = [];
let meta = null;

let hoverTimer = 0;
let tipTimer = 0;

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

function faviconUrl(hostname) {
  return `${FAVICON_API}?domain=${encodeURIComponent(hostname)}&sz=64`;
}

/** Silently swallow calls made after the extension is reloaded/updated. */
function contextInvalidated(e) {
  return !!e && String(e?.message ?? '').includes('Extension context invalidated');
}

/** Build an SVG glyph from path data with createElementNS, never innerHTML. */
function glyph(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of GLYPHS[name] ?? []) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

async function loadSettings() {
  try {
    const res = await chrome.storage.local.get('notch_settings');
    if (res?.notch_settings) settings = { ...settings, ...res.notch_settings };
  } catch (e) {
    contextInvalidated(e);
  }
}

async function loadMeta() {
  try {
    const res = await chrome.storage.local.get(META_KEY);
    return res?.[META_KEY] ?? null;
  } catch (e) {
    contextInvalidated(e);
    return null;
  }
}

async function loadHiddenHosts() {
  try {
    const res = await chrome.storage.local.get(HIDDEN_HOSTS_KEY);
    return Array.isArray(res?.[HIDDEN_HOSTS_KEY]) ? res[HIDDEN_HOSTS_KEY] : [];
  } catch (e) {
    contextInvalidated(e);
    return [];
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
  const bottom = settings.position === 'bottom';
  host.style.top = bottom ? 'auto' : '0';
  host.style.bottom = bottom ? '0' : 'auto';
  if (bottom) {
    host.setAttribute('data-edge', 'bottom');
    navEl?.setAttribute('data-edge', 'bottom');
  } else {
    host.removeAttribute('data-edge');
    navEl?.removeAttribute('data-edge');
  }
}

/** Collapsed content: the active profile identity, or the three-dot grip. */
function renderIdle() {
  if (!idleEl) return;
  idleEl.textContent = '';

  const showProfile = meta && !meta.isDefault && meta.name;
  if (showProfile) {
    navEl.style.setProperty('--accent', meta.accent || '#fff');

    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = meta.name;

    idleEl.appendChild(dot);
    idleEl.appendChild(name);
  } else {
    const grip = document.createElement('span');
    grip.className = 'grip';
    grip.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) grip.appendChild(document.createElement('i'));
    idleEl.appendChild(grip);
  }
}

function buildTile(site) {
  const name = shortName(site.url);

  const a = document.createElement('a');
  a.className = 'tile';
  a.href = site.url;
  a.target = '_blank';
  a.rel = 'noreferrer';
  a.setAttribute('aria-label', name);

  const img = document.createElement('img');
  img.src = faviconUrl(site.host || getHostname(site.url));
  img.alt = '';
  img.loading = 'lazy';

  const initial = document.createElement('span');
  initial.className = 'tile__initial';
  initial.textContent = (name.charAt(0) || '?').toUpperCase();

  img.addEventListener('load', () => {
    initial.style.display = 'none';
  });
  img.addEventListener('error', () => {
    img.style.display = 'none';
  });

  a.appendChild(img);
  a.appendChild(initial);
  return a;
}

function buildAction(key, label, onClick) {
  const btn = document.createElement('button');
  btn.className = 'act';
  btn.type = 'button';
  btn.setAttribute('aria-label', label);
  btn.appendChild(glyph(key));
  btn.addEventListener('click', () => onClick(btn));
  return btn;
}

/** Expanded content: top-site tiles, a separator, then the three actions. */
function renderOpen() {
  if (!openEl) return;
  openEl.textContent = '';

  for (const site of sites) {
    openEl.appendChild(buildTile(site));
  }

  if (sites.length > 0) {
    const sep = document.createElement('span');
    sep.className = 'sep';
    sep.setAttribute('aria-hidden', 'true');
    openEl.appendChild(sep);
  }

  openEl.appendChild(buildAction('save', 'Save to Pocket', (btn) => handleAction('save', btn)));
  openEl.appendChild(buildAction('watch', 'Watch this page', (btn) => handleAction('watch', btn)));
  openEl.appendChild(buildAction('hide', 'Hide on this site', () => hideOnSite()));
}

async function handleAction(action, button) {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'NOTCH_ACTION', action });
    if (res?.ok) {
      swapGlyph(button, 'done');
      setTimeout(() => {
        if (button.isConnected) swapGlyph(button, action);
      }, 1200);
    } else {
      failAction(button);
    }
  } catch (e) {
    contextInvalidated(e);
    failAction(button);
  }
}

function swapGlyph(button, name) {
  button.textContent = '';
  button.appendChild(glyph(name));
}

function failAction(button) {
  shake(button);
  showErrorTip(button, 'Could not save');
}

function shake(el) {
  el.classList.add('shake');
  el.addEventListener('animationend', () => el.classList.remove('shake'), {
    once: true,
  });
}

async function hideOnSite() {
  const hostname = location.hostname;
  if (!hostname) return;
  try {
    const res = await chrome.storage.local.get(HIDDEN_HOSTS_KEY);
    const current = Array.isArray(res?.[HIDDEN_HOSTS_KEY]) ? res[HIDDEN_HOSTS_KEY] : [];
    if (!current.includes(hostname)) {
      current.push(hostname);
      await chrome.storage.local.set({ [HIDDEN_HOSTS_KEY]: current });
    }
  } catch (e) {
    contextInvalidated(e);
  }
  unmount();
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

  shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = CSS;
  shadow.appendChild(style);

  navEl = document.createElement('nav');
  navEl.className = 'notch';
  navEl.setAttribute('role', 'navigation');
  navEl.setAttribute('aria-label', 'Quick access');
  navEl.setAttribute('tabindex', '0');

  idleEl = document.createElement('span');
  idleEl.className = 'idle';

  openEl = document.createElement('span');
  openEl.className = 'open';

  navEl.appendChild(idleEl);
  navEl.appendChild(openEl);
  shadow.appendChild(navEl);

  tipEl = document.createElement('div');
  tipEl.className = 'tip';
  tipEl.setAttribute('role', 'tooltip');
  shadow.appendChild(tipEl);

  document.documentElement.appendChild(host);

  positionHost();
  renderIdle();
  renderOpen();
  wire(navEl);
}

function unmount() {
  if (host) {
    host.remove();
    host = null;
    shadow = null;
    navEl = null;
    idleEl = null;
    openEl = null;
    tipEl = null;
  }
}

function applyState() {
  if (!settings.enabled) {
    unmount();
    return;
  }
  if (!host) mount();
  positionHost();
}

// ── Interaction ─────────────────────────────────────────────────────────────

function scheduleOpen(next) {
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => {
    navEl?.toggleAttribute('data-open', next);
    if (!next) hideTip();
  }, next ? 120 : 220);
}

function scheduleTip(item) {
  const label = item?.getAttribute('aria-label');
  if (!label) return;
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => positionTip(item, label), 300);
}

function positionTip(item, label) {
  if (!tipEl || !item || !item.isConnected || !host) return;
  const hostRect = host.getBoundingClientRect();
  const itemRect = item.getBoundingClientRect();
  tipEl.style.left = `${itemRect.left + itemRect.width / 2 - hostRect.left}px`;
  tipEl.textContent = label;
  tipEl.toggleAttribute('data-show', true);
}

function hideTip() {
  clearTimeout(tipTimer);
  if (tipEl) tipEl.toggleAttribute('data-show', false);
}

/** Show an error label under an item immediately, then clear it after a beat. */
function showErrorTip(item, label) {
  clearTimeout(tipTimer);
  positionTip(item, label);
  tipTimer = setTimeout(() => {
    if (tipEl && tipEl.textContent === label) {
      tipEl.toggleAttribute('data-show', false);
    }
  }, 1500);
}

function wire(nav) {
  nav.addEventListener('pointerenter', () => scheduleOpen(true));
  nav.addEventListener('pointerleave', () => {
    if (!nav.contains(shadow.activeElement)) scheduleOpen(false);
  });
  nav.addEventListener('focusin', () => scheduleOpen(true));
  nav.addEventListener('focusout', (e) => {
    if (!nav.contains(e.relatedTarget) && !nav.matches(':hover')) scheduleOpen(false);
  });
  nav.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      shadow.activeElement?.blur();
      scheduleOpen(false);
    }
  });

  nav.addEventListener('pointerover', (e) => {
    const item = e.target.closest('.tile, .act');
    if (item) scheduleTip(item);
    else hideTip();
  });
  nav.addEventListener('pointerout', (e) => {
    if (e.target.closest('.tile, .act')) hideTip();
  });
  nav.addEventListener('focusin', (e) => {
    const item = e.target.closest('.tile, .act');
    if (item) scheduleTip(item);
  });
  nav.addEventListener('focusout', (e) => {
    if (e.target.closest('.tile, .act')) hideTip();
  });
}

function subscribe() {
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.notch_settings) {
        settings = { ...settings, ...changes.notch_settings.newValue };
        applyState();
      }
      if (changes[META_KEY]) {
        meta = changes[META_KEY].newValue ?? null;
        renderIdle();
      }
      if (changes[HIDDEN_HOSTS_KEY]) {
        const hidden = Array.isArray(changes[HIDDEN_HOSTS_KEY].newValue)
          ? changes[HIDDEN_HOSTS_KEY].newValue
          : [];
        if (hidden.includes(location.hostname)) unmount();
        else applyState();
      }
    });
  } catch (e) {
    contextInvalidated(e);
  }
}

async function init() {
  if (window !== window.top) return;

  await loadSettings();
  meta = await loadMeta();
  sites = await fetchTopSites();
  const hidden = await loadHiddenHosts();

  subscribe();

  // Never mount on a host the user hid, or when the notch is disabled.
  if (!hidden.includes(location.hostname)) applyState();
}

const CSS = `
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

.notch {
  --ink: rgba(255, 255, 255, 0.88);
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 22px;
  padding: 0 12px;
  background: rgba(12, 12, 14, 0.94);
  border-radius: 0 0 14px 14px;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.07),
    0 4px 14px rgba(0, 0, 0, 0.28);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  transition:
    height 0.26s cubic-bezier(0.22, 1, 0.36, 1),
    padding 0.26s cubic-bezier(0.22, 1, 0.36, 1);
}

.notch[data-edge="bottom"] {
  border-radius: 14px 14px 0 0;
}

.notch[data-open] {
  height: 36px;
  padding: 0 8px;
}

.idle {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 120px;
  color: var(--ink);
  font: 600 11px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  transition:
    max-width 0.26s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.2s ease;
}

.notch[data-open] .idle {
  max-width: 0;
  opacity: 0;
  overflow: hidden;
}

.open {
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 0;
  opacity: 0;
  overflow: hidden;
  visibility: hidden;
  transition:
    max-width 0.26s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.2s ease,
    visibility 0s 0.26s;
}

.notch[data-open] .open {
  max-width: 260px;
  opacity: 1;
  visibility: visible;
  transition-delay: 0s;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent, #fff);
  flex-shrink: 0;
}

.name {
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grip {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.grip i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.5);
}

.tile {
  position: relative;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.94);
  flex-shrink: 0;
  text-decoration: none;
  transition: transform 0.12s ease;
}

.tile:hover {
  transform: translateY(-1px);
}

.tile img {
  position: absolute;
  inset: 0;
  margin: auto;
  width: 15px;
  height: 15px;
  object-fit: contain;
  border-radius: 3px;
}

.tile__initial {
  color: #1a1a1a;
  font: 700 11px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.sep {
  width: 1px;
  height: 14px;
  margin: 0 4px;
  background: rgba(255, 255, 255, 0.14);
  flex-shrink: 0;
}

.act {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}

.act:hover {
  background: rgba(255, 255, 255, 0.14);
}

.tile:focus-visible,
.act:focus-visible,
.notch:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.85);
  outline-offset: 1px;
}

@keyframes notch-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-2px); }
  75% { transform: translateX(2px); }
}

.act.shake {
  animation: notch-shake 0.3s ease;
}

.tip {
  position: absolute;
  top: calc(100% + 6px);
  transform: translateX(-50%);
  padding: 4px 7px;
  border-radius: 4px;
  pointer-events: none;
  background: rgba(12, 12, 14, 0.96);
  color: #fff;
  font: 600 10px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.tip[data-show] {
  opacity: 1;
}

:host([data-edge="bottom"]) .tip {
  bottom: calc(100% + 6px);
  top: auto;
}

@media (prefers-reduced-motion: reduce) {
  .notch,
  .idle,
  .open,
  .tile,
  .tip {
    transition: none !important;
  }
  .act {
    animation: none !important;
  }
}
`;

init();
