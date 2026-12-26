/**
 * Element targeting shared by the recorder and the player.
 *
 * A target is a small, serializable descriptor with up to five selector
 * candidates ordered from most stable to least stable:
 *   tid  data-testid / data-test / data-qa
 *   id   a stable element id
 *   name the `name` attribute
 *   aria the `aria-label` attribute
 *   ph   placeholder or title
 *   text exact visible text (with an index among same-text matches)
 *   css  a short structural path
 *
 * Only selector strings ever reach `querySelector`/`querySelectorAll`, inside
 * try/catch. No `eval`, no `Function`, no HTML parsing of step data.
 *
 * @since 5.4.0
 */

import { MAX_SELECTOR_CHARS, cleanLabel } from './schema.js';

/** The run and record bar this extension puts on a page. */
export const BAR_HOST_ID = 'um-flow-bar-host';

/** Candidates that only say where something sits or what kind of thing it is. */
const POSITIONAL_KINDS = new Set(['css', 'role']);

/** Boxes somebody writes in: what is in them is no way to find them again. */
const WRITTEN = 'textarea, [contenteditable]:not([contenteditable="false"])';

/** Elements whose text is what they hold now, so it is not their name. */
const HOLDS_VALUE = `${WRITTEN}, select, [role="combobox"], [aria-haspopup="listbox"], .select2-selection, .ng-select-container, mat-select`;

function matches(el, selector) {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
}

/** Ids and classes that are generated per render and must be skipped. */
const GENERATED_RE = /\d{4,}|[0-9a-f]{8,}|^:r|^radix-|^headlessui-|^ember\d/i;

/** Tag-level role fallbacks used only for display. */
const IMPLICIT_ROLE = {
  a: 'link',
  button: 'button',
  select: 'combobox',
  textarea: 'textbox',
  summary: 'button',
};

const TEXT_SELECTOR_TAGS = 'a, button, summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="option"], label, span, div, p, h1, h2, h3, h4, h5, h6, li, td, th';

function cssEscape(value) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value);
  return String(value).replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`);
}

function attr(el, name) {
  try {
    return el?.getAttribute?.(name) ?? '';
  } catch {
    return '';
  }
}

function tagName(el) {
  return (el?.tagName || '').toLowerCase();
}

/** True when an id looks generated and unstable. */
export function isGeneratedId(id) {
  if (typeof id !== 'string' || !id) return true;
  return GENERATED_RE.test(id);
}

/** Visible, whitespace-collapsed text of an element. */
function visibleText(el) {
  try {
    return cleanLabel(el.textContent ?? '');
  } catch {
    return '';
  }
}

/** Human name for an element: aria-label > text > placeholder > name attr. */
export function elementName(el, max = 40) {
  const aria = attr(el, 'aria-label');
  if (aria) return cleanLabel(aria).slice(0, max);
  const text = matches(el, HOLDS_VALUE) ? '' : visibleText(el);
  if (text) return text.slice(0, max);
  const placeholder = attr(el, 'placeholder') || attr(el, 'title');
  if (placeholder) return cleanLabel(placeholder).slice(0, max);
  const name = attr(el, 'name');
  if (name) return cleanLabel(name).slice(0, max);
  // A button made from an input shows its value.
  if (matches(el, 'input[type="submit"], input[type="button"], input[type="reset"]')) {
    return cleanLabel(attr(el, 'value')).slice(0, max);
  }
  return '';
}

/** A positional match must still be what was recorded: the same tag and name. */
function looksRecorded(el, target) {
  if (target.tag && tagName(el) !== target.tag) return false;
  if (!target.name) return true;
  const name = cleanLabel(elementName(el));
  // A box with no label of its own: older flows named it after what was in it.
  if (!name && matches(el, HOLDS_VALUE)) return true;
  return name === cleanLabel(target.name);
}

function cssAttrValue(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function countMatches(doc, selector) {
  try {
    return queryAllDeep(doc, selector).length;
  } catch {
    return 0;
  }
}

// Finding shadow roots means walking every element, so one lookup walks once
// however many selectors it tries. Held only while that lookup runs.
let rootCache = null;

function oneWalk(lookup) {
  return (...args) => {
    if (rootCache) return lookup(...args);
    rootCache = new Map();
    try {
      return lookup(...args);
    } finally {
      rootCache = null;
    }
  };
}

/** The document plus every open shadow root below it. */
function collectRoots(root) {
  const known = rootCache?.get(root);
  if (known) return known;
  const roots = [root];
  try {
    const walker = root.querySelectorAll('*');
    for (const el of walker) {
      if (el.shadowRoot) roots.push(el.shadowRoot);
    }
  } catch {
    /* ignore exotic documents */
  }
  rootCache?.set(root, roots);
  return roots;
}

/** querySelectorAll across the document and open shadow roots. */
function queryAllDeep(root, selector) {
  const out = [];
  for (const scope of collectRoots(root)) {
    try {
      out.push(...scope.querySelectorAll(selector));
    } catch {
      /* bad selector in one root does not poison the rest */
    }
  }
  return out;
}

function queryOneDeep(root, selector) {
  for (const scope of collectRoots(root)) {
    try {
      const hit = scope.querySelector(selector);
      if (hit) return hit;
    } catch {
      /* try the next root */
    }
  }
  return null;
}

function shortSelector(kind, value) {
  if (typeof value !== 'string' || !value || value.length > MAX_SELECTOR_CHARS) return null;
  return { k: kind, v: value };
}

/** Exact-text matches for a target (element text equals the stored text). */
function textMatches(rawTarget, doc) {
  const wanted = rawTarget?.text || rawTarget?.name || '';
  if (!wanted) return [];
  const scope = rawTarget?.tag
    ? queryAllDeep(doc, rawTarget.tag)
    : queryAllDeep(doc, TEXT_SELECTOR_TAGS);
  const out = [];
  for (const el of scope) {
    if (visibleText(el) === wanted) out.push(el);
  }
  return out;
}

/** Build a short structural CSS path anchored at a stable ancestor. */
function buildCssPath(el) {
  const parts = [];
  let node = el;
  let depth = 0;
  while (node && node.nodeType === 1 && depth < 5) {
    const tag = tagName(node);
    if (!tag || tag === 'html' || tag === 'body') break;

    const id = node.id;
    if (id && !isGeneratedId(id) && countMatches(document, `#${cssEscape(id)}`) === 1) {
      parts.unshift(`#${cssEscape(id)}`);
      break;
    }

    let index = 1;
    let sibling = node;
    while ((sibling = sibling.previousElementSibling)) {
      if (tagName(sibling) === tag) index += 1;
    }
    parts.unshift(`${tag}:nth-of-type(${index})`);
    node = node.parentElement;
    depth += 1;
  }
  return parts.join(' > ');
}

/**
 * Build a target descriptor from a live element. Candidates that are not
 * unique are skipped (text candidates keep an index among same-text matches).
 *
 * @param {Element} el
 * @param {Document} [doc]
 * @returns {{sel:object[],tag:string,role?:string,name?:string,text?:string}|null}
 */
function buildTargetFor(el, doc = document) {
  if (!el || el.nodeType !== 1) return null;
  const tag = tagName(el);
  if (!tag) return null;

  const seen = new Set();
  const sel = [];
  const push = (candidate) => {
    if (!candidate || !candidate.v) return;
    const key = `${candidate.k}:${candidate.v}:${candidate.i ?? ''}`;
    if (seen.has(key) || sel.length >= 5) return;
    seen.add(key);
    sel.push(candidate);
  };

  const testId =
    attr(el, 'data-testid') || attr(el, 'data-test') || attr(el, 'data-qa');
  if (testId) {
    const candidate = shortSelector('tid', `[data-testid="${cssAttrValue(testId)}"]`);
    if (candidate && countMatches(doc, candidate.v) === 1) push(candidate);
  }

  const id = el.id;
  if (id && !isGeneratedId(id)) {
    const candidate = shortSelector('id', `#${cssEscape(id)}`);
    if (candidate && countMatches(doc, candidate.v) === 1) push(candidate);
  }

  const name = attr(el, 'name');
  if (name && !GENERATED_RE.test(name)) {
    const candidate = shortSelector('name', `${tag}[name="${cssAttrValue(name)}"]`);
    if (candidate && countMatches(doc, candidate.v) === 1) push(candidate);
  }

  const aria = attr(el, 'aria-label');
  if (aria) {
    const role = attr(el, 'role');
    const base = role ? `${tag}[role="${cssEscape(role)}"]` : tag;
    const candidate = shortSelector('aria', `${base}[aria-label="${cssAttrValue(aria)}"]`);
    if (candidate && countMatches(doc, candidate.v) === 1) push(candidate);
  }

  // A stable, explicit ARIA role (e.g. Select2's `input[role="textbox"]` search
  // field or `span[role="combobox"]` opener) is a reliable anchor when the
  // element has no id, name, aria-label or placeholder.
  const roleValue = attr(el, 'role');
  if (roleValue && roleValue !== 'presentation' && roleValue !== 'none' && !GENERATED_RE.test(roleValue)) {
    const candidate = shortSelector('role', `${tag}[role="${cssEscape(roleValue)}"]`);
    if (candidate && countMatches(doc, candidate.v) === 1) push(candidate);
  }

  const ph = attr(el, 'placeholder') || attr(el, 'title');
  if (ph) {
    const attrName = attr(el, 'placeholder') ? 'placeholder' : 'title';
    const candidate = shortSelector('ph', `${tag}[${attrName}="${cssAttrValue(ph)}"]`);
    if (candidate && countMatches(doc, candidate.v) === 1) push(candidate);
  }

  const text = matches(el, WRITTEN) ? '' : visibleText(el);
  if (text && text.length <= 80) {
    const virtual = { tag, text };
    const same = textMatches(virtual, doc);
    if (same.length > 0) {
      const index = same.indexOf(el);
      if (index >= 0) push({ k: 'text', v: text, i: index });
    }
  }

  const css = buildCssPath(el);
  if (css) {
    const candidate = shortSelector('css', css);
    if (candidate && countMatches(doc, candidate.v) === 1) push(candidate);
  }

  if (sel.length === 0) return null;

  const out = { sel, tag };
  const role = attr(el, 'role') || IMPLICIT_ROLE[tag] || '';
  if (role) out.role = role;
  const humanName = elementName(el);
  if (humanName) out.name = humanName;
  if (text && text.length <= 80) out.text = text;
  return out;
}

export const buildTarget = oneWalk(buildTargetFor);

/**
 * Resolve one candidate to an element.
 *
 * @param {object} candidate `{ k, v, i }`
 * @param {object} target Parent target (for the text tag hint)
 * @param {Document} doc
 * @returns {Element|null}
 */
function resolveCandidate(candidate, target, doc) {
  if (!candidate || typeof candidate.v !== 'string') return null;
  try {
    if (candidate.k === 'text') {
      const matches = textMatches({ tag: target?.tag, text: candidate.v }, doc);
      const index = Number.isInteger(candidate.i) ? candidate.i : 0;
      return matches[index] ?? matches[0] ?? null;
    }
    return queryOneDeep(doc, candidate.v);
  } catch {
    return null;
  }
}

/** True when the element has a non-zero box and is not hidden. */
export function isVisible(el) {
  if (!el || el.nodeType !== 1) return false;
  try {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const view = el.ownerDocument?.defaultView;
    const style = view?.getComputedStyle ? view.getComputedStyle(el) : null;
    if (style && (style.visibility === 'hidden' || style.display === 'none')) return false;
    return true;
  } catch {
    return false;
  }
}

/** True when the control is not disabled. */
export function isEnabled(el) {
  if (!el) return false;
  if (el.disabled === true) return false;
  if (attr(el, 'aria-disabled') === 'true') return false;
  return true;
}

/**
 * True when another element sits on top of the center of `el`. A child of the
 * target is not "covering" it.
 */
export function isCovered(el, doc = document) {
  if (!el || typeof doc.elementFromPoint !== 'function') return false;
  try {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    if (x < 0 || y < 0 || x > (doc.defaultView?.innerWidth ?? 0) || y > (doc.defaultView?.innerHeight ?? 0)) {
      return false;
    }
    let hit = doc.elementFromPoint(x, y);
    // The run's own bar floats over the page but is never in a step's way.
    if (hit?.id === BAR_HOST_ID) {
      hit = doc.elementsFromPoint?.(x, y).find((node) => node.id !== BAR_HOST_ID) ?? null;
    }
    if (!hit) return false;
    return !(el === hit || el.contains(hit) || hit.contains(el));
  } catch {
    return false;
  }
}

/**
 * Resolve a target with a reason, so the player can report a precise failure.
 *
 * @param {object|null} target
 * @param {Document} [doc]
 * @param {{checkVisible?:boolean,checkCovered?:boolean}} [opts]
 * @returns {{el:Element|null,reason:'not_found'|'covered'|'disabled'|null}}
 */
function probe(target, doc = document, opts = {}) {
  const checkVisible = opts.checkVisible !== false;
  const checkCovered = opts.checkCovered !== false;
  const candidates = Array.isArray(target?.sel) ? target.sel : [];
  if (candidates.length === 0) return { el: null, reason: 'not_found' };

  let sawCovered = false;
  let sawDisabled = false;

  for (const candidate of candidates) {
    const el = resolveCandidate(candidate, target, doc);
    if (!el) continue;
    if (POSITIONAL_KINDS.has(candidate.k) && !looksRecorded(el, target)) continue;
    if (checkVisible && !isVisible(el)) continue;
    if (!isEnabled(el)) {
      sawDisabled = true;
      continue;
    }
    if (checkCovered && isCovered(el, doc)) {
      sawCovered = true;
      continue;
    }
    return { el, reason: null };
  }

  if (sawCovered) return { el: null, reason: 'covered' };
  if (sawDisabled) return { el: null, reason: 'disabled' };
  return { el: null, reason: 'not_found' };
}

export const probeTarget = oneWalk(probe);

/**
 * Convenience wrapper returning just the element.
 *
 * @param {object|null} target
 * @param {Document} [doc]
 * @param {object} [opts]
 * @returns {Element|null}
 */
export function resolveTarget(target, doc = document, opts = {}) {
  return probeTarget(target, doc, opts).el;
}

/** Selector kinds that stay meaningful when scoped to a repeating container. */
const RELATIVE_KINDS = new Set(['text', 'role', 'aria', 'name', 'ph']);

/** Resolve a scope (array of `{ selector, index }`, outermost first) to its innermost element. */
function resolveScopeRoot(scope, doc) {
  let root = doc;
  for (const entry of Array.isArray(scope) ? scope : []) {
    const list = queryAllDeep(root, entry.selector);
    if (!list[entry.index]) return null;
    root = list[entry.index];
  }
  return root;
}

/** Exact-text matches for `wanted` confined to `root` (and its open shadow roots). */
function textMatchesIn(root, wanted, tag) {
  if (!wanted) return [];
  const scope = tag ? queryAllDeep(root, tag) : queryAllDeep(root, TEXT_SELECTOR_TAGS);
  const out = [];
  for (const el of scope) {
    if (visibleText(el) === wanted) out.push(el);
  }
  return out;
}

/**
 * Resolve a target relative to a scope, dropping document-anchored candidates
 * (id, css, tid) that would not resolve inside a repeating container.
 *
 * @param {object|null} target
 * @param {Array<{selector:string,index:number}>} scope outermost-first
 * @param {Document} [doc]
 * @param {{checkVisible?:boolean,checkCovered?:boolean}} [opts]
 * @returns {{el:Element|null,reason:'not_found'|'covered'|'disabled'|null}}
 */
function probeScoped(target, scope, doc = document, opts = {}) {
  const root = resolveScopeRoot(scope, doc);
  if (!root) return { el: null, reason: 'not_found' };
  const checkVisible = opts.checkVisible !== false;
  const checkCovered = opts.checkCovered !== false;
  const candidates = (Array.isArray(target?.sel) ? target.sel : []).filter((c) =>
    RELATIVE_KINDS.has(c?.k),
  );
  if (candidates.length === 0) return { el: null, reason: 'not_found' };

  let sawCovered = false;
  let sawDisabled = false;

  for (const candidate of candidates) {
    let el = null;
    if (candidate.k === 'text') {
      el = textMatchesIn(root, candidate.v, target?.tag)[0] ?? null;
    } else {
      el = queryOneDeep(root, candidate.v);
    }
    if (!el) continue;
    if (POSITIONAL_KINDS.has(candidate.k) && !looksRecorded(el, target)) continue;
    if (checkVisible && !isVisible(el)) continue;
    if (!isEnabled(el)) {
      sawDisabled = true;
      continue;
    }
    if (checkCovered && isCovered(el, doc)) {
      sawCovered = true;
      continue;
    }
    return { el, reason: null };
  }

  if (sawCovered) return { el: null, reason: 'covered' };
  if (sawDisabled) return { el: null, reason: 'disabled' };
  return { el: null, reason: 'not_found' };
}

export const probeScopedTarget = oneWalk(probeScoped);

/** Strip the trailing `:nth-of-type(n)` from a structural CSS path. */
function stripNth(selector) {
  return selector.replace(/:nth-of-type\(\d+\)$/, '');
}

/**
 * Enumerate the matches of a loop anchor and derive the repeating container.
 *
 * @param {object|null} anchorTarget
 * @param {Array<{selector:string,index:number}>} scope outermost-first
 * @param {Document} [doc]
 * @returns {{count:number,container:string|null}}
 */
function enumerate(anchorTarget, scope, doc = document) {
  const root = resolveScopeRoot(scope, doc);
  if (!root) return { count: 0, container: null };

  const candidates = Array.isArray(anchorTarget?.sel) ? anchorTarget.sel : [];
  const textCand = candidates.find((c) => c?.k === 'text');
  let matches = null;
  if (textCand) {
    matches = textMatchesIn(root, textCand.v, anchorTarget?.tag);
  } else {
    for (const kind of ['aria', 'name', 'ph', 'role']) {
      const cand = candidates.find((c) => c?.k === kind);
      if (!cand) continue;
      const found = queryAllDeep(root, cand.v);
      if (found.length > 0) {
        matches = found;
        break;
      }
    }
  }

  // No shareable candidate: the anchor is a unique document-anchored element.
  if (!matches) {
    const { el } = probeTarget(anchorTarget, root);
    return { count: el ? 1 : 0, container: null };
  }

  const count = matches.length;
  if (count <= 1) return { count, container: null };

  let container = matches[0];
  while (
    container &&
    container.parentElement &&
    matches.filter((m) => container.contains(m)).length > 1
  ) {
    container = container.parentElement;
  }

  let selector = stripNth(buildCssPath(container));
  while (container && container.parentElement && countMatches(doc, selector) !== count) {
    container = container.parentElement;
    selector = stripNth(buildCssPath(container));
  }
  return { count, container: selector };
}

export const enumerateAnchor = oneWalk(enumerate);

/** Build the human label stored on a recorded step. */
export function stepLabel(type, target, extra = {}) {
  const name = target?.name || target?.text || '';
  const quoted = name ? `"${name.slice(0, 40)}"` : 'something';
  switch (type) {
    case 'goto': {
      try {
        const u = new URL(extra.url);
        const path = u.pathname === '/' ? '' : u.pathname;
        return `Open ${u.host}${path}${u.hash}`.slice(0, 80);
      } catch {
        return 'Open a page';
      }
    }
    case 'click':
      return `Click ${quoted}`.slice(0, 80);
    case 'type':
      return `Type in ${quoted}`.slice(0, 80);
    case 'select':
      return extra.value ? `Choose "${String(extra.value).slice(0, 30)}"` : `Choose in ${quoted}`;
    case 'check':
      return `${extra.checked ? 'Tick' : 'Untick'} ${quoted}`.slice(0, 80);
    case 'key':
      return `Press ${extra.key ?? 'a key'}`;
    case 'wait': {
      const seconds = Math.round((extra.ms ?? 1000) / 1000);
      return `Wait ${seconds} second${seconds === 1 ? '' : 's'}`;
    }
    case 'handoff':
      return extra.label || 'Your turn';
    default:
      return 'Step';
  }
}
