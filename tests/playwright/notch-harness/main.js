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
  shadow = host.attachShadow({ mode: 'open' });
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
  const edge = shadow.querySelector('.n-edge');
  const fill = edge ? edge.querySelector('i') : null;
  const more = shadow.querySelector('.n-more');
  const tab = shadow.querySelector('.n-tab');
  const shell = shadow.querySelector('.n-shell');
  const pin = shadow.querySelector('.n-tools button');
  return {
    dataView: rootEl.getAttribute('data-view'),
    dataEdge: rootEl.getAttribute('data-edge'),
    dataTone: rootEl.getAttribute('data-tone'),
    dataGlow: rootEl.getAttribute('data-glow'),
    dataPulse: rootEl.getAttribute('data-pulse'),
    edgeProg: edge ? edge.hasAttribute('data-prog') : false,
    edgeP: fill ? fill.style.getPropertyValue('--p') : null,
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

window.__notch = {
  mount,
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
