/**
 * The Look Away break over a web page. Loaded only when a break is owed.
 *
 * The screen itself is the extension's own page in a frame, so it looks as it
 * does in a new tab, the site cannot read or restyle it and its keys stay out of
 * the page. It comes in through fog: until that has formed the page under it
 * stays usable.
 */
import { BREAK_READY, BREAK_SECS, BREAK_FOG_MS, BREAK_STALE_MS, breakLeft } from '../constants/notch';

const HOST_ID = 'um-break';
/** A break does not start within this long of a key pressed in a field. */
const TYPING_PAUSE_MS = 3000;
/** A screen that has not drawn by now was blocked: take the frame away. */
const LOAD_MS = 5000;

const HOST_CSS = 'all:initial;position:fixed;inset:0;width:100%;height:100%;margin:0;border:0;padding:0;'
  + 'background:transparent;overflow:hidden;z-index:2147483647;pointer-events:none';
// `color-scheme` must match the framed page, or a dark website paints the frame solid.
const FRAME_CSS = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;'
  + 'color-scheme:light;pointer-events:none';

/** A page's own modal dialog shuts out everything around it, so the break goes inside. */
function holderIn(doc) {
  let modals = [];
  try { modals = [...doc.querySelectorAll('dialog:modal')]; } catch { /* no :modal here */ }
  return modals.find((d) => d.contains(doc.activeElement)) ?? modals.at(-1) ?? doc.documentElement;
}

/** Everything but the break goes inert, so Tab cannot walk into the page behind. */
function holdPage(doc, host) {
  const held = [];
  for (let node = host; node !== doc.documentElement && node.parentElement; node = node.parentElement) {
    for (const other of node.parentElement.children) {
      if (other === node || other === doc.head || other.inert) continue;
      other.inert = true;
      held.push(other);
    }
  }
  return () => { for (const el of held) el.inert = false; };
}

export function createBreakScreen({ win = window, doc = document } = {}) {
  let owed = null;
  let host = null;
  let frame = null;
  let restore = null;
  let release = null;
  let retry = 0;
  let lastKey = 0;
  let failedDue = null;
  let listening = false;
  let timers = [];

  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const editing = () => {
    const a = doc.activeElement;
    return !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  };
  const onKey = () => { if (editing()) lastKey = Date.now(); };

  const clearDue = () => {
    Promise.resolve(chrome.storage.local.remove(['lookaway_due', 'lookaway_shown_at'])).catch(() => {});
  };

  /** Only the tab you are looking at, never over typing or a full screen video. */
  const canStart = () =>
    !doc.hidden && doc.hasFocus() && !doc.fullscreenElement && Date.now() - lastKey >= TYPING_PAUSE_MS;

  function close() {
    timers.forEach(clearTimeout);
    timers = [];
    if (!host) return;
    const held = doc.activeElement === host;
    release?.();
    release = null;
    host.remove();
    host = null;
    frame = null;
    if (held && restore?.isConnected) restore.focus?.({ preventScroll: true });
    restore = null;
  }

  /** The fog has formed: the screen takes the clicks and the keys. */
  function form() {
    host.style.pointerEvents = 'auto';
    frame.style.pointerEvents = 'auto';
    restore = doc.activeElement;
    release = holdPage(doc, host);
    frame.focus({ preventScroll: true });
  }

  function open() {
    const now = Date.now();
    const start = owed.shownAt || now + BREAK_FOG_MS;
    // Over, or owed to a tab nobody came back to in time.
    const stale = !owed.shownAt && now - owed.dueAt > BREAK_STALE_MS;
    if (stale || breakLeft(start, now) <= 0) { owed = null; clearDue(); return; }
    if (!owed.shownAt) {
      // One shared start, so every tab counts the same minute.
      owed = { ...owed, shownAt: start };
      Promise.resolve(chrome.storage.local.set({ lookaway_shown_at: start })).catch(() => {});
    }

    doc.getElementById(HOST_ID)?.remove(); // left by the script of an older version
    host = doc.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = HOST_CSS;
    frame = doc.createElement('iframe');
    frame.title = 'Look away break';
    frame.setAttribute('allow', 'fullscreen');
    frame.style.cssText = FRAME_CSS;
    frame.src = chrome.runtime.getURL('entries/lookaway.html');
    // Closed: page scripts cannot reach the frame to move or cover it.
    host.attachShadow({ mode: 'closed' }).appendChild(frame);
    holderIn(doc).appendChild(host);
    // The top layer: above the page and the notch whatever their z-index.
    if (host.showPopover) {
      host.setAttribute('popover', 'manual');
      host.showPopover();
    }

    let drawn = false;
    const onMessage = (e) => {
      if (e.source !== frame?.contentWindow || e.data?.type !== BREAK_READY) return;
      drawn = true;
      win.removeEventListener('message', onMessage);
    };
    win.addEventListener('message', onMessage);
    later(() => {
      if (drawn) return;
      win.removeEventListener('message', onMessage);
      failedDue = owed?.dueAt ?? null;
      close();
    }, LOAD_MS);
    later(form, Math.max(0, start - now));
    // The screen ends the break itself. This is for a tab where it could not.
    later(() => { clearDue(); close(); }, start + BREAK_SECS * 1000 + 2000 - now);
  }

  function check() {
    if (owed && !host && owed.dueAt !== failedDue && canStart()) open();
  }

  function listen(on) {
    if (on === listening) return;
    listening = on;
    const method = on ? 'addEventListener' : 'removeEventListener';
    doc[method]('keydown', onKey, true);
    doc[method]('visibilitychange', check);
    win[method]('focus', check);
    clearInterval(retry);
    if (on) {
      lastKey = editing() ? Date.now() : 0;
      retry = setInterval(check, 1000);
    }
  }

  return {
    /** `next` is the owed break, `{ dueAt, shownAt }`, or null once it is over. */
    sync(next) {
      owed = next;
      listen(!!next);
      if (next) check();
      else close();
    },
    destroy() {
      owed = null;
      listen(false);
      close();
    },
  };
}
