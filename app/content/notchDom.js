/** Small DOM helpers of the notch. Every node is made here, never with innerHTML. */

import { LINES } from '../icons/glyphs';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** An element with a class and children. Text becomes a text node, null is left out. */
export function el(tag, cls, ...kids) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const kid of kids) if (kid != null && kid !== false) node.append(kid);
  if (tag === 'button') node.type = 'button';
  return node;
}

export function svgEl(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

/** A line icon. `solid` fills its shape: used for "on" and for the player's buttons. */
export function glyph(name, { size = 16, solid = false } = {}) {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', focusable: 'false', 'data-icon': name });
  svg.append(svgEl('path', {
    d: LINES[name], fill: solid ? 'currentColor' : 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  }));
  return svg;
}

/** Swap the icon of `node`, only when it is another one. */
export function setGlyph(node, name, opts) {
  const key = `${name}${opts?.solid ? '+' : ''}`;
  if (node._glyph === key) return;
  node._glyph = key;
  node.replaceChildren(glyph(name, opts));
}

/** Write a text only when it differs, so a tick touches as little as it can. */
export function put(node, text) {
  const next = text ?? '';
  if (node.textContent !== next) node.textContent = next;
}

export function attr(node, name, value) {
  if (value == null || value === false) node.removeAttribute(name);
  else if (node.getAttribute(name) !== String(value)) node.setAttribute(name, String(value));
}

/** Set a CSS property, only when it changes. Null takes it away. */
export function css(node, name, value) {
  if (node.style.getPropertyValue(name) === (value ?? '')) return;
  if (value) node.style.setProperty(name, value);
  else node.style.removeProperty(name);
}

/** Take a part out of reach of the pointer and the keyboard, or give it back. */
export function still(node, on) {
  if (node.inert !== on) node.inert = on;
}

export function tone(node, value) {
  attr(node, 'data-tone', value);
}

/** An icon-only button. Its name is the tooltip too, with `keys` when it has a key. */
export function iconButton(label, icon, { solid, keys, onClick } = {}) {
  const btn = el('button', 'n-ib');
  setGlyph(btn, icon, { solid });
  named(btn, label, keys);
  if (onClick) btn.addEventListener('click', onClick);
  return btn;
}

export function named(btn, label, keys, tip = label) {
  attr(btn, 'aria-label', label);
  attr(btn, 'data-tip', tip);
  attr(btn, 'data-keys', keys);
}

/** A text button: plain (soft fill), `text`, `primary` or `danger` (with `text`). */
export function button(label, { kind = '', onClick, aria } = {}) {
  const cls = kind.split(' ').filter(Boolean).map((k) => ` n-btn--${k}`).join('');
  const btn = el('button', `n-btn${cls}`, label);
  if (aria) btn.setAttribute('aria-label', aria);
  if (onClick) btn.addEventListener('click', onClick);
  return btn;
}

export function link(cls, url, ...kids) {
  const a = el('a', cls, ...kids);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noreferrer';
  return a;
}

/** A site's icon, with its first letter until the picture is there (or for good, offline). */
export function favicon(host, name) {
  const box = el('span', 'n-fav', (name || host || '?').charAt(0).toUpperCase());
  const img = document.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  img.addEventListener('load', () => {
    box.replaceChildren(img);
    box.setAttribute('data-pic', '');
  });
  img.addEventListener('error', () => img.remove());
  img.src = `https://api.undistracted.me/favicon?domain=${encodeURIComponent(host)}&sz=64`;
  box.append(img);
  return box;
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return String(url || '');
  }
}

/** The part of a ring that is still to go. */
export function countdownRing() {
  const len = 2 * Math.PI * 12;
  const svg = svgEl('svg', { viewBox: '0 0 28 28', 'aria-hidden': 'true' });
  const track = svgEl('circle', { cx: 14, cy: 14, r: 12 });
  const arc = svgEl('circle', { cx: 14, cy: 14, r: 12, 'stroke-dasharray': len.toFixed(1) });
  svg.append(track, arc);
  const num = el('b');
  return {
    node: el('span', 'n-ring', svg, num),
    set(text, share) {
      put(num, text);
      arc.style.strokeDashoffset = String(len * (1 - share));
    },
  };
}
