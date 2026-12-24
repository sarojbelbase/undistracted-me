/**
 * notchView.js: the notch on screen, in plain DOM inside the caller's shadow root.
 *
 * It never talks to chrome: what you do is reported through `onAction`, which may
 * answer (or promise) `false` or `{ ok, reason, ...facts }`. The answer is shown
 * where you pressed.
 *
 *   const view = createNotchView({ root, now, snapshot, settings, host, onAction, onViewChange });
 *   view.update({ now, snapshot, settings, host }); // patch in place
 *   view.destroy();
 *
 * `settings` is `{ position, modules, options, behavior, forceView? }`: the
 * `notch_settings` mirror without `enabled`. `forceView: 'open'` holds it open.
 *
 * The parts: notchModel.js decides what fits and what it says, notchPanels.js fills
 * the panel under a button, notchDom.js makes nodes, notchStyles.js is the look.
 * `.n` covers the page without taking a click, so the strip, the panel and the
 * tooltip share the page's own coordinates.
 */

import {
  TIMING, LAYOUT, packRows, segText, segWidth, hasContent, weatherIcon, optionValue, countUnread, isPeekAllowed,
  textWidth, ALERT_TONE, BREAK_SECS, BREAK_SNOOZE_MINS, breakLeft, pomodoroOn, DEFAULT_MODULES, DEFAULT_BEHAVIOR,
} from './notchModel';
import { NOTCH_CSS } from './notchStyles';
import { buildPanel, hasPanel, panelKey } from './notchPanels';
import { attr, button, countdownRing, css, el, favicon, glyph, iconButton, link, named, put, setGlyph, still, tone } from './notchDom';

/** The page tools: name, icon and key. The key works while the notch has the focus. */
const TOOL = {
  save: { label: 'Save to Pocket', done: 'Saved to Pocket', icon: 'BookmarkLine', keys: 'S' },
  watch: { label: 'Watch this page', done: 'You watch this page', icon: 'BinocularsLine', keys: 'W' },
  block: { label: 'Block this site', done: 'This site is blocked', icon: 'SlashCircleLine', keys: 'B' },
};

/** Why something did not work, when the answer says so. */
const WHY = {
  reload: 'Undistracted Me was updated. Reload this page to use it.',
  running: 'A timer is already running.',
  cannot: 'This site cannot be blocked.',
};

const SEG_ICON = {
  pomodoro: 'StopwatchLine', events: 'CalendarLine', tasks: 'CheckCircleLine', alerts: 'BellLine', media: 'MusicLine',
  budget: 'ClockLine', bookmarks: 'BookmarkLine', countdown: 'HourglassLine', rain: 'HeadphonesLine',
};

/** What a press on an item without a panel does. */
const SEG_ACTION = {
  media: () => ({ type: 'media', action: 'show' }),
  rain: ({ rain }) => ({ type: 'rain', action: rain === 'playing' || rain === 'loading' ? 'pause' : 'play' }),
  date: (snap, options) => {
    const t = segText('date', snap, options);
    return { type: 'copy', text: t.title };
  },
};

/** The strip is always in view: moving the focus must not scroll the page under it. */
const QUIETLY = { preventScroll: true };

/** Any answer an action may give, as `{ ok, reason, ...facts }`. */
async function answer(result) {
  try {
    const value = await result;
    if (value === false) return { ok: false };
    return value && typeof value === 'object' ? { ok: true, ...value } : { ok: true };
  } catch {
    return { ok: false };
  }
}

/* ============================================================================
 * Items. `mountSeg` builds one, `patchSeg` writes what changed.
 * ========================================================================== */

function mountSeg(id, ui) {
  const node = el('div', 'n-seg');
  node.setAttribute('data-mod', id);
  if (id === 'topSites') {
    node.classList.add('n-g');
    return { node, sites: new Map() };
  }
  const press = hasPanel(id) || SEG_ACTION[id];
  const ico = SEG_ICON[id] || id === 'weather' ? el('span', 'n-ico') : null;
  const text = el('span', 'n-tx');
  const main = el(press ? 'button' : 'div', 'n-th', ico, text);
  node.append(main);
  const seg = { node, main, ico, text, shape: '' };
  if (hasPanel(id)) {
    main.setAttribute('aria-haspopup', 'dialog');
    main.setAttribute('aria-expanded', 'false');
    main.addEventListener('click', () => ui.toggle(id, main));
  } else if (press) {
    main.addEventListener('click', () => ui.press(id));
  }
  if (id === 'media') {
    const go = (action) => () => ui.act({ type: 'media', action });
    seg.play = iconButton('Play', 'PlayLine', { solid: true, onClick: () => go(seg.playing ? 'pause' : 'play')() });
    node.append(el('span', 'n-ctl',
      iconButton('Previous', 'SkipStartLine', { solid: true, onClick: go('previous') }), seg.play,
      iconButton('Next', 'SkipEndLine', { solid: true, onClick: go('next') })));
    named(main, 'Go to the tab that plays');
  }
  return seg;
}

/** The text of an item: a title with a line under it, or two short lines. */
function patchText(seg, t) {
  const shape = t.lines ? 'lines' : 'one';
  if (seg.shape !== shape) {
    seg.shape = shape;
    seg.rows = t.lines ? t.lines.map(() => el('span', 'n-l', el('span', 'n-t n-ell'), el('span', 'n-s'))) : [el('span', 'n-t n-ell'), el('span', 'n-s n-ell')];
    seg.text.replaceChildren(...seg.rows);
  }
  if (t.lines) {
    t.lines.forEach((line, i) => {
      const [title, note] = seg.rows[i].children;
      put(title, line.title);
      put(note, line.sub);
      tone(note, line.tone);
    });
    return;
  }
  const [title, sub] = seg.rows;
  put(title, t.title);
  title.classList.toggle('n-num', !!t.digits);
  put(sub, t.sub);
  sub.hidden = !t.sub;
  tone(sub, ['amber', 'rose'].includes(t.tone) ? t.tone : null);
}

function patchSites(seg, { snap, options }) {
  const list = (snap.topSites || []).filter((s) => s.host !== snap.host).slice(0, optionValue(options, 'topSites', 'count'));
  const keep = new Set(list.map((s) => s.host));
  for (const [host, node] of seg.sites) {
    if (!keep.has(host)) {
      node.remove();
      seg.sites.delete(host);
    }
  }
  list.forEach((s, i) => {
    const name = s.title || s.host;
    let node = seg.sites.get(s.host);
    if (!node) {
      node = link('n-ib', s.url, favicon(s.host, name));
      seg.sites.set(s.host, node);
    }
    node.href = s.url;
    named(node, name);
    if (seg.node.children[i] !== node) seg.node.insertBefore(node, seg.node.children[i] ?? null);
  });
}

function patchSeg(id, seg, ctx) {
  const { snap, options, said } = ctx;
  if (id === 'topSites') {
    patchSites(seg, ctx);
    return;
  }
  const t = segText(id, snap, options);
  if (said?.id === id) t.sub = said.text;
  patchText(seg, t);
  if (seg.ico) {
    setGlyph(seg.ico, id === 'weather' ? weatherIcon(snap.weather) : SEG_ICON[id]);
    tone(seg.ico, t.lines ? null : t.tone);
  }
  if (id === 'pomodoro') attr(seg.main, 'aria-label', pomodoroOn(snap) ? `${t.sub}, ${t.title} left` : 'Start focus');
  if (id === 'date') named(seg.main, `Copy ${t.title}`);
  if (id === 'rain') {
    const on = snap.rain === 'playing' || snap.rain === 'loading';
    attr(seg.main, 'aria-pressed', on);
    named(seg.main, on ? 'Pause rain sound' : 'Play rain sound');
  }
  if (id === 'media') {
    seg.playing = !!snap.media.playing;
    setGlyph(seg.play, seg.playing ? 'PauseLine' : 'PlayLine', { solid: true });
    named(seg.play, seg.playing ? 'Pause' : 'Play');
  }
}

/* ============================================================================
 * createNotchView: the controller
 * ========================================================================== */

export function createNotchView({ root, now, snapshot, settings, host, onAction, onViewChange }) {
  const hostEl = root.host || root;
  const doc = hostEl.ownerDocument || document;
  const win = doc.defaultView || window;
  const FINE_POINTER = win.matchMedia('(hover: hover) and (pointer: fine)');

  let cur = { now: now ?? Date.now(), snapshot: snapshot || {}, settings: settings || {}, host: host || '' };

  // What keeps it open: the pointer, a press or a key (`pinned`), the pin button
  // (`sticky`, which also survives a press on the page) and an open panel.
  let hover = false;
  let pinned = false;
  let sticky = false;
  let byKeys = false;
  let tray = false;
  let panel = null; // { kind, anchor, ui, sel, page, note, busy, key }
  let peek = null;
  let bye = false; // hidden on this site, with its undo still on offer
  let said = null; // a short word in place of an item's second line
  let savedUrl = '';
  let breakAt = null;
  let breakDone = false;
  let selection = '';
  let lastFeedId = cur.snapshot.feed?.[0]?.id ?? null;
  let seenAt = null; // what counted as read when the strip opened
  let prevView = null;
  let holdUntil = 0;
  let focusAfter = false;
  let stripSig = null;
  let placed = '';
  let strip = null;
  let rows = [];
  let more = null;
  const segs = new Map();
  const held = new Map();
  const timers = {};

  const later = (name, fn, ms) => {
    clearTimeout(timers[name]);
    timers[name] = setTimeout(fn, ms);
  };
  const act = onAction || (() => {});

  /* -- Facts --------------------------------------------------------------- */

  const behavior = () => ({ ...DEFAULT_BEHAVIOR, ...cur.settings.behavior });
  const edgeOf = () => (['bottom', 'left', 'right'].includes(cur.settings.position) ? cur.settings.position : 'top');
  const page = () => ({ url: String(win.location.href).split('#')[0], title: doc.title });
  const siteName = () => cur.host || 'this site';
  const isTyping = () => {
    const a = doc.activeElement;
    return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  };
  // Focus inside a closed root is seen as the host from outside, so ask the root.
  const focused = () => {
    const a = root.activeElement || doc.activeElement;
    return a && rootEl.contains(a) ? a : null;
  };
  const selectedText = () => {
    try {
      return String(win.getSelection?.() ?? '').slice(0, 50_000);
    } catch {
      return '';
    }
  };

  /* -- Saying things ------------------------------------------------------- */

  function announce(text) {
    put(liveEl, text);
    later('live', () => put(liveEl, ''), 4000);
  }

  /** An answer that has no panel to stand in: it shows in the closed tab. */
  function flash(text, at) {
    peek = { title: text, tone: at };
    later('peek', () => { peek = null; render(); }, TIMING.peekMs);
  }

  /** Keep the strip where it is for a moment, so an answer can be read. */
  function hold() {
    holdUntil = Date.now() + TIMING.holdMs;
    if (timers.leaving) leaveSoon();
  }

  const sentence = (res, text) => WHY[res.reason] ?? `${text} Try again.`;

  /** Do something for the open panel and answer in it. `ok` returns the answer, null to close or false to stay. */
  async function run(msg, { ok, fail }) {
    const p = panel;
    if (!p || p.busy) return;
    p.busy = true;
    popEl.setAttribute('aria-busy', 'true');
    hold();
    const res = await answer(act(msg));
    p.busy = false;
    popEl.removeAttribute('aria-busy');
    if (res.ok && msg.type === 'save') savedUrl = msg.action === 'undo' ? '' : page().url;
    const note = res.ok
      ? ok(res)
      : { tone: 'bad', text: sentence(res, fail), reload: res.reason === 'reload' };
    if (note) announce(note.text);
    if (panel !== p) {
      if (!res.ok) flash(note.text, 'rose');
    } else if (note) {
      p.note = note;
      hold();
    } else if (note !== false) {
      closePanel(true, false);
      if (msg.target === 'element') closeAll(); // out of the way of the picker
    }
    render();
  }

  /** Press an item that acts at once. It answers in its own second line. */
  async function press(id) {
    const msg = SEG_ACTION[id](cur.snapshot, cur.settings.options);
    const res = await answer(act(msg));
    if (id === 'rain' && res.ok) return; // its state says it
    const text = res.ok ? { date: 'Copied' }[id] : { date: 'Could not copy', media: 'Tab not found' }[id];
    if (!text) return;
    announce(text);
    said = { id, text };
    later('said', () => { said = null; render(); }, 1600);
    render();
  }

  /* -- The panel ----------------------------------------------------------- */

  const kit = (p) => ({
    ...ctxNow(),
    ui: p.ui, sel: p.sel, page: p.page, site: siteName(),
    run,
    act: (msg) => run(msg, { ok: () => false, fail: 'Could not open it.' }),
    say: (note) => { p.note = note; announce(note.text); drawPanel(true); },
    redraw: () => { p.note = null; drawPanel(true); },
  });

  function noteNode(note, k) {
    const good = note.tone !== 'bad';
    const ico = el('span', 'n-ico', glyph(good ? 'CheckCircleLine' : 'ExclamationCircleLine'));
    tone(ico, good ? 'emerald' : 'rose');
    const { undo, reload } = note;
    return el('div', `n-nt n-nt--${good ? 'ok' : 'bad'}`, ico, el('span', '', note.text), (undo || reload) && el('span', 'n-acts',
      undo && button('Undo', { kind: 'text', onClick: () => k.run(undo.msg, { ok: () => ({ text: undo.text }), fail: 'Could not undo it.' }) }),
      reload && button('Reload', { kind: 'text', onClick: () => act({ type: 'reload' }) })));
  }

  const stops = (box) => [...box.querySelectorAll('button,a,input')].filter((n) => !n.hidden && !n.closest('[inert]'));

  function drawPanel(force) {
    const p = panel;
    const k = kit(p);
    const key = panelKey(p.kind, k) + (p.note?.text ?? '');
    if (force || key !== p.key) {
      p.key = key;
      const active = focused();
      const at = active && popEl.contains(active) ? stops(popEl).indexOf(active) : -1;
      const done = p.note && p.note.tone !== 'bad';
      const view = buildPanel(p.kind, k);
      p.tick = done ? null : view.tick;
      const foot = done ? p.note.foot?.() : view.foot;
      popEl.setAttribute('aria-label', view.title);
      popEl.replaceChildren(
        el('div', 'n-ph', el('b', 'n-ell', view.title), !done && view.meta && el('span', 'n-s', view.meta), !done && view.tool),
        ...(done ? [noteNode(p.note, k)] : [el('div', 'n-pb', ...view.body)]),
        ...(p.note && !done ? [noteNode(p.note, k)] : []),
        ...(foot ? [el('div', 'n-pf', ...foot)] : []),
      );
      // The pressed button may be gone. The panel itself takes the focus after an answer.
      if (active && (at >= 0 || !active.isConnected)) (done ? popEl : stops(popEl)[Math.max(0, at)] ?? popEl).focus(QUIETLY);
    }
    p.tick?.(k);
  }

  /** Under the button, inside the window. Reads one offset, and only when something moved. */
  function placePanel() {
    const box = dockBox();
    const sig = [panel.kind, box.x, box.y, box.h, win.innerWidth, win.innerHeight, stripSig].join();
    if (sig === placed) return;
    placed = sig;
    let mid = panel.anchor.offsetWidth / 2;
    for (let n = panel.anchor; n && n !== strip; n = n.offsetParent) mid += n.offsetLeft;
    const x = Math.round(Math.max(8, Math.min(box.x + mid - LAYOUT.pop / 2, win.innerWidth - LAYOUT.pop - 8)));
    const up = edgeOf() === 'bottom';
    const y = up ? box.h + 8 : box.y + box.h + 8;
    atEl.style.transform = `translateX(${x}px)`;
    atEl.style.top = up ? '' : `${y}px`;
    atEl.style.bottom = up ? `${y}px` : '';
    popEl.style.maxHeight = `${Math.max(160, win.innerHeight - y - 8)}px`;
  }

  function togglePanel(kind, anchor) {
    if (panel?.anchor === anchor) {
      closePanel(true);
      return;
    }
    const keys = !!focused()?.matches?.(':focus-visible');
    const moving = !!panel;
    if (panel) attr(panel.anchor, 'aria-expanded', 'false');
    hideTip();
    panel = { kind, anchor, ui: {}, sel: selectedText() || selection, page: page(), note: null };
    attr(anchor, 'aria-expanded', 'true');
    attr(atEl, 'data-move', moving && '');
    popEl.inert = false;
    popEl.removeAttribute('aria-busy');
    render();
    attr(popEl, 'data-show', '');
    if (keys) (stops(popEl)[0] ?? popEl).focus(QUIETLY);
  }

  function closePanel(refocus, draw = true) {
    if (!panel) return;
    const { anchor } = panel;
    const inside = popEl.contains(focused());
    panel = null;
    placed = '';
    popEl.removeAttribute('data-show');
    popEl.inert = true;
    attr(anchor, 'aria-expanded', 'false');
    if (refocus && inside && anchor.isConnected) anchor.focus(QUIETLY);
    if (draw) render();
  }

  /* -- Hide on this site --------------------------------------------------- */

  async function hideHere() {
    const keys = !!focused()?.matches?.(':focus-visible');
    closeAll();
    bye = true;
    later('bye', leaveForGood, TIMING.byeMs);
    render();
    announce(`The notch is hidden on ${siteName()}.`);
    if (keys) byeUndo.focus(QUIETLY);
    const res = await answer(act({ type: 'hide' }));
    if (res.ok || !bye) return;
    bye = false;
    clearTimeout(timers.bye);
    flash(sentence(res, 'Could not hide it.'), 'rose');
    render();
  }

  async function openSettings() {
    const res = await answer(act({ type: 'openSettings' }));
    if (res.ok) return;
    closeAll();
    flash(sentence(res, 'Could not open the settings.'), 'rose');
    render();
  }

  function leaveForGood() {
    if (bye) act({ type: 'hidden' });
  }

  function comeBack() {
    clearTimeout(timers.bye);
    bye = false;
    hover = true;
    act({ type: 'unhide' });
    announce('The notch is back.');
    render();
  }

  /* -- Drawing ------------------------------------------------------------- */

  /** Where the shell is, or will be once it has finished growing. */
  function dockBox() {
    const [w, h] = shellSize;
    const edge = edgeOf();
    const vw = win.innerWidth;
    return {
      x: { left: 0, right: vw - w }[edge] ?? (vw - w) / 2,
      y: { top: 0, bottom: win.innerHeight - h }[edge] ?? win.innerHeight / 2 - 24,
      h,
    };
  }
  let shellSize = [0, 0];

  function ctxNow() {
    const snap = { ...cur.snapshot, now: cur.now, host: cur.host };
    if (seenAt != null) snap.feedSeenAt = seenAt;
    if (snap.block?.until != null && snap.block.until <= cur.now) snap.block = null;
    return { snap, options: cur.settings.options || {}, now: cur.now, said };
  }

  function buildStrip(pack) {
    const div = () => el('span', 'n-div');
    const tools = pack.tools.map((key) => {
      const { label, icon, keys } = TOOL[key];
      const btn = iconButton(label, icon, { keys });
      btn.setAttribute('data-act', key);
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('click', () => togglePanel(key, btn));
      return btn;
    });
    more = pack.overflow ? el('button', 'n-more') : null;
    more?.addEventListener('click', () => {
      tray = !tray;
      hideTip();
      closePanel(false, false);
      render();
    });
    const things = pack.rows[0].map(segNode);
    const none = !things.length && !more && pack.quiet
      ? [el('span', 'n-quiet', 'Nothing to show right now'), button('Choose items', { kind: 'text', onClick: openSettings })]
      : [];
    const middle = [...things, more, ...none].filter(Boolean);
    const main = el('div', 'n-row',
      tools.length > 0 && el('div', 'n-g n-g--work', ...tools), tools.length > 0 && div(),
      middle.length > 0 && el('div', 'n-g n-g--things', ...middle), middle.length > 0 && div(),
      el('div', 'n-g n-tools', pinBtn, hideBtn, gearBtn));
    rows = [main, ...pack.rows.slice(1).map((ids) => el('div', 'n-row', ...ids.map(segNode)))];
    strip.replaceChildren(...rows);
  }

  function segNode(id) {
    if (!segs.has(id)) segs.set(id, mountSeg(id, { toggle: togglePanel, press, act }));
    return segs.get(id).node;
  }

  function patchStrip(ctx, pack, density) {
    const sig = JSON.stringify([pack.tools, pack.rows, pack.quiet]);
    if (sig !== stripSig) {
      const active = focused();
      stripSig = sig;
      buildStrip(pack);
      if (active?.isConnected && rootEl.contains(active)) active.focus(QUIETLY);
    }
    css(strip, 'width', `${pack.width}px`);
    rows.forEach((row, i) => { still(row, i > 0 && !tray); });
    for (const id of pack.rows.flat()) {
      const seg = segs.get(id);
      const width = Math.max(held.get(id) ?? 0, segWidth(id, ctx.options, ctx.snap, density));
      held.set(id, width);
      css(seg.node, 'width', `${width}px`);
      patchSeg(id, seg, ctx);
    }
    if (more) {
      put(more, tray ? 'Less' : `+${pack.overflow}`);
      attr(more, 'aria-expanded', tray);
      attr(more, 'aria-label', tray ? 'Show less' : `Show ${pack.overflow} more`);
    }
    const here = page().url;
    const on = { save: savedUrl === here && 'accent', watch: ctx.snap.watches?.some((w) => w.url === here) && 'accent', block: ctx.snap.block && 'rose' };
    for (const btn of rows[0].querySelectorAll('[data-act]')) {
      const key = btn.getAttribute('data-act');
      const { label, done, icon, keys } = TOOL[key];
      attr(btn, 'data-on', on[key]);
      setGlyph(btn, icon, { solid: key === 'save' && !!on[key] });
      named(btn, label, keys, on[key] ? done : label);
    }
    attr(pinBtn, 'aria-pressed', sticky);
    setGlyph(pinBtn, 'PinLine', { solid: sticky });
    named(pinBtn, sticky ? 'Unpin notch' : 'Keep notch open', 'P', sticky ? 'Unpin' : 'Keep open');
  }

  /** The bar itself, or a new alert in it for a few seconds. */
  function patchTab(view, unread) {
    const live = view === 'peek' ? peek : null;
    attr(tabEl, 'tabindex', view === 'rest' || live ? '0' : '-1');
    attr(tabEl, 'aria-expanded', view === 'open');
    const about = live ? `${live.title}. ${live.message ? `${live.message}. ` : ''}` : unread ? `${unread} new. ` : '';
    attr(tabEl, 'aria-label', `${about}Open notch`);
    if (!live) return;
    const at = live.tone ?? ALERT_TONE[live.type] ?? 'accent';
    setGlyph(tinIco, at === 'rose' && !live.type ? 'ExclamationCircleLine' : 'BellLine');
    tone(tinIco, at);
    put(tinTitle, live.title);
    put(tinSub, live.message);
    tinSub.hidden = !live.message;
  }

  /** A new alert shows itself, unless you focus, type or watch something in full screen. */
  function checkPeek() {
    const top = cur.snapshot.feed?.[0];
    if (!top || top.id === lastFeedId) return;
    lastFeedId = top.id;
    // A Look Away alert is the break's own: the break shows it, not a peek.
    if (top.type === 'lookaway' || behavior().alerts !== 'peek') return;
    if (!isPeekAllowed(cur.snapshot, top, cur.now) || isTyping() || doc.hidden || doc.fullscreenElement) return;
    peek = top;
    announce(`${top.title}. ${top.message}`);
    later('peek', () => { peek = null; render(); }, TIMING.peekMs);
  }

  /**
   * A break the browser owes shows in the tab you are looking at: never in one that
   * is hidden or unfocused, while you type or over a full screen video. An unfocused
   * tab that claimed it would count the break down where nobody sees it.
   */
  function checkBreak() {
    const owed = cur.snapshot.lookaway || null;
    if (!owed) {
      breakAt = null;
      breakDone = false;
      return false;
    }
    if (cur.settings.forceView || doc.hidden || !doc.hasFocus() || doc.fullscreenElement || isTyping()) return false;
    if (breakAt == null) {
      breakAt = owed.shownAt || cur.now;
      if (!owed.shownAt) act({ type: 'lookaway', action: 'shown', at: breakAt });
      announce('Look away break. Rest your eyes for a minute. Snooze or Skip.');
    }
    const left = breakLeft(breakAt, cur.now);
    ring.set(String(left), left / BREAK_SECS);
    if (left === 0 && !breakDone) {
      breakDone = true;
      act({ type: 'lookaway', action: 'done' });
    }
    return true;
  }

  function render() {
    const { forceView } = cur.settings;
    const { density, alerts } = behavior();
    const size = density === 'compact' ? 'compact' : 'cozy';
    const edge = edgeOf();
    const hadFocus = focused();

    checkPeek();
    const breaking = checkBreak();
    const open = forceView ? forceView === 'open' : hover || pinned || !!panel;
    const view = bye ? 'bye' : breaking ? 'break' : open ? 'open' : peek ? 'peek' : 'rest';
    const unread = countUnread(cur.snapshot.feed, cur.snapshot.feedSeenAt);

    if (view === 'open' && prevView !== 'open') {
      seenAt = cur.snapshot.feedSeenAt ?? 0;
      if (unread) act({ type: 'markSeen' });
      if (!strip) {
        strip = el('div', 'n-strip');
        strip.setAttribute('role', 'toolbar');
        strip.setAttribute('aria-label', 'Notch');
        shellEl.append(strip);
      }
    }
    if (view !== 'open') {
      seenAt = null;
      tray = false;
      held.clear();
      if (panel) closePanel(false, false);
    }

    // The app's own light or dark and accent. Until it has written them the notch
    // is dark and borrows the color of the profile in use.
    const { theme, meta } = cur.snapshot;
    attr(rootEl, 'data-theme', theme?.dark === false ? 'light' : 'dark');
    css(rootEl, '--accent', theme?.accent || meta?.accent);
    css(rootEl, '--on-accent', theme?.fg);
    attr(rootEl, 'data-edge', edge);
    attr(rootEl, 'data-view', view);
    attr(rootEl, 'data-density', size);
    attr(rootEl, 'data-unread', unread > 0 && alerts !== 'off' && '');
    css(rootEl, '--rh', `${LAYOUT.rowH[size]}px`);
    css(rootEl, '--b', `${LAYOUT.btn[size]}px`);

    patchTab(view, unread);
    still(brkEl, view !== 'break');
    still(byeEl, view !== 'bye');
    if (view === 'bye') put(byeText, `Hidden on ${siteName()}`);

    const room = Math.max(LAYOUT.minW, Math.min(LAYOUT.maxWidth, win.innerWidth - LAYOUT.margin));
    if (view === 'open') {
      const ctx = ctxNow();
      const modules = cur.settings.modules?.length ? cur.settings.modules : DEFAULT_MODULES;
      // An open panel keeps its item in place, also when that has just been emptied.
      const shows = (id, ...rest) => (id === panel?.kind && ['alerts', 'pomodoro'].includes(id)) || hasContent(id, ...rest);
      const pack = packRows(modules, ctx.snap, ctx.options, cur.host, room, shows, size, held);
      pack.quiet = !pack.rows[0].length && modules.some((id) => id !== 'actions');
      if (pack.quiet && !pack.overflow) pack.width = Math.min(room, pack.width + 270 + LAYOUT.div);
      still(strip, false);
      patchStrip(ctx, pack, size);
      shellSize = [pack.width, pack.rowH * (tray ? pack.rows.length : 1)];
      if (panel && !panel.anchor.isConnected) closePanel(false, false);
      if (panel) {
        drawPanel();
        placePanel();
      }
    } else {
      if (strip) still(strip, true);
      const side = edge === 'left' || edge === 'right';
      shellSize = {
        rest: () => LAYOUT.rest[side ? 'v' : 'h'],
        peek: () => [Math.min(room, Math.ceil(tinEl.offsetWidth)), LAYOUT.tab],
        break: () => [Math.min(room, LAYOUT.breakW), LAYOUT.slim],
        // Its sides, icon and button take 130 px.
        bye: () => [Math.min(room, Math.ceil(textWidth(byeText.textContent, 12.5)) + 130), LAYOUT.rowH.compact],
      }[view]();
    }
    css(shellEl, '--w', `${shellSize[0]}px`);
    css(shellEl, '--h', `${shellSize[1]}px`);

    if (view !== prevView) {
      const was = prevView;
      prevView = view;
      onViewChange?.(view);
      if (view === 'open' && byKeys) stops(strip)[0]?.focus(QUIETLY);
      // Never leave a keyboard on <body>: the closed tab takes the focus back.
      if ((view === 'rest' || view === 'peek') && ((focusAfter && was === 'open') || (hadFocus && was === 'break'))) tabEl.focus(QUIETLY);
      focusAfter = false;
    }
  }

  /* -- Opening and closing ------------------------------------------------- */

  function closeAll() {
    sticky = false;
    pinned = false;
    hover = false;
    byKeys = false;
    clearTimeout(timers.leave);
    timers.leaving = false;
    closePanel(false, false);
    hideTip();
  }

  function enter(e) {
    if (e.pointerType === 'touch') return;
    clearTimeout(timers.leave);
    timers.leaving = false;
    if (bye) {
      clearTimeout(timers.bye);
      return;
    }
    if (hover || behavior().trigger !== 'hover') return;
    // Remember the page selection now: it is what "Selected text" saves.
    selection = selectedText();
    later('enter', () => { hover = true; render(); }, TIMING.openDelay);
  }

  function leave(e) {
    if (e.pointerType === 'touch') return;
    clearTimeout(timers.enter);
    hideTip();
    if (bye) {
      later('bye', leaveForGood, TIMING.byeMs / 2);
      return;
    }
    leaveSoon();
  }

  function leaveSoon() {
    timers.leaving = true;
    later('leave', () => {
      timers.leaving = false;
      // A half-typed number is not thrown away because the mouse slipped.
      if (focused()?.tagName === 'INPUT') return;
      if (Date.now() < holdUntil) {
        leaveSoon();
        return;
      }
      hover = false;
      if (panel && !pinned) closePanel(false, false);
      render();
    }, Math.max(TIMING.closeDelay, holdUntil - Date.now()));
  }

  function openTab(e) {
    if (prevView !== 'rest' && prevView !== 'peek') return;
    selection = selectedText();
    const alert = peek?.type ? 'alerts' : null;
    peek = null;
    byKeys = e.detail === 0;
    pinned = byKeys || e.pointerType === 'touch' || !FINE_POINTER.matches ? !pinned : true;
    render();
    // A press on an alert goes to the alerts.
    const seg = alert && segs.get(alert);
    if (seg?.node.isConnected) {
      if (seg.node.closest('[inert]')) {
        tray = true;
        render();
      }
      togglePanel(alert, seg.main);
    }
  }

  function onDocPointerDown(e) {
    if (cur.settings.forceView || !(hover || pinned || panel)) return;
    // The root is closed, so from out here a press inside the notch has the host as
    // its target. Without this the notch would fold before the click lands.
    if (e.target === hostEl || e.composedPath?.().some((n) => n === rootEl || n === hostEl)) return;
    if (!sticky) closeAll();
    else closePanel(false, false);
    render();
  }

  /* -- Keys ---------------------------------------------------------------- */

  const step = (list, by, wrap) => {
    const at = list.indexOf(focused());
    if (!list.length) return;
    const next = at < 0 ? (by > 0 ? 0 : list.length - 1) : at + by;
    list[wrap ? (next + list.length) % list.length : Math.max(0, Math.min(list.length - 1, next))].focus(QUIETLY);
  };

  function onKeyDown(e) {
    // What you type here is not for the page's own shortcuts.
    e.stopPropagation();
    const { key } = e;
    const typing = e.target.tagName === 'INPUT';
    if (key === 'Escape') {
      if (bye) return;
      if (panel) {
        if (!popEl.contains(focused())) panel.anchor.focus(QUIETLY);
        closePanel(true);
        return;
      }
      focusAfter = !!focused();
      closeAll();
      render();
      return;
    }
    if (prevView !== 'open' || e.ctrlKey || e.metaKey || e.altKey) return;
    const inPanel = panel && popEl.contains(focused());
    const toPanel = edgeOf() === 'bottom' ? 'ArrowUp' : 'ArrowDown';
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      if (inPanel) step(stops(popEl), key === 'ArrowDown' ? 1 : -1, true);
      else if (key === toPanel && focused()?.getAttribute('aria-haspopup')) {
        if (panel?.anchor === focused()) step(stops(popEl), 1);
        else focused().click();
      } else return;
    } else if (!typing && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) {
      const list = stops(inPanel ? popEl : strip);
      if (key === 'Home' || key === 'End') list.at(key === 'Home' ? 0 : -1)?.focus(QUIETLY);
      else step(list, key === 'ArrowRight' ? 1 : -1, true);
    } else if (!typing && key.length === 1) {
      const btn = strip.querySelector(`[data-keys="${key === '"' ? '' : key.toUpperCase()}"]`);
      if (!btn) return;
      btn.focus(QUIETLY);
      btn.click();
    } else return;
    e.preventDefault();
  }

  /** Opened with the keyboard, it closes when the focus moves on. */
  function onFocusOut() {
    if (!byKeys) return;
    later('blur', () => {
      if (!byKeys || sticky || hover || focused() || !doc.hasFocus()) return;
      closeAll();
      render();
    }, 0);
  }

  /* -- Tooltips ------------------------------------------------------------ */

  function hideTip() {
    clearTimeout(timers.tip);
    tipEl.removeAttribute('data-show');
  }

  function tipFor(e) {
    const t = e.target.closest?.('[data-tip]');
    if (e.type === 'focusin' && !t?.matches(':focus-visible')) return;
    hideTip();
    if (!t || t.getAttribute('aria-expanded') === 'true') return;
    later('tip', () => {
      if (!t.isConnected) return;
      const text = t.getAttribute('data-tip');
      const keys = focused() && t.getAttribute('data-keys');
      const r = t.getBoundingClientRect();
      const half = textWidth(text, 12) / 2 + 20;
      const x = Math.max(half, Math.min(win.innerWidth - half, r.left + r.width / 2));
      const above = edgeOf() === 'bottom';
      tipEl.replaceChildren(text, ...(keys ? [el('i', '', keys)] : []));
      tipEl.style.left = `${Math.round(x)}px`;
      tipEl.style.top = `${Math.round(above ? r.top - 8 : r.bottom + 8)}px`;
      tipEl.style.transform = `translate(-50%,${above ? '-100%' : '0'})`;
      tipEl.setAttribute('data-show', '');
    }, TIMING.tipDelay);
  }

  /* -- Building ------------------------------------------------------------ */

  const rootEl = el('div', 'n', el('style', '', NOTCH_CSS));

  const tinIco = el('span', 'n-ico');
  const tinTitle = el('span', 'n-t n-ell');
  const tinSub = el('span', 'n-s n-ell');
  const tinEl = el('span', 'n-tin', tinIco, tinTitle, tinSub);
  const tabEl = el('button', 'n-tab', tinEl);

  const ring = countdownRing();
  const brkEl = el('div', 'n-one n-brk', ring.node,
    el('span', 'n-tx', el('span', 'n-t n-ell', 'Look away'), el('span', 'n-s n-ell', 'Rest on something far off')),
    el('span', 'n-acts',
      button(`Snooze ${BREAK_SNOOZE_MINS} min`, {
        kind: 'text', aria: `Snooze the break for ${BREAK_SNOOZE_MINS} minutes`,
        onClick: () => act({ type: 'lookaway', action: 'snooze', mins: BREAK_SNOOZE_MINS }),
      }),
      button('Skip', { aria: 'Skip this break', onClick: () => act({ type: 'lookaway', action: 'skip' }) })));
  brkEl.setAttribute('role', 'group');
  brkEl.setAttribute('aria-label', 'Look away break');

  const byeText = el('span', 'n-tx n-ell');
  const byeUndo = button('Undo', { aria: 'Show the notch here again', onClick: comeBack });
  const byeEl = el('div', 'n-one n-bye', el('span', 'n-ico', glyph('EyeSlashLine')), byeText, byeUndo);

  const pinBtn = iconButton('Keep notch open', 'PinLine', {
    onClick: (e) => {
      sticky = !sticky;
      pinned = sticky;
      // The pointer is still here: stay open until it leaves (touch has no hover).
      hover = !sticky && e.pointerType !== 'touch';
      render();
    },
  });
  const hideBtn = iconButton('Hide on this site', 'EyeSlashLine', { keys: 'H', onClick: hideHere });
  const gearBtn = iconButton('Notch settings', 'GearLine', { onClick: openSettings });

  const shellEl = el('div', 'n-shell', tabEl, brkEl, byeEl);
  const hitEl = el('div', 'n-hit', shellEl, el('span', 'n-dot'));
  const popEl = el('div', 'n-pop');
  popEl.setAttribute('role', 'dialog');
  popEl.tabIndex = -1;
  popEl.inert = true;
  const atEl = el('div', 'n-at', popEl);
  const tipEl = el('span', 'n-tip');
  tipEl.setAttribute('aria-hidden', 'true');
  const liveEl = el('span', 'n-live');
  liveEl.setAttribute('role', 'status');

  rootEl.append(hitEl, atEl, tipEl, liveEl);
  for (const box of [hitEl, popEl]) {
    box.addEventListener('pointerenter', enter);
    box.addEventListener('pointerleave', leave);
    box.addEventListener('pointerover', tipFor);
  }
  hitEl.addEventListener('click', openTab);
  rootEl.addEventListener('focusin', tipFor);
  rootEl.addEventListener('focusout', onFocusOut);
  rootEl.addEventListener('keydown', onKeyDown);
  for (const type of ['keyup', 'keypress']) rootEl.addEventListener(type, (e) => e.stopPropagation());
  root.appendChild(rootEl);
  doc.addEventListener('pointerdown', onDocPointerDown, true);
  win.addEventListener('resize', render);

  render();

  return {
    update(partial) {
      cur = { ...cur, ...Object.fromEntries(Object.entries(partial).filter(([, v]) => v !== undefined)) };
      cur.snapshot ||= {};
      cur.settings ||= {};
      render();
    },
    destroy() {
      for (const timer of Object.values(timers)) clearTimeout(timer);
      doc.removeEventListener('pointerdown', onDocPointerDown, true);
      win.removeEventListener('resize', render);
      rootEl.remove();
      segs.clear();
    },
  };
}
