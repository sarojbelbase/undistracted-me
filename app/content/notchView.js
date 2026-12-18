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
  BREAK_SECS,
  BREAK_SNOOZE_MINS,
  breakLeft,
  visibleTasks,
  hasContent,
  packRows,
  selectionPreview,
  DEFAULT_MODULES,
  DEFAULT_BEHAVIOR,
} from './notchModel';
import { GLYPHS } from '../icons/glyphs';
import { QUICK_PRESETS } from '../widgets/pomodoro/presets';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MIN_MS = 60000;
const RING_CIRCUMFERENCE = 75.4; // 2πr for the 12-unit radius ring

/* ============================================================================
 * Glyphs. The notch draws the extension's own dooicons (24 grid, filled) from
 * `app/icons/glyphs.js`, a plain-data copy of the registry that a unit test keeps
 * in sync. There is no notch-only icon set.
 * ========================================================================== */

function glyph(name, size = 14) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const shape of GLYPHS[name] || []) {
    if (shape.d != null) {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', shape.d);
      if (shape.evenodd) {
        p.setAttribute('fill-rule', 'evenodd');
        p.setAttribute('clip-rule', 'evenodd');
      }
      svg.appendChild(p);
    } else {
      const r = document.createElementNS(SVG_NS, 'rect');
      r.setAttribute('x', shape.x);
      r.setAttribute('y', shape.y);
      r.setAttribute('width', shape.w);
      r.setAttribute('height', shape.h);
      r.setAttribute('rx', shape.rx);
      svg.appendChild(r);
    }
  }
  return svg;
}

/* ============================================================================
 * Notch CSS. The notch lives inside other people's pages, so it cannot read the
 * app's stylesheet. It carries the same tokens instead: ink, hairline, surface
 * and the app's accent arrive from the theme mirror (`um_notch_theme`) and flip
 * between the dark and light sets below. Raw colors live only in these two sets.
 * ========================================================================== */

export const NOTCH_CSS = `
.n{--accent:#7bc8a4;--on-accent:#0b1410;--amber:#e8a94a;--rose:#f0788c;--emerald:#5dd6a2;--sky:#7cc4f5;
--ink:#f1efea;--dim:rgba(241,239,234,.6);--line:rgba(255,255,255,.09);--hover:rgba(255,255,255,.07);--hover2:rgba(255,255,255,.14);
--surface:color-mix(in oklab,var(--accent) 5%,#121110);--pop:#171614;--tile:#e7e5df;--tile-ink:#1a1917;--shadow:rgba(0,0,0,.7);
--ease:cubic-bezier(.23,1,.32,1);--r:10px;--rh:52px;
position:absolute;z-index:5;color:var(--ink);
font:500 12px/1.25 'Google Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.n *{box-sizing:border-box;margin:0}
.n[data-edge=top]{top:0;left:50%;transform:translateX(-50%)}
.n[data-edge=bottom]{bottom:0;left:50%;transform:translateX(-50%)}
.n[data-edge=left]{left:0;top:50%;transform:translateY(-50%)}
.n[data-edge=right]{right:0;top:50%;transform:translateY(-50%)}
.n[data-theme=light]{--amber:#a8620a;--rose:#bf3a52;--emerald:#17804f;--sky:#1d6fb0;
--ink:#1c1b19;--dim:rgba(28,27,25,.62);--line:rgba(28,27,25,.1);--hover:rgba(28,27,25,.06);--hover2:rgba(28,27,25,.11);
--surface:color-mix(in oklab,var(--accent) 4%,#fbfaf7);--pop:#fbfaf7;--tile:#ebe8e1;--tile-ink:#1c1b19;--shadow:rgba(40,30,10,.3)}
.n[data-view=peek]{--r:14px}.n[data-view=break]{--r:16px}.n[data-view=open]{--r:18px}

.n-hit{padding:0 10px 10px}
.n[data-edge=bottom] .n-hit{padding:10px 10px 0}
.n[data-edge=left] .n-hit{padding:10px 10px 10px 0}
.n[data-edge=right] .n-hit{padding:10px 0 10px 10px}

.n-shell{position:relative;width:var(--w);height:var(--h);overflow:hidden;background:var(--surface);
border-radius:0 0 var(--r) var(--r);
box-shadow:inset 0 0 0 1px var(--line),0 12px 28px -14px var(--shadow);
transition:width .3s var(--ease),height .3s var(--ease),border-radius .3s var(--ease)}
.n[data-edge=bottom] .n-shell{border-radius:var(--r) var(--r) 0 0}
.n[data-edge=left] .n-shell{border-radius:0 var(--r) var(--r) 0}
.n[data-edge=right] .n-shell{border-radius:var(--r) 0 0 var(--r)}

.n-tab{all:unset;box-sizing:border-box;position:absolute;inset:0;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:opacity .14s ease}
.n[data-view=open] .n-tab,.n[data-view=break] .n-tab{opacity:0;pointer-events:none}
.n-tin{display:inline-flex;align-items:center;gap:8px;width:max-content;max-width:320px;padding:0 12px;white-space:nowrap;animation:n-in .18s ease both}
.n[data-view=rest] .n-tin{display:none}
@keyframes n-in{from{opacity:0}to{opacity:1}}
.n-dot{width:5px;height:5px;border-radius:50%;background:var(--tone,var(--accent));flex:none}
.n-badge{min-width:14px;height:14px;padding:0 4px;border-radius:7px;background:var(--accent);color:var(--on-accent);font-size:10px;font-weight:700;line-height:14px;text-align:center}
.n-chip{padding:0 6px;height:16px;border-radius:8px;background:var(--hover);color:var(--dim);font-size:10px;font-weight:600;line-height:16px}
.n-live-v{max-width:140px}.n-live-s{max-width:160px;color:var(--dim);font-size:11px}

.n-strip{position:absolute;inset:0;display:flex;flex-direction:column;opacity:0;pointer-events:none;transition:opacity .1s ease}
.n[data-edge=bottom] .n-strip{flex-direction:column-reverse}
.n[data-view=open] .n-strip{opacity:1;pointer-events:auto;transition:opacity .2s ease .08s}

.n-brk{position:absolute;inset:0;display:flex;align-items:center;gap:12px;padding:0 10px 0 14px;opacity:0;pointer-events:none;transition:opacity .12s ease}
.n[data-view=break] .n-brk{opacity:1;pointer-events:auto;transition:opacity .22s ease .12s}
.n-ring{position:relative;flex:none;width:28px;height:28px}
.n-ring svg{display:block;width:28px;height:28px;transform:rotate(-90deg)}
.n-ring circle{fill:none;stroke-width:3}
.n-ring-t{stroke:var(--line)}
.n-ring-a{stroke:var(--accent);stroke-linecap:round;stroke-dasharray:${RING_CIRCUMFERENCE};transition:stroke-dashoffset 1s linear}
.n-ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:10px;font-weight:700;font-variant-numeric:tabular-nums}
.n-brk .n-tx{flex:1}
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
.n-more:hover,.n-more[aria-expanded=true]{background:var(--hover2);color:var(--ink)}

.n-sites{display:flex;gap:4px}
.n-site{all:unset;box-sizing:border-box;position:relative;overflow:hidden;display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:var(--tile);color:var(--tile-ink);font-size:11px;font-weight:700;opacity:.82;cursor:pointer;transition:opacity .12s ease,transform .12s ease}
.n-site:hover{opacity:1;transform:translateY(-1px)}
.n-fav{position:relative;overflow:hidden;display:grid;place-items:center;flex:none;width:16px;height:16px;border-radius:4px;background:var(--tile);color:var(--tile-ink);font-size:9px;font-weight:700;line-height:1}
.n-site img,.n-fav img{position:absolute;inset:0;margin:auto;object-fit:contain}
.n-site img{width:16px;height:16px;border-radius:3px}
.n-fav img{width:12px;height:12px;border-radius:2px}
.n-art{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:8px;background:color-mix(in srgb,var(--accent) 22%,var(--pop));font-weight:700}
.n-ctl{display:flex;gap:0;flex:none}
.n-acts{display:flex}
.n-act{all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:38px;height:38px;border-radius:9px;color:var(--ink);font-size:10px;font-weight:600;cursor:pointer;transition:background .12s ease,transform .12s ease}
.n-act span{color:var(--dim)}
.n-act:hover{background:var(--hover)}.n-act:active{transform:scale(.96)}
.n-act[data-done],.n-act[data-done] span{color:var(--emerald)}
.n-empty{display:flex;align-items:center;gap:12px;padding:0 14px;flex:1}
.n-btn{all:unset;box-sizing:border-box;padding:5px 10px;border-radius:8px;background:var(--hover);font-size:11px;font-weight:600;cursor:pointer}
.n-btn:hover{background:var(--hover2)}

.n-ico{display:grid;place-items:center;flex:none;width:14px;height:14px;color:var(--dim);transition:color .15s ease,opacity .15s ease}
.n-ico[data-tone=amber],.n-ico[data-tone=today]{color:var(--amber)}.n-ico[data-tone=rose],.n-ico[data-tone=overdue]{color:var(--rose)}
.n-ico[data-tone=accent]{color:var(--accent)}.n-ico[data-tone=emerald]{color:var(--emerald)}.n-ico[data-tone=sky]{color:var(--sky)}
.n-seg--btn{padding:0 6px}
.n-start{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;flex:1;min-width:0;height:40px;padding:0 8px;border-radius:9px;cursor:pointer;transition:background .12s ease}
.n-start:hover,.n-start[aria-expanded=true]{background:var(--hover)}.n-start:active{transform:scale(.98)}
.n-tile{display:grid;place-items:center;flex:none;width:26px;height:26px;border-radius:8px;background:var(--hover);color:var(--ink);transition:background .2s ease,color .2s ease}
.n-tile[data-on]{background:var(--accent);color:var(--on-accent)}.n-tile[data-err]{color:var(--rose)}

.n-menu{position:absolute;z-index:7;width:232px;padding:6px;border-radius:12px;background:var(--pop);box-shadow:inset 0 0 0 1px var(--line),0 16px 32px -12px var(--shadow);
opacity:0;transform:translateY(-4px) scale(.98);transform-origin:50% 0;pointer-events:none;transition:opacity .14s ease,transform .18s var(--ease)}
.n[data-edge=bottom] .n-menu{transform-origin:50% 100%;transform:translateY(4px) scale(.98)}
.n-menu[data-show]{opacity:1;transform:none;pointer-events:auto}
.n-menu-h{padding:6px 8px 4px;color:var(--dim);font-size:11px;font-weight:600}
.n-mi{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;padding:7px 8px;border-radius:8px;cursor:pointer;transition:background .12s ease}
.n-mi:hover,.n-mi:focus-visible{background:var(--hover)}
.n-mi[aria-disabled=true]{opacity:.45;cursor:default}.n-mi[aria-disabled=true]:hover{background:none}
.n-mi .n-tile{width:24px;height:24px;border-radius:7px}
.n-mt{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1}
.n-menu-f{display:flex;flex-direction:column;gap:6px;margin-top:4px;padding:8px 8px 4px;border-top:1px solid var(--line)}
.n-chips{display:flex;flex-wrap:wrap;gap:4px}
.n-chipb{all:unset;box-sizing:border-box;max-width:100%;padding:3px 8px;border-radius:8px;background:var(--hover);color:var(--dim);font-size:11px;font-weight:600;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;transition:background .12s ease,color .12s ease}
.n-chipb:hover{color:var(--ink)}.n-chipb[aria-pressed=true]{background:color-mix(in srgb,var(--accent) 24%,var(--pop));color:var(--ink)}

.n-tip{position:absolute;z-index:6;pointer-events:none;padding:4px 8px;border-radius:6px;background:var(--pop);box-shadow:inset 0 0 0 1px var(--line);
color:var(--ink);font-size:11px;font-weight:600;white-space:nowrap;opacity:0;transition:opacity .12s ease;transform:translateX(-50%)}
.n-tip[data-show]{opacity:1}
.n :focus-visible{outline:2px solid color-mix(in srgb,var(--ink) 90%,transparent);outline-offset:-2px;border-radius:8px}
@media (prefers-reduced-motion:reduce){
.n *,.n-shell{transition-duration:.01ms !important;animation:none !important}
.n[data-view=open] .n-seg{transition-delay:0s !important}}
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

// Modules that lead with a dooicons glyph (single icon per segment).
const SEG_ICON = {
  events: 'CalendarEventFill',
  tasks: 'CheckCircleFill',
  alerts: 'BellFill',
};

function mountSeg(id) {
  const cls = id === 'actions' ? ' n-seg--tight' : id === 'pomodoro' || id === 'rain' ? ' n-seg--btn' : '';
  const seg = el('div', 'n-seg' + cls);
  seg.setAttribute('data-mod', id);
  seg._shape = null;
  if (SEG_ICON[id]) {
    const ico = el('span', 'n-ico');
    ico.appendChild(glyph(SEG_ICON[id], 14));
    seg._ico = ico;
    seg.appendChild(ico);
  }
  return seg;
}

/** Empty a segment but keep its leading icon. */
function resetSeg(seg) {
  while (seg.firstChild) seg.removeChild(seg.firstChild);
  if (seg._ico) seg.appendChild(seg._ico);
}

/** Tint the leading icon (amber, rose, accent...) or clear the tint. */
function toneIco(seg, tone) {
  if (!seg._ico) return;
  if (tone && tone !== 'none' && tone !== 'later') seg._ico.setAttribute('data-tone', tone);
  else seg._ico.removeAttribute('data-tone');
}

function patchPomodoro(seg, ctx) {
  const p = ctx.snap.pomodoro;
  const mode = p ? 'run' : 'idle';
  if (seg._mode !== mode) {
    while (seg.firstChild) seg.removeChild(seg.firstChild);
    seg._mode = mode;
    if (mode === 'run') {
      const num = el('span', 'n-num');
      num.setAttribute('role', 'timer');
      const tx = buildTx();
      const end = makeIconButton('End session', 'XLg');
      end.setAttribute('data-tip', 'End session');
      end.addEventListener('click', () => ctx.onAction({ type: 'pomodoro', action: 'stop' }));
      seg.append(num, tx.tx, end);
      seg._num = num;
      seg._tx = tx;
      seg._end = end;
      seg.classList.remove('n-seg--btn');
    } else {
      // Same entry point as Note Mode's "Start focus": one button, the quick presets in a menu.
      const btn = el('button', 'n-start');
      btn.type = 'button';
      btn.setAttribute('aria-haspopup', 'menu');
      btn.setAttribute('aria-expanded', 'false');
      const tile = el('span', 'n-tile');
      tile.appendChild(glyph('StopwatchFill', 14));
      const tx = buildTx();
      setTx(tx, 'Focus', 'Start a timer');
      btn.append(tile, tx.tx);
      btn.addEventListener('click', () => ctx.openMenu('pomo', btn));
      seg.appendChild(btn);
      seg.classList.add('n-seg--btn');
    }
  }
  if (mode === 'idle') return;
  const label = p.sessionType === 'focus' ? 'Focus' : p.sessionType === 'longBreak' ? 'Long break' : 'Break';
  const remain = fmtMMSS(p.endTime - ctx.now);
  seg._num.textContent = remain;
  seg._num.setAttribute('aria-label', `${label}, ${remain} left`);
  setTx(seg._tx, label, `until ${fmtClock(p.endTime)}`);
  // Only a session the notch started (and no new tab has taken over) can be ended here.
  seg._end.hidden = p.owner !== 'sw';
}

function patchRain(seg, ctx) {
  if (!seg._built) {
    const btn = el('button', 'n-start');
    btn.type = 'button';
    const tile = el('span', 'n-tile');
    tile.appendChild(glyph('RainNoise', 16));
    const tx = buildTx();
    btn.append(tile, tx.tx);
    btn.addEventListener('click', () => ctx.onAction({ type: 'rain', action: seg._on ? 'pause' : 'play' }));
    seg.appendChild(btn);
    seg._built = true;
    seg._btn = btn;
    seg._tile = tile;
    seg._tx = tx;
  }
  const state = ctx.snapshot.rain || 'idle';
  seg._on = state === 'playing' || state === 'loading';
  seg._tile.toggleAttribute('data-on', state === 'playing');
  seg._tile.toggleAttribute('data-err', state === 'error');
  seg._btn.setAttribute('aria-pressed', seg._on ? 'true' : 'false');
  seg._btn.setAttribute('aria-label', seg._on ? 'Pause rain sound' : 'Play rain sound');
  const text = { playing: 'Playing', loading: 'Loading', error: 'Blocked here', idle: 'Off' };
  setTx(seg._tx, 'Rain', text[state] || 'Off');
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
    resetSeg(seg);
    seg._built = false;
    seg._lines = null;
    if (shape === 'single') {
      const tx = buildTx();
      const inner = el('span', '');
      tx.s.appendChild(inner);
      seg.append(tx.tx);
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
    toneIco(seg, s ? 'amber' : null);
    seg._v.textContent = ev.title;
    seg._inner.className = s ? 'n-soon' : '';
    seg._inner.textContent = fmtWhen(ev, now);
  } else {
    toneIco(seg, null);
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
    resetSeg(seg);
    seg._lines = null;
    if (shape === 'single') {
      const tx = buildTx();
      const warn = el('span', 'n-warn');
      tx.s.appendChild(warn);
      seg.append(tx.tx);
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
    toneIco(seg, dueTone(task.due, snap.now));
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
    toneIco(seg, null);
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
    resetSeg(seg);
    seg._lines = null;
    if (shape === 'single') {
      const tx = buildTx();
      seg.append(tx.tx);
      seg._tx = tx;
    } else {
      buildAlertLines(seg, count);
    }
    seg._shape = shape;
  }
  if (shape === 'single') {
    const f = list[0];
    const tone = ALERT_TONE[f.type] || 'accent';
    toneIco(seg, tone);
    seg._ico.style.opacity = f.at > seenAt ? '' : '0.55';
    setTx(seg._tx, f.title, f.message);
  } else {
    toneIco(seg, null);
    seg._ico.style.opacity = '';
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
    const prevBtn = makeIconButton('Previous', 'SkipStartFill');
    const playBtn = makeIconButton('Play', 'PlayFill');
    const nextBtn = makeIconButton('Next', 'SkipEndFill');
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
  setGlyph(seg._playBtn, playing ? 'PauseFill' : 'PlayFill', 14);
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
  track.style.stroke = 'var(--hover2)';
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
    iconWrap.style.color = 'var(--amber)';
    iconWrap.style.display = 'inline-flex';
    iconWrap.appendChild(glyph('CloudSunFill', 16));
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
  const letter = el('span', '');
  letter.textContent = (b.title || b.url || '?').charAt(0).toUpperCase();
  const img = document.createElement('img');
  img.src = faviconUrl(extractHost(b.url));
  img.alt = '';
  img.loading = 'lazy';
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
  { key: 'save', icon: 'BookmarkPlus', label: 'Save', doneLabel: 'Saved', tip: 'Save to Pocket', menu: 'save' },
  { key: 'watch', icon: 'Binoculars', label: 'Watch', doneLabel: 'Watching', tip: 'Watch this page', menu: 'watch' },
  { key: 'hide', icon: 'EyeSlashFill', label: 'Hide', doneLabel: 'Hidden', tip: 'Hide notch on this site' },
];

function buildActionButton(d, api) {
  const btn = el('button', 'n-act');
  btn.type = 'button';
  btn.setAttribute('aria-label', d.tip);
  btn.setAttribute('data-tip', d.tip);
  if (d.menu) {
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
  }
  btn._def = d;
  btn._timer = 0;
  btn.appendChild(glyph(d.icon, 14));
  const label = el('span', 'n-act-label');
  label.textContent = d.label;
  btn.appendChild(label);
  btn.addEventListener('click', () => {
    // Save and Watch ask what to act on first; Hide acts straight away.
    if (d.menu) api.openMenu(d.menu, btn);
    else runAction(btn, d, api);
  });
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
    setGlyph(btn, 'CheckLg', 14);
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

/** Show done for a moment, then flip to "Try again" if the action reports failure. */
function settleAction(btn, result, api) {
  const fail = () => {
    clearTimeout(btn._timer);
    setActionState(btn, 'fail', api);
    btn._timer = setTimeout(() => setActionState(btn, 'idle', api), 1600);
  };
  clearTimeout(btn._timer);
  setActionState(btn, 'done', api);
  btn._timer = setTimeout(() => setActionState(btn, 'idle', api), 1200);
  if (result && typeof result.then === 'function') {
    result.then((ok) => ok === false && fail()).catch(fail);
  }
}

function runAction(btn, d, api) {
  const result = api.onAction({ type: d.key });
  if (d.key === 'hide') {
    // Hide unmounts the notch; no reset timer is needed.
    setActionState(btn, 'done', api);
    return;
  }
  settleAction(btn, result, api);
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
  rain: patchRain,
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
  // `sticky` is the explicit pin button. It survives clicks elsewhere on the page;
  // `pinned` alone (opened by clicking the tab) still dismisses on an outside click.
  let sticky = false;
  let menu = null;
  let lastSel = '';
  let tray = false;
  let everOpened = false;
  let peek = null;
  let peekW = 120;
  let breakAt = null; // when this break first showed (ms), shared across tabs
  let breakDone = false;
  let tip = null;

  let pinnedRef = false;
  let lastFeedId = (snapshot && snapshot.feed && snapshot.feed[0] && snapshot.feed[0].id) ?? null;
  let focusTab = false;
  let viaKeyboard = false;

  let hoverTimer = 0;
  let tipTimer = 0;
  let peekTimer = 0;
  let announceTimer = 0;
  let announceHold = false;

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
      announceHold = true;
      clearTimeout(announceTimer);
      announceTimer = setTimeout(() => {
        announceHold = false;
        liveRegionEl.textContent = peek ? `${peek.title}. ${peek.message}` : '';
      }, 1600);
    },
  };

  // DOM refs.
  let rootEl = null;
  let shellEl = null;
  let tabEl = null;
  let tinEl = null;
  let brkEl = null;
  let brkArc = null;
  let brkNum = null;
  let stripEl = null;
  let tipEl = null;
  let menuEl = null;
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

  function patchTab(view, pk, unread, vertical) {
    tabEl.tabIndex = view === 'open' || view === 'break' ? -1 : 0;
    tabEl.setAttribute('aria-expanded', view === 'open' ? 'true' : 'false');
    tabEl.setAttribute('aria-label', pk ? `${pk.title}. ${pk.message}. Open notch` : 'Open notch');

    const mode = pk ? 'peek' : 'rest';
    if (tinMode !== mode) {
      while (tinEl.firstChild) tinEl.removeChild(tinEl.firstChild);
      const dot = el('span', 'n-dot');
      tinEl.appendChild(dot);
      tinEl._dot = dot;
      if (mode === 'peek') {
        const title = el('span', 'n-v n-ell n-live-v');
        const sub = el('span', 'n-live-s n-ell');
        tinEl.append(title, sub);
        tinEl._title = title;
        tinEl._sub = sub;
      } else {
        const badge = el('span', 'n-badge');
        tinEl.appendChild(badge);
        tinEl._badge = badge;
      }
      tinMode = mode;
    }

    if (mode === 'peek') {
      tinEl._dot.style.setProperty('--tone', `var(--${ALERT_TONE[pk.type] || 'accent'})`);
      tinEl._title.textContent = pk.title;
      tinEl._sub.textContent = pk.message || '';
      tinEl._sub.hidden = !pk.message;
    } else if (unread > 0 && !vertical) {
      tinEl._badge.textContent = String(unread);
      tinEl._badge.hidden = false;
    } else {
      tinEl._badge.textContent = '';
      tinEl._badge.hidden = true;
    }
  }

  // The Look Away break. One slim row, crossfaded in over the tab and the strip.
  function buildBreak() {
    const wrap = el('div', 'n-brk');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Look away break');
    wrap.inert = true;

    const ring = el('span', 'n-ring');
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 28 28');
    svg.setAttribute('aria-hidden', 'true');
    for (const cls of ['n-ring-t', 'n-ring-a']) {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('class', cls);
      c.setAttribute('cx', '14');
      c.setAttribute('cy', '14');
      c.setAttribute('r', '12');
      svg.appendChild(c);
      if (cls === 'n-ring-a') brkArc = c;
    }
    brkNum = document.createElement('b');
    ring.append(svg, brkNum);

    const tx = buildTx();
    setTx(tx, 'Look away', 'Rest on something far off');

    const snooze = el('button', 'n-btn');
    snooze.type = 'button';
    snooze.textContent = 'Snooze';
    snooze.setAttribute('aria-label', `Snooze the break for ${BREAK_SNOOZE_MINS} minutes`);
    snooze.addEventListener('click', () => act.onAction({ type: 'lookaway', action: 'snooze', mins: BREAK_SNOOZE_MINS }));

    const skip = el('button', 'n-btn');
    skip.type = 'button';
    skip.textContent = 'Skip';
    skip.setAttribute('aria-label', 'Skip this break');
    skip.addEventListener('click', () => act.onAction({ type: 'lookaway', action: 'skip' }));

    wrap.append(ring, tx.tx, snooze, skip);
    return wrap;
  }

  function patchBreak(left) {
    brkNum.textContent = String(left);
    brkArc.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - left / BREAK_SECS));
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
    const pin = makeIconButton('Keep notch open', 'PinFill');
    pin.addEventListener('click', (e) => {
      sticky = !sticky;
      pinned = sticky;
      // The pointer is on the notch, so leaving it open until the pointer leaves
      // avoids a snap-shut right after unpinning (touch has no hover).
      hover = !sticky && e.pointerType !== 'touch';
      render();
    });
    tools.append(pin);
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
          seg.style.width = `${segWidth(id, options, ctx.snap)}px`;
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
        pinBtn.setAttribute('aria-pressed', sticky ? 'true' : 'false');
        pinBtn.setAttribute('aria-label', sticky ? 'Unpin notch' : 'Keep notch open');
        pinBtn.setAttribute('data-tip', sticky ? 'Unpin' : 'Keep open');
      }
    }
  }

  /* ------------------------------------------------------------------------
   * Action menus: Save, Watch and Start focus ask what to act on. One menu node
   * lives beside the shell (not inside it, the shell clips) and is rebuilt on open.
   * ---------------------------------------------------------------------- */

  function getSelectionText() {
    try {
      return String((win.getSelection && win.getSelection().toString()) || '').slice(0, 50000);
    } catch {
      return '';
    }
  }

  function menuModel() {
    const snap = cur.snapshot || {};
    if (menu.kind === 'save') {
      const has = menu.sel.trim() !== '';
      return {
        title: 'Save to Pocket',
        items: [
          { id: 'page', icon: 'Link45deg', label: 'This page', sub: cur.host || 'Current page' },
          {
            id: 'selection',
            icon: 'Quote',
            label: 'Selected text',
            sub: has ? selectionPreview(menu.sel) : 'Select text on the page first',
            disabled: !has,
          },
        ],
        folders: snap.folders || [],
      };
    }
    if (menu.kind === 'watch') {
      return {
        title: 'Watch for changes',
        items: [
          { id: 'page', icon: 'Binoculars', label: 'Whole page', sub: 'Opens the add dialog' },
          { id: 'element', icon: 'CursorFill', label: 'Pick an element', sub: 'Click the part to watch' },
        ],
      };
    }
    return {
      title: 'Start focus',
      items: QUICK_PRESETS.map((pr) => ({
        id: String(pr.secs),
        icon: 'StopwatchFill',
        label: pr.label,
        sub: `Ends ${fmtClock(cur.now + pr.secs * 1000)}`,
        secs: pr.secs,
      })),
    };
  }

  function buildMenu() {
    const model = menuModel();
    while (menuEl.firstChild) menuEl.removeChild(menuEl.firstChild);
    menuEl.setAttribute('aria-label', model.title);
    const head = el('div', 'n-menu-h');
    head.textContent = model.title;
    menuEl.appendChild(head);
    for (const item of model.items) {
      const b = el('button', 'n-mi');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      if (item.disabled) b.setAttribute('aria-disabled', 'true');
      const tile = el('span', 'n-tile');
      tile.appendChild(glyph(item.icon, 14));
      const tx = el('span', 'n-mt');
      const v = el('span', 'n-v n-ell');
      v.textContent = item.label;
      const sub = el('span', 'n-s n-ell');
      sub.textContent = item.sub;
      tx.append(v, sub);
      b.append(tile, tx);
      b.addEventListener('click', () => pickMenuItem(item));
      menuEl.appendChild(b);
    }
    if (model.folders && model.folders.length) {
      const foot = el('div', 'n-menu-f');
      const label = el('span', 'n-s');
      label.textContent = 'Save into';
      const chips = el('div', 'n-chips');
      for (const o of [{ id: null, name: 'Default' }, ...model.folders.slice(0, 8)]) {
        const c = el('button', 'n-chipb');
        c.type = 'button';
        c.textContent = o.name;
        c.setAttribute('aria-pressed', String(menu.folder === o.id));
        c.addEventListener('click', () => {
          menu.folder = o.id;
          for (const x of chips.children) x.setAttribute('aria-pressed', 'false');
          c.setAttribute('aria-pressed', 'true');
        });
        chips.appendChild(c);
      }
      foot.append(label, chips);
      menuEl.appendChild(foot);
    }
  }

  function placeMenu() {
    if (!menu || !menu.anchor) return;
    const rootRect = rootEl.getBoundingClientRect();
    const a = menu.anchor.getBoundingClientRect();
    const shell = shellEl.getBoundingClientRect();
    const edge = currentEdge();
    const W = 232;
    const gap = 8;
    const vw = win.innerWidth || 1200;
    const vh = win.innerHeight || 800;
    let left;
    if (edge === 'left') left = shell.right + gap;
    else if (edge === 'right') left = shell.left - gap - W;
    else left = a.left + a.width / 2 - W / 2;
    left = Math.min(Math.max(8, left), vw - W - 8);
    menuEl.style.left = `${left - rootRect.left}px`;
    if (edge === 'bottom') {
      menuEl.style.top = 'auto';
      menuEl.style.bottom = `${rootRect.bottom - shell.top + gap}px`;
    } else {
      const top = edge === 'left' || edge === 'right'
        ? Math.min(Math.max(8, a.top - 8), vh - menuEl.offsetHeight - 8)
        : shell.bottom + gap;
      menuEl.style.bottom = 'auto';
      menuEl.style.top = `${top - rootRect.top}px`;
    }
  }

  /** Hide the menu node and reset the anchor. Does not render. */
  function hideMenuUI() {
    const anchor = menu && menu.anchor;
    menu = null;
    menuEl.removeAttribute('data-show');
    menuEl.inert = true;
    if (anchor) anchor.setAttribute('aria-expanded', 'false');
    return anchor;
  }

  function closeMenu(refocus) {
    if (!menu) return;
    const anchor = hideMenuUI();
    if (refocus && anchor && anchor.isConnected) anchor.focus();
    render();
  }

  function toggleMenu(kind, anchor) {
    if (menu && menu.kind === kind) {
      closeMenu(true);
      return;
    }
    if (menu && menu.anchor) menu.anchor.setAttribute('aria-expanded', 'false');
    hideTip();
    let fromKeyboard = false;
    try {
      fromKeyboard = anchor.matches(':focus-visible');
    } catch { /* selector unsupported */ }
    menu = { kind, anchor, folder: null, sel: getSelectionText() || lastSel };
    anchor.setAttribute('aria-expanded', 'true');
    buildMenu();
    render();
    placeMenu();
    menuEl.inert = false;
    menuEl.setAttribute('data-show', '');
    if (fromKeyboard) {
      const first = menuEl.querySelector('.n-mi:not([aria-disabled=true])');
      if (first) first.focus();
    }
  }

  function pickMenuItem(item) {
    if (!menu || item.disabled) return;
    const { kind, folder, sel } = menu;
    let result;
    if (kind === 'save') {
      result = act.onAction({ type: 'save', target: item.id, folderId: folder, selectionText: item.id === 'selection' ? sel : undefined });
    } else if (kind === 'watch') {
      result = act.onAction({ type: 'watch', target: item.id });
    } else {
      result = act.onAction({ type: 'pomodoro', action: 'start', seconds: item.secs, label: item.label });
    }
    const seg = segNodes.get('actions');
    const btn = kind !== 'pomo' && seg && seg._btns ? seg._btns[kind] : null;
    // Picking an element needs the page clear: fold the notch away.
    if (kind === 'watch' && item.id === 'element') {
      sticky = false;
      pinned = false;
      hover = false;
    }
    closeMenu(false);
    if (btn) settleAction(btn, result, act);
    else if (result && typeof result.then === 'function') {
      result.then((ok) => ok === false && act.announce('Could not start the timer.')).catch(() => {});
    }
  }

  function checkPeek() {
    const snapshot = cur.snapshot || {};
    const top = (snapshot.feed || [])[0];
    if (!top || top.id === lastFeedId) return;
    lastFeedId = top.id;
    // A Look Away alert is the break's own: the break view shows it, not a peek.
    if (top.type === 'lookaway' || currentBehavior().alerts !== 'peek' || !canPeek(top)) return;
    peek = top;
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => {
      peek = null;
      render();
    }, TIMING.peekMs);
  }

  function focusFirstButton() {
    const btn = stripEl && stripEl.querySelector('button');
    if (btn) btn.focus();
  }

  // Focus inside the shadow tree is retargeted on `document.activeElement`
  // (the host, or the body under a closed root), so read the shadow root's own
  // active element first. Without this the check is always false in production.
  function focusInNotch() {
    const active = (root && root.activeElement) || doc.activeElement;
    return !!rootEl && !!active && rootEl.contains(active);
  }

  function render() {
    const settings = currentSettings();
    const snapshot = cur.snapshot || {};
    const now = cur.now;
    const host = cur.host || '';
    const notchHadFocus = focusInNotch();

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
    const open = forceView ? forceView === 'open' : hover || pinned || !!menu;

    // Look Away: a break owed by the browser shows in the tab you are looking at,
    // never in a hidden or unfocused one, never while you type, never over a
    // fullscreen video. An unfocused tab that claimed it would count the break
    // down where nobody can see it.
    const owed = snapshot.lookaway || null;
    const breaking = !!owed && !forceView && !doc.hidden && doc.hasFocus()
      && !doc.fullscreenElement && !isTyping();
    let announceBreak = false;
    if (!owed) {
      breakAt = null;
      breakDone = false;
    } else if (breaking && breakAt == null) {
      breakAt = owed.shownAt || now;
      announceBreak = true;
      if (!owed.shownAt) act.onAction({ type: 'lookaway', action: 'shown', at: breakAt });
    }
    const left = breakAt == null ? BREAK_SECS : breakLeft(breakAt, now);
    if (breaking && left === 0 && !breakDone) {
      breakDone = true;
      act.onAction({ type: 'lookaway', action: 'done' });
    }

    let view = 'rest';
    if (peek) view = 'peek';
    if (open) view = 'open';
    if (breaking) view = 'break';
    const unread = countUnread(snapshot.feed, snapshot.feedSeenAt);

    const budget = Math.max(360, Math.min(LAYOUT.maxWidth, (win.innerWidth || 1200) - LAYOUT.margin));
    const pack = packRows(modules, snap, options, host, budget, hasContent, density);
    const empty = pack.rows[0].length === 0;
    const rowH = pack.rowH;
    const stripW = empty ? LAYOUT.minW : pack.width;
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
    rootEl.style.setProperty('--rh', `${rowH}px`);

    // Theme: the app's own light or dark and accent, mirrored by the app. Until the
    // app has written it the notch stays dark and borrows the active profile colour.
    const theme = snapshot.theme || null;
    rootEl.setAttribute('data-theme', theme && theme.dark === false ? 'light' : 'dark');
    const accent = (theme && theme.accent) || (snapshot.meta && snapshot.meta.accent) || '';
    if (accent) rootEl.style.setProperty('--accent', accent);
    else rootEl.style.removeProperty('--accent');
    if (theme && theme.fg) rootEl.style.setProperty('--on-accent', theme.fg);
    else rootEl.style.removeProperty('--on-accent');

    // Tab content (before measuring the peek width).
    patchTab(view, view === 'peek' ? peek : null, unread, vertical);
    brkEl.inert = view !== 'break';
    if (breaking) patchBreak(left);

    // Shell size: width and height animate; nothing is measured on open.
    const [restW, restH] = vertical ? LAYOUT.rest.v : LAYOUT.rest.h;
    if (view === 'peek') {
      const w = Math.ceil(tinEl.offsetWidth);
      if (w !== peekW) peekW = w;
    }
    const breakW = Math.min(LAYOUT.breakW, Math.max(LAYOUT.minW, (win.innerWidth || 1200) - LAYOUT.margin));
    const W = { open: stripW, break: breakW, peek: peekW, rest: restW }[view];
    const H = { open: rowH * trayRows, break: LAYOUT.breakH, peek: LAYOUT.peekH, rest: restH }[view];
    shellEl.style.setProperty('--w', `${W}px`);
    shellEl.style.setProperty('--h', `${H}px`);

    // Live region text. Held while a one-time announcement (the break) is up,
    // so the per-second tick cannot truncate it before it is read.
    if (!announceHold) liveRegionEl.textContent = peek ? `${peek.title}. ${peek.message}` : '';
    if (announceBreak) {
      act.announce('Look away break. Rest your eyes for a minute. Snooze or Skip.');
    }

    // Strip.
    if (everOpened && stripEl) {
      const ctx = { snap, snapshot, now, options, host, onAction: act.onAction, announce: act.announce, openMenu: toggleMenu };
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
    // The break has no focusable shell of its own; put focus back on the tab so
    // a keyboard user is not dropped on <body> when it ends. Only in the rest
    // and peek views, where the tab is the visible focus target.
    if ((view === 'rest' || view === 'peek') && prevView === 'break' && notchHadFocus) tabEl.focus();

    // A menu follows the strip while it reflows, and never outlives it.
    if (menu) {
      if (view !== 'open') hideMenuUI();
      else placeMenu();
    }

    prevView = view;
  }

  // Interaction handlers.
  function enter(e) {
    if (currentBehavior().trigger !== 'hover' || e.pointerType === 'touch') return;
    // Remember the page selection now: it is what "Selected text" saves.
    lastSel = getSelectionText();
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
      if (menu) closeMenu(false);
      else render();
    }, TIMING.closeDelay);
  }

  function toggleTab(e) {
    lastSel = getSelectionText();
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
    if (e.key === 'Escape') {
      if (menu) {
        e.stopPropagation();
        closeMenu(true);
        return;
      }
      focusTab = focusInNotch();
      sticky = false;
      pinned = false;
      hover = false;
      render();
      return;
    }
    if (menu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const items = Array.from(menuEl.querySelectorAll('.n-mi:not([aria-disabled=true])'));
      if (!items.length) return;
      e.preventDefault();
      const at = items.indexOf(root.activeElement || doc.activeElement);
      const next = e.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
      items[at < 0 && e.key === 'ArrowUp' ? items.length - 1 : next].focus();
    }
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
    if (!(hover || pinned || menu)) return;
    // The host attaches a closed root, so this document-level listener sees the
    // retargeted host as the target and a path that stops at it. Both mean the
    // press landed inside the notch; matching only `rootEl` would fold the notch
    // away on every click, before the click reaches a button.
    if (e.target === hostEl) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(rootEl) || path.includes(hostEl)) return;
    // The pin button holds the notch open through clicks on the page; only the
    // menu closes. A tab-click open (not sticky) still folds away.
    if (sticky) {
      if (menu) closeMenu(false);
      return;
    }
    pinned = false;
    hover = false;
    if (menu) closeMenu(false);
    else render();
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

  tabEl = el('button', 'n-tab');
  tabEl.type = 'button';
  tinEl = el('span', 'n-tin');
  tabEl.appendChild(tinEl);
  tabEl.addEventListener('click', toggleTab);

  brkEl = buildBreak();
  shellEl.append(tabEl, brkEl);
  hitEl.appendChild(shellEl);
  rootEl.appendChild(hitEl);

  tipEl = el('span', 'n-tip');
  rootEl.appendChild(tipEl);

  menuEl = el('div', 'n-menu');
  menuEl.setAttribute('role', 'menu');
  menuEl.inert = true;
  menuEl.addEventListener('pointerenter', enter);
  menuEl.addEventListener('pointerleave', leave);
  rootEl.appendChild(menuEl);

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
