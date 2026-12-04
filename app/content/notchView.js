/**
 * notchView.js
 *
 * Dependency-free vanilla-DOM renderer for the Notch strip. It imports only the
 * pure model (`notchModel.js`) and builds every node with `createElementNS` and
 * `createElement` inside the caller's Shadow DOM root (never `innerHTML`).
 *
 * Shared by the live content script (mode `'live'`) and the settings preview
 * (mode `'preview'`). The view never talks to chrome directly: everything the
 * user can trigger is reported through the injected `onAction` callback, so the
 * preview can substitute a demo callback that does not touch storage or send
 * messages. `mode` is therefore informational; both modes render identically.
 *
 * API:
 *   const view = createNotchView({ root, mode, now, snapshot, settings, host,
 *       onAction, onViewChange });
 *   view.update({ now, snapshot, settings, host }); // patch in place
 *   view.destroy();
 *
 * `settings` is `{ position, modules, options, behavior, forceView? }`, matching
 * the `notch_settings` mirror minus `enabled`. `forceView` is optional and used
 * only by the settings preview to pin the shell to a specific state.
 */

import {
  TIMING,
  LAYOUT,
  optionValue,
  segWidth,
  fmtMMSS,
  fmtClock,
  fmtWhen,
  fmtIn,
  fmtAgo,
  dueTone,
  countUnread,
  ALERT_TONE,
  isPeekAllowed,
  resolveLive,
  visibleTasks,
  hasContent,
  packRows,
  DEFAULT_MODULES,
  DEFAULT_BEHAVIOR,
} from './notchModel';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MIN_MS = 60000;

/* ============================================================================
 * Glyphs (16 grid, filled). Each icon is an array of shapes. A shape is a path
 * (`{ d }`, optionally `{ d, fillRule: 'evenodd' }`), a circle (`{ cx, cy, r }`)
 * or a rect (`{ x, y, w, h, rx }`). Copied from the 5.3.0 reference section 2.
 * ========================================================================== */

const ICONS = {
  bookmark: [
    { d: 'M2 2v13.5a.5.5 0 0 0 .74.439L8 13.069l5.26 2.87A.5.5 0 0 0 14 15.5V2a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2' },
  ],
  binoculars: [
    { d: 'M4.5 1A1.5 1.5 0 0 0 3 2.5V3h4v-.5A1.5 1.5 0 0 0 5.5 1zM7 4v1h2V4h4v.882a.5.5 0 0 0 .276.447l.895.447A1.5 1.5 0 0 1 15 7.118V13H9v-1.5a.5.5 0 0 1 .146-.354l.854-.853V9.5a.5.5 0 0 0-.5-.5h-3a.5.5 0 0 0-.5.5v.793l.854.853A.5.5 0 0 1 7 11.5V13H1V7.118a1.5 1.5 0 0 1 .83-1.342l.894-.447A.5.5 0 0 0 3 4.882V4zM1 14v.5A1.5 1.5 0 0 0 2.5 16h3A1.5 1.5 0 0 0 7 14.5V14zm8 0v.5a1.5 1.5 0 0 0 1.5 1.5h3a1.5 1.5 0 0 0 1.5-1.5V14zm4-11H9v-.5A1.5 1.5 0 0 1 10.5 1h1A1.5 1.5 0 0 1 13 2.5z' },
  ],
  eyeSlash: [
    { d: 'm10.79 12.912-1.614-1.615a3.5 3.5 0 0 1-4.474-4.474l-2.06-2.06C.938 6.278 0 8 0 8s3 5.5 8 5.5a7 7 0 0 0 2.79-.588M5.21 3.088A7 7 0 0 1 8 2.5c5 0 8 5.5 8 5.5s-.939 1.721-2.641 3.238l-2.062-2.062a3.5 3.5 0 0 0-4.474-4.474z' },
    { d: 'M5.525 7.646a2.5 2.5 0 0 0 2.829 2.829zm4.95.708-2.829-2.83a2.5 2.5 0 0 1 2.829 2.829zm3.171 6-12-12 .708-.708 12 12z' },
  ],
  done: [
    { d: 'M12.736 3.97a.733.733 0 0 1 1.047 0c.286.289.29.756.01 1.05L7.88 12.01a.733.733 0 0 1-1.065.02L3.217 8.384a.757.757 0 0 1 0-1.06.733.733 0 0 1 1.047 0l3.052 3.093 5.4-6.425z' },
  ],
  cloudSun: [
    { d: 'M11.473 11a4.5 4.5 0 0 0-8.72-.99A3 3 0 0 0 3 16h8.5a2.5 2.5 0 0 0 0-5z' },
    { d: 'M10.5 1.5a.5.5 0 0 0-1 0v1a.5.5 0 0 0 1 0zm3.743 1.964a.5.5 0 1 0-.707-.707l-.708.707a.5.5 0 0 0 .708.708zm-7.779-.707a.5.5 0 0 0-.707.707l.707.708a.5.5 0 1 0 .708-.708zm1.734 3.374a2 2 0 1 1 3.296 2.198q.3.423.516.898a3 3 0 1 0-4.84-3.225q.529.017 1.028.129m4.484 4.074c.6.215 1.125.59 1.522 1.072a.5.5 0 0 0 .039-.742l-.707-.707a.5.5 0 0 0-.854.377M14.5 6.5a.5.5 0 0 0 0 1h1a.5.5 0 0 0 0-1z' },
  ],
  pin: [
    { cx: '8', cy: '5.5', r: '4' },
    { x: '7.25', y: '9', w: '1.5', h: '6', rx: '.75' },
  ],
  sliders: [
    { x: '1', y: '3', w: '14', h: '1.6', rx: '.8' },
    { x: '1', y: '7.2', w: '14', h: '1.6', rx: '.8' },
    { x: '1', y: '11.4', w: '14', h: '1.6', rx: '.8' },
    { cx: '10.5', cy: '3.8', r: '2.2' },
    { cx: '5', cy: '8', r: '2.2' },
    { cx: '11.5', cy: '12.2', r: '2.2' },
  ],
  playTri: [{ d: 'M4.5 2.8l8 5.2-8 5.2z' }],
  pause: [
    { x: '3.5', y: '2.5', w: '3', h: '11', rx: '.8' },
    { x: '9.5', y: '2.5', w: '3', h: '11', rx: '.8' },
  ],
  next: [{ d: 'M2.5 3l8 5-8 5zM11 3h2v10h-2z' }],
  prev: [{ d: 'M13.5 3l-8 5 8 5zM5 3H3v10h2z' }],
};

function appendShape(svg, shape) {
  if (shape.d != null) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', shape.d);
    if (shape.fillRule) {
      p.setAttribute('fill-rule', shape.fillRule);
      p.setAttribute('clip-rule', shape.fillRule);
    }
    svg.appendChild(p);
  } else if (shape.cx != null) {
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', shape.cx);
    c.setAttribute('cy', shape.cy);
    c.setAttribute('r', shape.r);
    svg.appendChild(c);
  } else {
    const r = document.createElementNS(SVG_NS, 'rect');
    r.setAttribute('x', shape.x);
    r.setAttribute('y', shape.y);
    r.setAttribute('width', shape.w);
    r.setAttribute('height', shape.h);
    if (shape.rx != null) r.setAttribute('rx', shape.rx);
    svg.appendChild(r);
  }
}

function glyph(name, size = 14) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const shape of ICONS[name] || []) appendShape(svg, shape);
  return svg;
}

/* ============================================================================
 * Notch CSS. Copied verbatim from the 5.3.0 reference (section 3). Raw colors
 * are allowed only here because the notch is always dark.
 * ========================================================================== */

export const NOTCH_CSS = `
.n{--accent:#7bc8a4;--amber:#e8a94a;--rose:#f0788c;--emerald:#5dd6a2;--sky:#7cc4f5;
--ink:#f1efea;--dim:rgba(241,239,234,.6);--line:rgba(255,255,255,.09);--hover:rgba(255,255,255,.07);
--surface:color-mix(in oklab,var(--accent) 5%,#121110);--glow:transparent;--bloom:transparent;
--ease:cubic-bezier(.23,1,.32,1);--r:10px;--rh:52px;--slant:12px;
position:absolute;z-index:5;color:var(--ink);
font:500 12px/1.25 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.n *{box-sizing:border-box;margin:0}
.n[data-edge=top]{top:0;left:50%;transform:translateX(-50%)}
.n[data-edge=bottom]{bottom:0;left:50%;transform:translateX(-50%)}
.n[data-edge=left]{left:0;top:50%;transform:translateY(-50%)}
.n[data-edge=right]{right:0;top:50%;transform:translateY(-50%)}
.n[data-edge=left],.n[data-edge=right]{--slant:8px}
.n[data-tone=accent]{--glow:var(--accent)}.n[data-tone=amber]{--glow:var(--amber)}.n[data-tone=rose]{--glow:var(--rose)}
.n[data-tone=emerald]{--glow:var(--emerald)}.n[data-tone=sky]{--glow:var(--sky)}
.n[data-glow=on]{--bloom:color-mix(in srgb,var(--glow) 70%,transparent)}
.n[data-view=live]{--r:14px;--slant:14px}.n[data-view=open]{--r:18px;--slant:16px}

.n-hit{padding:0 10px 10px;filter:drop-shadow(0 12px 22px rgba(0,0,0,.42)) drop-shadow(0 3px 7px var(--bloom))}
.n[data-edge=bottom] .n-hit{padding:10px 10px 0}
.n[data-edge=left] .n-hit{padding:10px 10px 10px 0}
.n[data-edge=right] .n-hit{padding:10px 0 10px 10px}

.n-shell{position:relative;width:var(--w);height:var(--h);overflow:hidden;background:var(--surface);
border-radius:0 0 var(--r) var(--r);
box-shadow:inset 0 0 0 1px var(--line);
clip-path:polygon(var(--slant) 0,calc(100% - var(--slant)) 0,100% var(--slant),100% 100%,0 100%,0 var(--slant));
transition:width .3s var(--ease),height .3s var(--ease),border-radius .3s var(--ease),box-shadow .3s ease}
.n[data-edge=bottom] .n-shell{border-radius:var(--r) var(--r) 0 0;
clip-path:polygon(0 0,100% 0,100% calc(100% - var(--slant)),calc(100% - var(--slant)) 100%,var(--slant) 100%,0 calc(100% - var(--slant)))}
.n[data-edge=left] .n-shell{border-radius:0 var(--r) var(--r) 0;
clip-path:polygon(0 var(--slant),var(--slant) 0,100% 0,100% 100%,var(--slant) 100%,0 calc(100% - var(--slant)))}
.n[data-edge=right] .n-shell{border-radius:var(--r) 0 0 var(--r);
clip-path:polygon(0 0,calc(100% - var(--slant)) 0,100% var(--slant),100% calc(100% - var(--slant)),calc(100% - var(--slant)) 100%,0 100%)}

.n-edge{position:absolute;pointer-events:none;opacity:0;transition:opacity .3s ease;overflow:hidden}
.n[data-edge=top] .n-edge{left:0;right:0;bottom:0;height:2px}
.n[data-edge=bottom] .n-edge{left:0;right:0;top:0;height:2px}
.n[data-edge=left] .n-edge{top:0;bottom:0;right:0;width:2px}
.n[data-edge=right] .n-edge{top:0;bottom:0;left:0;width:2px}
.n[data-glow=on] .n-edge{opacity:1}
.n-edge::before{content:"";position:absolute;inset:0;background:rgba(255,255,255,.1);opacity:0;transition:opacity .3s ease}
.n-edge[data-prog]::before{opacity:1}
.n-edge i{position:absolute;inset:0;background:var(--glow);transform-origin:0 50%;transform:scaleX(var(--p,1));transition:transform 1s linear}
.n[data-edge=left] .n-edge i,.n[data-edge=right] .n-edge i{transform-origin:50% 0;transform:scaleY(var(--p,1))}
.n[data-pulse=breath] .n-edge i{animation:n-breath 2.4s ease-in-out infinite}
@keyframes n-breath{0%,100%{opacity:.4}50%{opacity:1}}
.n-edge b{position:absolute;top:0;bottom:0;width:45%;left:0;background:linear-gradient(90deg,transparent,#fff,transparent);opacity:.9;animation:n-sweep .8s var(--ease) both}
.n[data-edge=left] .n-edge b,.n[data-edge=right] .n-edge b{animation:n-flash .6s ease both;width:100%}
@keyframes n-sweep{from{transform:translateX(-100%)}to{transform:translateX(240%)}}
@keyframes n-flash{from{opacity:.9}to{opacity:0}}

.n-tab{all:unset;box-sizing:border-box;position:absolute;inset:0;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:opacity .14s ease}
.n[data-view=open] .n-tab{opacity:0;pointer-events:none}
.n-tin{display:inline-flex;align-items:center;gap:8px;width:max-content;max-width:320px;padding:0 12px;white-space:nowrap;animation:n-in .18s ease both}
@keyframes n-in{from{opacity:0}to{opacity:1}}
.n-dot{width:5px;height:5px;border-radius:50%;background:var(--accent);flex:none}
.n-badge{min-width:14px;height:14px;padding:0 4px;border-radius:7px;background:var(--accent);color:#0b1410;font-size:10px;font-weight:700;line-height:14px;text-align:center}
.n-chip{padding:0 6px;height:16px;border-radius:8px;background:var(--hover);color:var(--dim);font-size:10px;font-weight:600;line-height:16px}
.n-live-v{max-width:140px}.n-live-s{max-width:160px;color:var(--dim);font-size:11px}

.n-strip{position:absolute;inset:0;display:flex;flex-direction:column;opacity:0;pointer-events:none;transition:opacity .1s ease}
.n[data-edge=bottom] .n-strip{flex-direction:column-reverse}
.n[data-view=open] .n-strip{opacity:1;pointer-events:auto;transition:opacity .2s ease .08s}
.n-row{flex:none;display:flex;align-items:stretch;height:var(--rh);padding:0 4px}
.n-row+.n-row{border-top:1px solid var(--line)}
.n[data-edge=bottom] .n-row+.n-row{border-top:0;border-bottom:1px solid var(--line)}

.n-seg{position:relative;flex:none;display:flex;align-items:center;gap:10px;min-width:0;padding:0 14px;opacity:0;transform:translateX(-4px);transition:opacity .1s ease,transform .1s ease}
.n[data-view=open] .n-seg{opacity:1;transform:none;transition:opacity .22s ease calc(70ms + var(--i,0) * 28ms),transform .26s var(--ease) calc(70ms + var(--i,0) * 28ms)}
.n-seg+.n-seg::before{content:"";position:absolute;left:0;top:26%;bottom:26%;width:1px;background:var(--line)}
.n-seg--tight{padding:0 8px}

.n-tx{display:flex;flex-direction:column;gap:1px;min-width:0}
.n-v{font-size:12px;font-weight:600;color:var(--ink)}
.n-s{font-size:11px;font-weight:500;color:var(--dim)}
.n-ell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.n-num{font-size:16px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.n-lines{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.n-l{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0}
.n-bar{width:3px;height:26px;border-radius:2px;background:var(--line);flex:none}
.n-bar[data-soon]{background:var(--amber)}
.n-sd{width:6px;height:6px;border-radius:50%;flex:none;background:var(--dim)}
.n-sd[data-tone=overdue],.n-sd[data-tone=rose]{background:var(--rose)}
.n-sd[data-tone=today],.n-sd[data-tone=amber]{background:var(--amber)}
.n-sd[data-tone=accent]{background:var(--accent)}.n-sd[data-tone=emerald]{background:var(--emerald)}.n-sd[data-tone=sky]{background:var(--sky)}
.n-warn{color:var(--rose)}.n-soon{color:var(--amber)}

.n-ib{all:unset;box-sizing:border-box;display:grid;place-items:center;width:24px;height:24px;border-radius:7px;color:var(--dim);cursor:pointer;transition:background .12s ease,color .12s ease,transform .12s ease}
.n-ib:hover{background:var(--hover);color:var(--ink)}.n-ib:active{transform:scale(.94)}.n-ib[aria-pressed=true]{color:var(--accent)}
.n-tools{position:relative;flex:none;width:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.n-tools::before{content:"";position:absolute;left:0;top:26%;bottom:26%;width:1px;background:var(--line)}
.n-more{all:unset;box-sizing:border-box;align-self:center;flex:none;width:32px;height:22px;margin:0 4px;border-radius:11px;background:var(--hover);color:var(--dim);font-size:11px;font-weight:600;line-height:22px;text-align:center;cursor:pointer;transition:background .12s ease,color .12s ease}
.n-more:hover,.n-more[aria-expanded=true]{background:rgba(255,255,255,.14);color:var(--ink)}

.n-sites{display:flex;gap:4px}
.n-site{all:unset;box-sizing:border-box;display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:#e7e5df;color:#1a1917;font-size:11px;font-weight:700;opacity:.82;cursor:pointer;transition:opacity .12s ease,transform .12s ease}
.n-site:hover{opacity:1;transform:translateY(-1px)}
.n-fav{display:grid;place-items:center;flex:none;width:16px;height:16px;border-radius:4px;background:#e7e5df;color:#1a1917;font-size:9px;font-weight:700;line-height:1}
.n-art{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:8px;background:color-mix(in srgb,var(--accent) 22%,#2a2825);font-weight:700}
.n-ctl{display:flex;gap:0;flex:none}
.n-acts{display:flex}
.n-act{all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:38px;height:38px;border-radius:9px;color:var(--ink);font-size:10px;font-weight:600;cursor:pointer;transition:background .12s ease,transform .12s ease}
.n-act span{color:var(--dim)}
.n-act:hover{background:var(--hover)}.n-act:active{transform:scale(.96)}
.n-act[data-done],.n-act[data-done] span{color:var(--emerald)}
.n-empty{display:flex;align-items:center;gap:12px;padding:0 14px;flex:1}
.n-btn{all:unset;box-sizing:border-box;padding:5px 10px;border-radius:8px;background:var(--hover);font-size:11px;font-weight:600;cursor:pointer}
.n-btn:hover{background:rgba(255,255,255,.14)}

.n-tip{position:absolute;z-index:6;pointer-events:none;padding:4px 8px;border-radius:6px;background:#1d1c1a;box-shadow:inset 0 0 0 1px var(--line);
color:var(--ink);font-size:11px;font-weight:600;white-space:nowrap;opacity:0;transition:opacity .12s ease;transform:translateX(-50%)}
.n-tip[data-show]{opacity:1}
.n :focus-visible{outline:2px solid color-mix(in srgb,var(--ink) 90%,transparent);outline-offset:-2px;border-radius:8px}
@media (prefers-reduced-motion:reduce){
.n *,.n-shell{transition-duration:.01ms !important;animation:none !important}
.n[data-view=open] .n-seg{transition-delay:0s !important}.n-edge b{display:none}}
`;

/* ============================================================================
 * Small DOM helpers
 * ========================================================================== */

const el = (tag, cls) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  return n;
};

function faviconUrl(host) {
  return `https://api.undistracted.me/favicon?domain=${encodeURIComponent(host)}&sz=64`;
}

function extractHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function buildTx() {
  const tx = el('span', 'n-tx');
  const v = el('span', 'n-v n-ell');
  const s = el('span', 'n-s n-ell');
  tx.append(v, s);
  return { tx, v, s };
}

function setTx(t, value, sub) {
  t.v.textContent = value;
  if (sub == null || sub === '') {
    t.s.textContent = '';
    t.s.hidden = true;
  } else {
    t.s.textContent = sub;
    t.s.hidden = false;
  }
}

function makeIconButton(ariaLabel, name) {
  const btn = el('button', 'n-ib');
  btn.type = 'button';
  btn.setAttribute('aria-label', ariaLabel);
  btn.appendChild(glyph(name, 14));
  return btn;
}

function setGlyph(btn, name, size = 14) {
  const svg = btn.querySelector('svg');
  if (svg) svg.remove();
  btn.insertBefore(glyph(name, size), btn.firstChild);
}

/** Keyed reconciliation: reuse child nodes by key so favicon `<img>` nodes are
 *  never recreated while a host stays in the list. */
function reconcile(container, items, keyOf, build, patch) {
  const map = container._map || (container._map = new Map());
  const seen = new Set();
  for (const item of items) {
    const key = keyOf(item);
    seen.add(key);
    let entry = map.get(key);
    if (!entry) {
      entry = build(item);
      map.set(key, entry);
    } else if (patch) {
      patch(entry, item);
    }
    container.appendChild(entry.node);
  }
  for (const [key, entry] of map) {
    if (!seen.has(key)) {
      entry.node.remove();
      map.delete(key);
    }
  }
}

/* ============================================================================
 * Segments. `mountSeg(id)` builds the node once; `patchSeg(id, node, ctx)`
 * updates it in place. A segment never wipes its children on a data update:
 * the inner DOM is rebuilt only when its shape (single vs lines) changes.
 * ========================================================================== */

function mountSeg(id) {
  const seg = el('div', 'n-seg' + (id === 'actions' ? ' n-seg--tight' : ''));
  seg.setAttribute('data-mod', id);
  seg._shape = null;
  return seg;
}

function patchPomodoro(seg, ctx) {
  const p = ctx.snap.pomodoro;
  if (!seg._built) {
    const num = el('span', 'n-num');
    num.setAttribute('role', 'timer');
    const tx = buildTx();
    seg.append(num, tx.tx);
    seg._built = true;
    seg._num = num;
    seg._tx = tx;
  }
  const label = p.sessionType === 'focus' ? 'Focus' : p.sessionType === 'longBreak' ? 'Long break' : 'Break';
  const remain = fmtMMSS(p.endTime - ctx.now);
  seg._num.textContent = remain;
  seg._num.setAttribute('aria-label', `${label}, ${remain} left`);
  setTx(seg._tx, label, `until ${fmtClock(p.endTime)}`);
}

function buildEventLines(seg, count) {
  const lines = el('span', 'n-lines');
  const lineEls = [];
  for (let i = 0; i < count; i++) {
    const l = el('span', 'n-l');
    const v = el('span', 'n-v n-ell');
    const s = el('span', 'n-s');
    l.append(v, s);
    l._v = v;
    l._s = s;
    lines.appendChild(l);
    lineEls.push(l);
  }
  seg.appendChild(lines);
  seg._lines = lineEls;
}

function patchEvents(seg, ctx) {
  const events = ctx.snap.events || [];
  const count = optionValue(ctx.options, 'events', 'count');
  const now = ctx.now;
  const list = events.slice(0, count);
  const soon = (ev) => ev.startMs - now <= TIMING.eventSoonMs;
  const shape = count === 1 || list.length === 1 ? 'single' : 'lines';
  if (seg._shape !== shape) {
    while (seg.firstChild) seg.removeChild(seg.firstChild);
    seg._built = false;
    seg._lines = null;
    if (shape === 'single') {
      const bar = el('span', 'n-bar');
      const tx = buildTx();
      const inner = el('span', '');
      tx.s.appendChild(inner);
      seg.append(bar, tx.tx);
      seg._bar = bar;
      seg._v = tx.v;
      seg._inner = inner;
    } else {
      buildEventLines(seg, count);
    }
    seg._shape = shape;
  }
  if (shape === 'single') {
    const ev = list[0];
    const s = soon(ev);
    seg._bar.toggleAttribute('data-soon', s);
    seg._v.textContent = ev.title;
    seg._inner.className = s ? 'n-soon' : '';
    seg._inner.textContent = fmtWhen(ev, now);
  } else {
    for (let i = 0; i < count; i++) {
      const line = seg._lines[i];
      const ev = list[i];
      if (!ev) {
        line.hidden = true;
        continue;
      }
      line.hidden = false;
      const s = soon(ev);
      line._v.textContent = ev.title;
      line._s.className = 'n-s' + (s ? ' n-soon' : '');
      line._s.textContent = fmtWhen(ev, now);
    }
  }
}

function buildTaskLines(seg, count) {
  const lines = el('span', 'n-lines');
  const lineEls = [];
  for (let i = 0; i < count; i++) {
    const l = el('span', 'n-l');
    const left = el('span', '');
    left.style.display = 'flex';
    left.style.alignItems = 'center';
    left.style.gap = '6px';
    left.style.minWidth = '0';
    const sd = el('span', 'n-sd');
    const v = el('span', 'n-v n-ell');
    left.append(sd, v);
    const tag = el('span', 'n-s');
    l.append(left, tag);
    l._sd = sd;
    l._v = v;
    l._tag = tag;
    lines.appendChild(l);
    lineEls.push(l);
  }
  seg.appendChild(lines);
  seg._lines = lineEls;
}

function patchTasks(seg, ctx) {
  const snap = ctx.snap;
  const options = ctx.options;
  const count = optionValue(options, 'tasks', 'count');
  const list = visibleTasks(snap, options).slice(0, count);
  const t = snap.tasks;
  const shape = count === 1 || list.length === 1 ? 'single' : 'lines';
  if (seg._shape !== shape) {
    while (seg.firstChild) seg.removeChild(seg.firstChild);
    seg._lines = null;
    if (shape === 'single') {
      const sd = el('span', 'n-sd');
      const tx = buildTx();
      const warn = el('span', 'n-warn');
      tx.s.appendChild(warn);
      seg.append(sd, tx.tx);
      seg._sd = sd;
      seg._v = tx.v;
      seg._s = tx.s;
      seg._warn = warn;
    } else {
      buildTaskLines(seg, count);
    }
    seg._shape = shape;
  }
  if (shape === 'single') {
    const task = list[0];
    seg._sd.setAttribute('data-tone', dueTone(task.due, snap.now));
    seg._v.textContent = task.title;
    seg._s.textContent = `${t.pending} open`;
    if (t.overdue > 0) {
      seg._warn.textContent = `, ${t.overdue} overdue`;
      seg._warn.hidden = false;
    } else {
      seg._warn.textContent = '';
      seg._warn.hidden = true;
    }
  } else {
    for (let i = 0; i < count; i++) {
      const line = seg._lines[i];
      const task = list[i];
      if (!task) {
        line.hidden = true;
        continue;
      }
      line.hidden = false;
      const tone = dueTone(task.due, snap.now);
      line._sd.setAttribute('data-tone', tone);
      line._v.textContent = task.title;
      if (tone === 'overdue') {
        line._tag.className = 'n-s n-warn';
        line._tag.textContent = 'Overdue';
        line._tag.hidden = false;
      } else if (tone === 'today') {
        line._tag.className = 'n-s n-soon';
        line._tag.textContent = 'Today';
        line._tag.hidden = false;
      } else {
        line._tag.className = 'n-s';
        line._tag.textContent = '';
        line._tag.hidden = true;
      }
    }
  }
}

function buildAlertLines(seg, count) {
  const lines = el('span', 'n-lines');
  const lineEls = [];
  for (let i = 0; i < count; i++) {
    const l = el('span', 'n-l');
    const left = el('span', '');
    left.style.display = 'flex';
    left.style.alignItems = 'center';
    left.style.gap = '6px';
    left.style.minWidth = '0';
    const sd = el('span', 'n-sd');
    const v = el('span', 'n-v n-ell');
    left.append(sd, v);
    const ago = el('span', 'n-s');
    l.append(left, ago);
    l._sd = sd;
    l._v = v;
    l._ago = ago;
    lines.appendChild(l);
    lineEls.push(l);
  }
  seg.appendChild(lines);
  seg._lines = lineEls;
}

function patchAlerts(seg, ctx) {
  const feed = ctx.snap.feed || [];
  const seenAt = ctx.snap.feedSeenAt || 0;
  const count = optionValue(ctx.options, 'alerts', 'count');
  const now = ctx.now;
  const list = feed.slice(0, count);
  const shape = count === 1 ? 'single' : 'lines';
  if (seg._shape !== shape) {
    while (seg.firstChild) seg.removeChild(seg.firstChild);
    seg._lines = null;
    if (shape === 'single') {
      const sd = el('span', 'n-sd');
      const tx = buildTx();
      seg.append(sd, tx.tx);
      seg._sd = sd;
      seg._tx = tx;
    } else {
      buildAlertLines(seg, count);
    }
    seg._shape = shape;
  }
  if (shape === 'single') {
    const f = list[0];
    const tone = ALERT_TONE[f.type] || 'accent';
    seg._sd.setAttribute('data-tone', tone);
    seg._sd.style.opacity = f.at > seenAt ? '' : '0.35';
    setTx(seg._tx, f.title, f.message);
  } else {
    for (let i = 0; i < count; i++) {
      const line = seg._lines[i];
      const f = list[i];
      if (!f) {
        line.hidden = true;
        continue;
      }
      line.hidden = false;
      const tone = ALERT_TONE[f.type] || 'accent';
      line._sd.setAttribute('data-tone', tone);
      line._sd.style.opacity = f.at > seenAt ? '' : '0.35';
      line._v.textContent = f.title;
      line._ago.textContent = fmtAgo(now - f.at);
    }
  }
}

function patchMedia(seg, ctx) {
  const m = ctx.snap.media;
  if (!seg._built) {
    const art = el('span', 'n-art');
    const tx = buildTx();
    const ctl = el('span', 'n-ctl');
    const prevBtn = makeIconButton('Previous', 'prev');
    const playBtn = makeIconButton('Play', 'playTri');
    const nextBtn = makeIconButton('Next', 'next');
    prevBtn.addEventListener('click', () => ctx.onAction({ type: 'media', action: 'previous' }));
    playBtn.addEventListener('click', () => ctx.onAction({ type: 'media', action: seg._playing ? 'pause' : 'play' }));
    nextBtn.addEventListener('click', () => ctx.onAction({ type: 'media', action: 'next' }));
    ctl.append(prevBtn, playBtn, nextBtn);
    seg.append(art, tx.tx, ctl);
    seg._built = true;
    seg._art = art;
    seg._tx = tx;
    seg._playBtn = playBtn;
  }
  seg._art.textContent = (m.title || '?').charAt(0).toUpperCase();
  setTx(seg._tx, m.title || '', m.artist || '');
  const playing = !!m.playing;
  seg._playing = playing;
  seg._playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  setGlyph(seg._playBtn, playing ? 'pause' : 'playTri', 14);
}

function makeRing() {
  const size = 22;
  const stroke = 2.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.style.flex = 'none';
  const track = document.createElementNS(SVG_NS, 'circle');
  track.setAttribute('cx', String(size / 2));
  track.setAttribute('cy', String(size / 2));
  track.setAttribute('r', String(r));
  track.setAttribute('fill', 'none');
  track.setAttribute('stroke', 'rgba(255,255,255,.14)');
  track.setAttribute('stroke-width', String(stroke));
  const prog = document.createElementNS(SVG_NS, 'circle');
  prog.setAttribute('cx', String(size / 2));
  prog.setAttribute('cy', String(size / 2));
  prog.setAttribute('r', String(r));
  prog.setAttribute('fill', 'none');
  prog.setAttribute('stroke', 'var(--accent)');
  prog.setAttribute('stroke-width', String(stroke));
  prog.setAttribute('stroke-linecap', 'round');
  prog.setAttribute('stroke-dasharray', String(c));
  prog.setAttribute('transform', `rotate(-90 ${size / 2} ${size / 2})`);
  svg.append(track, prog);
  return { svg, prog, c };
}

function patchBudget(seg, ctx) {
  const b = ctx.snap.budget;
  if (!seg._built) {
    const ring = makeRing();
    const tx = buildTx();
    seg.append(ring.svg, tx.tx);
    seg._built = true;
    seg._ring = ring;
    seg._tx = tx;
  }
  const used = Math.min(b.limitMin, Math.round(b.usedMs / MIN_MS));
  seg._ring.prog.setAttribute('stroke-dashoffset', String(seg._ring.c * (1 - used / b.limitMin)));
  setTx(seg._tx, `${used} of ${b.limitMin} min`, 'on this site today');
}

function patchDate(seg, ctx) {
  const d = ctx.snap.date;
  const format = optionValue(ctx.options, 'date', 'format');
  if (!seg._built) {
    const tx = buildTx();
    seg.appendChild(tx.tx);
    seg._built = true;
    seg._tx = tx;
  }
  if (format === 'en') setTx(seg._tx, d.en, null);
  else if (format === 'ne') setTx(seg._tx, d.ne, null);
  else setTx(seg._tx, d.ne, d.en);
}

function patchWeather(seg, ctx) {
  const w = ctx.snap.weather;
  if (!seg._built) {
    const iconWrap = el('span', '');
    iconWrap.style.color = '#f2b84b';
    iconWrap.style.display = 'inline-flex';
    iconWrap.appendChild(glyph('cloudSun', 16));
    const tx = buildTx();
    seg.append(iconWrap, tx.tx);
    seg._built = true;
    seg._tx = tx;
  }
  setTx(seg._tx, `${Math.round(w.temperature)}°`, w.description);
}

function patchCountdown(seg, ctx) {
  const c = ctx.snap.countdown;
  if (!seg._built) {
    const tx = buildTx();
    seg.appendChild(tx.tx);
    seg._built = true;
    seg._tx = tx;
  }
  setTx(seg._tx, c.title, fmtIn(c.targetMs - ctx.now));
}

function buildSiteTile(s) {
  const name = s.title || s.host;
  const a = document.createElement('a');
  a.className = 'n-site';
  a.href = s.url;
  a.target = '_blank';
  a.rel = 'noreferrer';
  a.setAttribute('aria-label', name);
  a.setAttribute('data-tip', name);
  const letter = el('span', '');
  letter.textContent = (name || '?').charAt(0).toUpperCase();
  const img = document.createElement('img');
  img.src = faviconUrl(s.host);
  img.alt = '';
  img.loading = 'lazy';
  img.style.position = 'absolute';
  img.style.inset = '0';
  img.style.margin = 'auto';
  img.style.width = '16px';
  img.style.height = '16px';
  img.style.objectFit = 'contain';
  img.style.borderRadius = '3px';
  img.addEventListener('load', () => {
    letter.style.display = 'none';
  });
  img.addEventListener('error', () => {
    img.style.display = 'none';
  });
  a.append(letter, img);
  return { node: a, letter };
}

function patchTopSites(seg, ctx) {
  const { snapshot, options, host } = ctx;
  if (!seg._built) {
    const sites = el('span', 'n-sites');
    seg.appendChild(sites);
    seg._built = true;
    seg._sites = sites;
  }
  const list = (snapshot.topSites || [])
    .filter((s) => s.host !== host)
    .slice(0, optionValue(options, 'topSites', 'count'));
  reconcile(
    seg._sites,
    list,
    (s) => s.host,
    buildSiteTile,
    (entry, s) => {
      const name = s.title || s.host;
      entry.node.setAttribute('aria-label', name);
      entry.node.setAttribute('data-tip', name);
      entry.node.href = s.url;
    },
  );
}

function buildBookmarkRow(b) {
  const a = document.createElement('a');
  a.className = 'n-l';
  a.href = b.url;
  a.target = '_blank';
  a.rel = 'noreferrer';
  a.style.justifyContent = 'flex-start';
  a.style.alignItems = 'center';
  a.style.gap = '8px';
  const fav = el('span', 'n-fav');
  fav.style.position = 'relative';
  const letter = el('span', '');
  letter.textContent = (b.title || b.url || '?').charAt(0).toUpperCase();
  const img = document.createElement('img');
  img.src = faviconUrl(extractHost(b.url));
  img.alt = '';
  img.loading = 'lazy';
  img.style.position = 'absolute';
  img.style.inset = '0';
  img.style.margin = 'auto';
  img.style.width = '12px';
  img.style.height = '12px';
  img.style.objectFit = 'contain';
  img.style.borderRadius = '2px';
  img.addEventListener('load', () => {
    letter.style.display = 'none';
  });
  img.addEventListener('error', () => {
    img.style.display = 'none';
  });
  fav.append(letter, img);
  const title = el('span', 'n-ell');
  title.textContent = b.title || b.url;
  a.append(fav, title);
  return { node: a, title };
}

function patchBookmarks(seg, ctx) {
  const { snapshot, options } = ctx;
  const count = optionValue(options, 'bookmarks', 'count');
  if (!seg._built) {
    const lines = el('span', 'n-lines');
    seg.appendChild(lines);
    seg._built = true;
    seg._lines = lines;
  }
  const list = (snapshot.bookmarks || []).slice(0, count);
  reconcile(
    seg._lines,
    list,
    (b) => b.url,
    buildBookmarkRow,
    (entry, b) => {
      entry.node.href = b.url;
      entry.title.textContent = b.title || b.url;
      entry.title.className = count === 1 ? 'n-ell n-v' : 'n-ell n-s';
      entry.title.style.color = count === 1 ? '' : 'var(--ink)';
    },
  );
}

const ACTION_DEFS = [
  { key: 'save', icon: 'bookmark', label: 'Save', doneLabel: 'Saved', tip: 'Save to Pocket' },
  { key: 'watch', icon: 'binoculars', label: 'Watch', doneLabel: 'Watching', tip: 'Watch this page' },
  { key: 'hide', icon: 'eyeSlash', label: 'Hide', doneLabel: 'Hidden', tip: 'Hide notch on this site' },
];

function buildActionButton(d, api) {
  const btn = el('button', 'n-act');
  btn.type = 'button';
  btn.setAttribute('aria-label', d.tip);
  btn.setAttribute('data-tip', d.tip);
  btn._def = d;
  btn._timer = 0;
  btn.appendChild(glyph(d.icon, 14));
  const label = el('span', 'n-act-label');
  label.textContent = d.label;
  btn.appendChild(label);
  btn.addEventListener('click', () => runAction(btn, d, api));
  return btn;
}

function setActionState(btn, state, api) {
  const d = btn._def;
  const label = btn.querySelector('.n-act-label');
  if (state === 'done') {
    btn.setAttribute('data-done', '');
    btn.style.color = '';
    if (label) {
      label.style.color = '';
      label.textContent = d.doneLabel;
    }
    setGlyph(btn, 'done', 14);
  } else if (state === 'fail') {
    btn.removeAttribute('data-done');
    btn.style.color = 'var(--rose)';
    if (label) {
      label.style.color = 'var(--rose)';
      label.textContent = 'Try again';
    }
    setGlyph(btn, d.icon, 14);
    api.announce(`Could not ${d.label.toLowerCase()}.`);
  } else {
    btn.removeAttribute('data-done');
    btn.style.color = '';
    if (label) {
      label.style.color = '';
      label.textContent = d.label;
    }
    setGlyph(btn, d.icon, 14);
  }
}

function runAction(btn, d, api) {
  const result = api.onAction({ type: d.key });
  if (d.key === 'hide') {
    // Hide unmounts the notch; no reset timer is needed.
    setActionState(btn, 'done', api);
    return;
  }
  clearTimeout(btn._timer);
  setActionState(btn, 'done', api);
  btn._timer = setTimeout(() => setActionState(btn, 'idle', api), 1200);
  if (result && typeof result.then === 'function') {
    result
      .then((ok) => {
        if (ok === false) {
          clearTimeout(btn._timer);
          setActionState(btn, 'fail', api);
          btn._timer = setTimeout(() => setActionState(btn, 'idle', api), 1600);
        }
      })
      .catch(() => {
        clearTimeout(btn._timer);
        setActionState(btn, 'fail', api);
        btn._timer = setTimeout(() => setActionState(btn, 'idle', api), 1600);
      });
  }
}

function patchActions(seg, ctx) {
  if (!seg._built) {
    const acts = el('span', 'n-acts');
    for (const d of ACTION_DEFS) {
      const btn = buildActionButton(d, ctx);
      acts.appendChild(btn);
      seg._btns = seg._btns || {};
      seg._btns[d.key] = btn;
    }
    seg.appendChild(acts);
    seg._built = true;
  }
  for (const d of ACTION_DEFS) {
    seg._btns[d.key].hidden = !optionValue(ctx.options, 'actions', d.key);
  }
}

const SEG_PATCH = {
  pomodoro: patchPomodoro,
  events: patchEvents,
  tasks: patchTasks,
  alerts: patchAlerts,
  media: patchMedia,
  budget: patchBudget,
  date: patchDate,
  weather: patchWeather,
  countdown: patchCountdown,
  topSites: patchTopSites,
  bookmarks: patchBookmarks,
  actions: patchActions,
};

function patchSeg(id, seg, ctx) {
  const fn = SEG_PATCH[id];
  if (fn) fn(seg, ctx);
}

/* ============================================================================
 * createNotchView: the controller surface
 * ========================================================================== */

export function createNotchView({ root, mode = 'live', now, snapshot, settings, host, onAction, onViewChange }) {
  const hostEl = root.host || root;
  const doc = hostEl.ownerDocument || document;
  const win = doc.defaultView || window;
  const FINE_POINTER = win.matchMedia('(hover: hover) and (pointer: fine)');

  // Controller state (module-level, mirrors the React useState set).
  let hover = false;
  let pinned = false;
  let tray = false;
  let everOpened = false;
  let peek = null;
  let liveW = 120;
  let tip = null;

  let pinnedRef = false;
  let lastFeedId = (snapshot && snapshot.feed && snapshot.feed[0] && snapshot.feed[0].id) ?? null;
  let focusTab = false;
  let viaKeyboard = false;

  let hoverTimer = 0;
  let tipTimer = 0;
  let peekTimer = 0;
  let announceTimer = 0;

  let cur = {
    now: now ?? Date.now(),
    snapshot: snapshot || {},
    settings: settings || {},
    host: host || '',
  };

  const act = {
    onAction: onAction || (() => {}),
    announce(text) {
      liveRegionEl.textContent = text;
      clearTimeout(announceTimer);
      announceTimer = setTimeout(() => {
        liveRegionEl.textContent = peek ? `${peek.title}. ${peek.message}` : '';
      }, 1600);
    },
  };

  // DOM refs.
  let rootEl = null;
  let shellEl = null;
  let edgeEl = null;
  let edgeFillEl = null;
  let edgeBarEl = null;
  let tabEl = null;
  let tinEl = null;
  let stripEl = null;
  let tipEl = null;
  let liveRegionEl = null;

  let segNodes = new Map();
  let rowEls = [];
  let pinBtn = null;
  let moreEl = null;
  let stripMode = null;
  let lastRowSig = null;

  let prevView = null;
  let tinMode = null;

  function currentSettings() {
    return cur.settings || {};
  }

  function currentBehavior() {
    return { ...DEFAULT_BEHAVIOR, ...(currentSettings().behavior || {}) };
  }

  function currentEdge() {
    const p = currentSettings().position;
    return p === 'bottom' || p === 'left' || p === 'right' ? p : 'top';
  }

  function isTyping() {
    const a = doc.activeElement;
    return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }

  function canPeek(item) {
    if (!isPeekAllowed(cur.snapshot || {}, item, cur.now)) return false;
    if (isTyping()) return false;
    if (doc.hidden) return false;
    if (doc.fullscreenElement) return false;
    return true;
  }

  function showSweep() {
    hideSweep();
    edgeBarEl = document.createElement('b');
    edgeEl.appendChild(edgeBarEl);
  }

  function hideSweep() {
    if (edgeBarEl) {
      edgeBarEl.remove();
      edgeBarEl = null;
    }
  }

  function hideTip() {
    clearTimeout(tipTimer);
    tip = null;
    patchTip();
  }

  function patchTip() {
    if (!tip) {
      tipEl.removeAttribute('data-show');
      tipEl.textContent = '';
      return;
    }
    tipEl.textContent = tip.text;
    tipEl.setAttribute('data-show', '');
    tipEl.style.left = `${tip.x}px`;
    tipEl.style.top = `${tip.below ? tip.y + 6 : tip.y - 6}px`;
    tipEl.style.transform = `translate(-50%, ${tip.below ? '0' : '-100%'})`;
  }

  function patchTab(view, showLive, live, unread, glowOn, vertical) {
    tabEl.tabIndex = view === 'open' ? -1 : 0;
    tabEl.setAttribute('aria-expanded', view === 'open' ? 'true' : 'false');
    tabEl.setAttribute(
      'aria-label',
      showLive ? `${live.title}. ${live.sub}. Open notch` : 'Open notch',
    );

    const mode = showLive ? 'live' : 'rest';
    if (tinMode !== mode) {
      while (tinEl.firstChild) tinEl.removeChild(tinEl.firstChild);
      const dot = el('span', 'n-dot');
      tinEl.appendChild(dot);
      tinEl._dot = dot;
      if (mode === 'live') {
        const title = el('span', 'n-v n-ell n-live-v');
        const sub = el('span', 'n-live-s n-ell');
        const chip = el('span', 'n-chip');
        tinEl.append(title, sub, chip);
        tinEl._title = title;
        tinEl._sub = sub;
        tinEl._chip = chip;
      } else {
        const badge = el('span', 'n-badge');
        tinEl.appendChild(badge);
        tinEl._badge = badge;
      }
      tinMode = mode;
    }

    if (mode === 'live') {
      tinEl._dot.style.background = 'var(--glow)';
      const isPomo = live.kind === 'pomodoro';
      tinEl._title.className = 'n-v n-ell n-live-v' + (isPomo ? ' n-num' : '');
      tinEl._title.style.fontSize = isPomo ? '13px' : '';
      tinEl._title.textContent = live.title;
      if (live.sub) {
        tinEl._sub.textContent = live.sub;
        tinEl._sub.hidden = false;
      } else {
        tinEl._sub.textContent = '';
        tinEl._sub.hidden = true;
      }
      if (live.extra > 0) {
        tinEl._chip.textContent = `+${live.extra}`;
        tinEl._chip.hidden = false;
      } else {
        tinEl._chip.textContent = '';
        tinEl._chip.hidden = true;
      }
    } else {
      tinEl._dot.style.background = glowOn ? 'var(--glow)' : '';
      if (unread > 0 && !vertical) {
        tinEl._badge.textContent = String(unread);
        tinEl._badge.hidden = false;
      } else {
        tinEl._badge.textContent = '';
        tinEl._badge.hidden = true;
      }
    }
  }

  function buildEmptyRow() {
    const row = el('div', 'n-row');
    const empty = el('div', 'n-empty');
    const text = el('span', 'n-s');
    text.textContent = 'Nothing to show right now';
    const btn = el('button', 'n-btn');
    btn.type = 'button';
    btn.textContent = 'Choose modules';
    btn.addEventListener('click', () => act.onAction({ type: 'openSettings' }));
    empty.append(text, btn);
    row.appendChild(empty);
    return row;
  }

  function buildTools() {
    const tools = el('div', 'n-tools');
    const pin = makeIconButton('Keep notch open', 'pin');
    pin.addEventListener('click', () => {
      pinned = !pinned;
      hover = false;
      render();
    });
    const settingsBtn = makeIconButton('Notch settings', 'sliders');
    settingsBtn.setAttribute('data-tip', 'Notch settings');
    settingsBtn.addEventListener('click', () => act.onAction({ type: 'openSettings' }));
    tools.append(pin, settingsBtn);
    pinBtn = pin;
    return tools;
  }

  function buildMore() {
    const btn = el('button', 'n-more');
    btn.type = 'button';
    btn.addEventListener('click', () => {
      tray = !tray;
      render();
    });
    moreEl = btn;
    return btn;
  }

  function getSeg(id) {
    let seg = segNodes.get(id);
    if (!seg) {
      seg = mountSeg(id);
      segNodes.set(id, seg);
    }
    return seg;
  }

  function rebuildStrip(pack, empty) {
    while (stripEl.firstChild) stripEl.removeChild(stripEl.firstChild);
    rowEls = [];
    pinBtn = null;
    moreEl = null;

    if (empty) {
      stripEl.appendChild(buildEmptyRow());
      return;
    }

    pack.rows.forEach((row, ri) => {
      const rowEl = el('div', 'n-row');
      for (const id of row) {
        rowEl.appendChild(getSeg(id));
      }
      if (ri === 0) {
        const spacer = el('span', '');
        spacer.style.flex = '1';
        rowEl.appendChild(spacer);
        if (pack.rows.length > 1) rowEl.appendChild(buildMore());
        rowEl.appendChild(buildTools());
      }
      stripEl.appendChild(rowEl);
      rowEls.push(rowEl);
    });
  }

  function syncStrip(ctx, pack, empty, stripW, options, view, trayOpen) {
    if (!stripEl) return;
    stripEl.style.width = `${stripW}px`;
    stripEl.inert = view !== 'open';

    const mode = empty ? 'empty' : 'rows';
    const sig = mode === 'rows' ? pack.rows.map((r) => r.join(',')).join('|') : 'empty';

    if (mode !== stripMode || sig !== lastRowSig) {
      rebuildStrip(pack, empty);
      stripMode = mode;
      lastRowSig = sig;
    }

    if (mode === 'rows') {
      let i = 0;
      for (let ri = 0; ri < pack.rows.length; ri++) {
        const rowEl = rowEls[ri];
        if (!rowEl) continue;
        rowEl.inert = ri > 0 && !trayOpen;
        for (const id of pack.rows[ri]) {
          const seg = segNodes.get(id);
          if (!seg) continue;
          seg.style.width = `${segWidth(id, options)}px`;
          seg.style.setProperty('--i', String(i++));
          patchSeg(id, seg, ctx);
        }
      }
      if (moreEl) {
        moreEl.setAttribute('aria-expanded', trayOpen ? 'true' : 'false');
        moreEl.setAttribute('aria-label', trayOpen ? 'Hide extra modules' : `Show ${pack.overflow} more`);
        moreEl.setAttribute('data-tip', trayOpen ? 'Show less' : 'Show more');
        moreEl.textContent = trayOpen ? 'Less' : `+${pack.overflow}`;
      }
      if (pinBtn) {
        pinBtn.setAttribute('aria-pressed', pinned ? 'true' : 'false');
        pinBtn.setAttribute('aria-label', pinned ? 'Unpin notch' : 'Keep notch open');
        pinBtn.setAttribute('data-tip', pinned ? 'Unpin' : 'Keep open');
      }
    }
  }

  function checkPeek() {
    const snapshot = cur.snapshot || {};
    const top = (snapshot.feed || [])[0];
    if (!top || top.id === lastFeedId) return;
    lastFeedId = top.id;
    if (currentBehavior().alerts !== 'peek' || !canPeek(top)) return;
    peek = top;
    showSweep();
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => {
      peek = null;
      hideSweep();
      render();
    }, TIMING.peekMs);
  }

  function focusFirstButton() {
    const btn = stripEl && stripEl.querySelector('button');
    if (btn) btn.focus();
  }

  function render() {
    const settings = currentSettings();
    const snapshot = cur.snapshot || {};
    const now = cur.now;
    const host = cur.host || '';

    checkPeek();

    const edge = currentEdge();
    const modules =
      Array.isArray(settings.modules) && settings.modules.length
        ? settings.modules
        : DEFAULT_MODULES;
    const options = settings.options || {};
    const behavior = currentBehavior();
    const forceView = settings.forceView;

    const vertical = edge === 'left' || edge === 'right';
    const density = behavior.density === 'compact' ? 'compact' : 'cozy';

    const snap = { ...snapshot, now };
    const live = resolveLive(snap, now, peek);
    const showLive = behavior.liveInTab && live.kind !== 'none' && !live.quiet;
    const open = forceView ? forceView === 'open' : hover || pinned;
    const view = open ? 'open' : showLive ? 'live' : 'rest';
    const unread = countUnread(snapshot.feed, snapshot.feedSeenAt);
    const glowOn = behavior.edgeLight && live.kind !== 'none';

    const budget = Math.max(360, Math.min(LAYOUT.maxWidth, (win.innerWidth || 1200) - LAYOUT.margin));
    const pack = packRows(modules, snap, options, host, budget, hasContent, density);
    const empty = pack.rows[0].length === 0;
    const rowH = pack.rowH;
    const stripW = empty ? 260 : pack.width;
    const trayRows = tray && !empty ? pack.rows.length : 1;

    // Mark alerts seen on the open transition.
    if (view === 'open' && prevView !== 'open' && unread > 0) {
      act.onAction({ type: 'markSeen' });
    }

    // everOpened and tray handling.
    if (view === 'open') {
      everOpened = true;
      if (!stripEl) {
        stripEl = el('div', 'n-strip');
        shellEl.appendChild(stripEl);
      }
    } else if (tray) {
      tray = false;
    }

    // Notify the boot so it can schedule the tick.
    if (view !== prevView && onViewChange) onViewChange(view);

    pinnedRef = pinned;

    // Root attributes.
    rootEl.setAttribute('data-edge', edge);
    rootEl.setAttribute('data-view', view);
    rootEl.setAttribute('data-tone', glowOn ? live.tone : 'none');
    rootEl.setAttribute('data-glow', glowOn ? 'on' : 'off');
    rootEl.setAttribute('data-pulse', glowOn ? live.pulse : 'none');
    rootEl.style.setProperty('--rh', `${rowH}px`);
    const meta = snapshot.meta || {};
    if (meta.accent) rootEl.style.setProperty('--accent', meta.accent);
    else rootEl.style.removeProperty('--accent');

    // Tab content (before measuring live width).
    patchTab(view, showLive, live, unread, glowOn, vertical);

    // Shell size: width and height animate; nothing is measured on open.
    const [restW, restH] = vertical ? LAYOUT.rest.v : LAYOUT.rest.h;
    if (view === 'live') {
      const w = Math.ceil(tinEl.offsetWidth);
      if (w !== liveW) liveW = w;
    }
    const W = view === 'open' ? stripW : view === 'live' ? liveW : restW;
    const H = view === 'open' ? rowH * trayRows : view === 'live' ? LAYOUT.liveH : restH;
    shellEl.style.setProperty('--w', `${W}px`);
    shellEl.style.setProperty('--h', `${H}px`);

    // Edge light.
    const progress = live.progress;
    if (progress != null) {
      edgeEl.setAttribute('data-prog', '');
      edgeFillEl.style.setProperty('--p', String(progress));
    } else {
      edgeEl.removeAttribute('data-prog');
      edgeFillEl.style.setProperty('--p', '1');
    }

    // Live region text.
    liveRegionEl.textContent = peek ? `${peek.title}. ${peek.message}` : '';

    // Strip.
    if (everOpened && stripEl) {
      const ctx = { snap, snapshot, now, options, host, onAction: act.onAction, announce: act.announce };
      syncStrip(ctx, pack, empty, stripW, options, view, tray);
    }

    // Focus hand-off.
    if (view === 'open' && prevView !== 'open' && viaKeyboard) {
      focusFirstButton();
      viaKeyboard = false;
    }
    if (view !== 'open' && prevView === 'open' && focusTab) {
      tabEl.focus();
      focusTab = false;
    }

    prevView = view;
  }

  // Interaction handlers.
  function enter(e) {
    if (currentBehavior().trigger !== 'hover' || e.pointerType === 'touch') return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      hover = true;
      render();
    }, TIMING.openDelay);
  }

  function leave(e) {
    if (e.pointerType === 'touch') return;
    clearTimeout(hoverTimer);
    hideTip();
    if (pinnedRef) return;
    hoverTimer = setTimeout(() => {
      hover = false;
      render();
    }, TIMING.closeDelay);
  }

  function toggleTab(e) {
    viaKeyboard = e.detail === 0;
    if (viaKeyboard) {
      pinned = true;
    } else if (e.pointerType === 'touch' || !FINE_POINTER.matches) {
      pinned = !pinned;
    } else {
      pinned = true;
    }
    hover = false;
    render();
  }

  function onKeyDown(e) {
    if (e.key !== 'Escape') return;
    focusTab = rootEl.contains(doc.activeElement) || false;
    pinned = false;
    hover = false;
    render();
  }

  function onOver(e) {
    const t = e.target.closest && e.target.closest('[data-tip]');
    clearTimeout(tipTimer);
    if (!t) {
      hideTip();
      return;
    }
    tipTimer = setTimeout(() => {
      const r = t.getBoundingClientRect();
      const rootRect = rootEl.getBoundingClientRect();
      const below = currentEdge() !== 'bottom';
      tip = {
        text: t.getAttribute('data-tip'),
        x: r.left + r.width / 2 - rootRect.left,
        y: (below ? r.bottom : r.top) - rootRect.top,
        below,
      };
      patchTip();
    }, TIMING.tipDelay);
  }

  function onDocPointerDown(e) {
    if (currentSettings().forceView) return;
    if (!(hover || pinned)) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (!path.includes(rootEl)) {
      pinned = false;
      hover = false;
      render();
    }
  }

  function onResize() {
    render();
  }

  // Build the base DOM (tab focused, well under 12 nodes before the strip).
  rootEl = el('div', 'n');
  rootEl.style.pointerEvents = 'auto';

  const styleEl = document.createElement('style');
  styleEl.textContent = NOTCH_CSS;
  rootEl.appendChild(styleEl);

  const hitEl = el('div', 'n-hit');
  hitEl.addEventListener('pointerenter', enter);
  hitEl.addEventListener('pointerleave', leave);
  hitEl.addEventListener('pointerover', onOver);

  shellEl = el('div', 'n-shell');

  edgeEl = el('div', 'n-edge');
  edgeEl.setAttribute('aria-hidden', 'true');
  edgeFillEl = document.createElement('i');
  edgeEl.appendChild(edgeFillEl);

  tabEl = el('button', 'n-tab');
  tabEl.type = 'button';
  tinEl = el('span', 'n-tin');
  tabEl.appendChild(tinEl);
  tabEl.addEventListener('click', toggleTab);

  shellEl.append(edgeEl, tabEl);
  hitEl.appendChild(shellEl);
  rootEl.appendChild(hitEl);

  tipEl = el('span', 'n-tip');
  rootEl.appendChild(tipEl);

  liveRegionEl = el('span', '');
  liveRegionEl.setAttribute('role', 'status');
  liveRegionEl.setAttribute('aria-live', 'polite');
  liveRegionEl.style.position = 'absolute';
  liveRegionEl.style.width = '1px';
  liveRegionEl.style.height = '1px';
  liveRegionEl.style.overflow = 'hidden';
  liveRegionEl.style.clip = 'rect(0 0 0 0)';
  rootEl.appendChild(liveRegionEl);

  rootEl.addEventListener('keydown', onKeyDown);
  root.appendChild(rootEl);

  doc.addEventListener('pointerdown', onDocPointerDown, true);
  win.addEventListener('resize', onResize);

  render();

  return {
    update(partial) {
      if (partial.now !== undefined) cur.now = partial.now;
      if (partial.snapshot !== undefined) cur.snapshot = partial.snapshot;
      if (partial.settings !== undefined) cur.settings = partial.settings;
      if (partial.host !== undefined) cur.host = partial.host;
      render();
    },
    destroy() {
      clearTimeout(hoverTimer);
      clearTimeout(tipTimer);
      clearTimeout(peekTimer);
      clearTimeout(announceTimer);
      doc.removeEventListener('pointerdown', onDocPointerDown, true);
      win.removeEventListener('resize', onResize);
      if (rootEl && rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
      segNodes.clear();
    },
  };
}
