/**
 * Notch strip renderer harness.
 *
 * Bundles the dependency-free renderer (app/content/notchView.js) and exposes a
 * tiny `window.__notch` API so the Playwright spec can mount, drive and inspect
 * the strip without the chrome extension boot script.
 *
 * The host mirrors the production boot (`notch.js`): a full-viewport fixed div
 * with `pointer-events: none`, while the renderer re-enables pointer events on
 * its own `.n` root. Everything is vanilla; no chrome APIs are touched here.
 */

import { createNotchView } from '../../../app/content/notchView.js';

let hostEl = null;
let shadow = null;
let view = null;
let actions = [];
let viewChanges = [];

function ensureHost() {
  if (hostEl) return hostEl;
  hostEl = document.createElement('div');
  hostEl.id = 'um-notch';
  hostEl.style.position = 'fixed';
  hostEl.style.top = '0';
  hostEl.style.left = '0';
  hostEl.style.right = '0';
  hostEl.style.bottom = '0';
  hostEl.style.zIndex = '2147483647';
  hostEl.style.pointerEvents = 'none';
  document.body.appendChild(hostEl);
  return hostEl;
}

function destroy() {
  if (view) {
    view.destroy();
    view = null;
  }
  if (hostEl) {
    hostEl.remove();
    hostEl = null;
  }
  shadow = null;
}

function mount(opts = {}) {
  destroy();
  const host = ensureHost();
  // `closed: true` mirrors the content script, which attaches a closed root.
  shadow = host.attachShadow({ mode: opts.closed ? 'closed' : 'open' });
  actions = [];
  viewChanges = [];
  view = createNotchView({
    root: shadow,
    mode: opts.mode ?? 'live',
    now: opts.now ?? Date.now(),
    snapshot: opts.snapshot ?? {},
    settings: opts.settings ?? {},
    host: opts.host ?? 'example.com',
    onAction: (a) => actions.push(a),
    onViewChange: (v) => viewChanges.push(v),
  });
  return true;
}

function update(partial) {
  if (!view) return false;
  view.update(partial);
  return true;
}

function read() {
  if (!shadow) return null;
  const rootEl = shadow.querySelector('.n');
  if (!rootEl) return null;
  const brk = shadow.querySelector('.n-brk');
  const more = shadow.querySelector('.n-more');
  const tab = shadow.querySelector('.n-tab');
  const shell = shadow.querySelector('.n-shell');
  const pin = shadow.querySelector('.n-tools button');
  return {
    dataView: rootEl.getAttribute('data-view'),
    dataEdge: rootEl.getAttribute('data-edge'),
    dataTheme: rootEl.getAttribute('data-theme'),
    breakLabel: brk ? (brk.querySelector('.n-ring b')?.textContent ?? null) : null,
    tabExpanded: tab ? tab.getAttribute('aria-expanded') : null,
    tabLabel: tab ? tab.getAttribute('aria-label') : null,
    morePresent: Boolean(more),
    moreText: more ? more.textContent : null,
    moreExpanded: more ? more.getAttribute('aria-expanded') : null,
    rowCount: shadow.querySelectorAll('.n-row').length,
    shellW: shell ? shell.style.getPropertyValue('--w') : null,
    shellH: shell ? shell.style.getPropertyValue('--h') : null,
    pinPressed: pin ? pin.getAttribute('aria-pressed') : null,
    pinLabel: pin ? pin.getAttribute('aria-label') : null,
  };
}

/** Centre of a node in the (possibly closed) root, for real mouse input. */
function centerOf(selector, nth = 0) {
  const node = shadow ? shadow.querySelectorAll(selector)[nth] : null;
  if (!node) return null;
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

window.__notch = {
  mount,
  centerOf,
  update,
  destroy,
  read,
  get actions() {
    return actions.slice();
  },
  get viewChanges() {
    return viewChanges.slice();
  },
};
