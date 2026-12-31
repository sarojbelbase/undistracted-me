/**
 * Arranging with a finger: hold a card for a moment to pick it up, swipe over it
 * to scroll. The grid starts a drag at the first touch, so on a page full of
 * cards nothing would be left to scroll with.
 *
 * The first touch is held back from the grid. When the finger stays, the same
 * touch is given to it. When it moves, the browser scrolls. While a card is in
 * hand, every step of the scroller sends the finger's place again: the grid only
 * hears a finger that moves, and the page can move under one that does not.
 *
 * A mouse and a pen that acts like one never come here.
 */
const HOLD_MS = 180;
const SLOP = 8;

const SENT = new WeakSet();
const send = (type, touch, target) => {
  const list = [touch];
  const init = { bubbles: true, cancelable: true };
  const lists = { touches: list, targetTouches: list, changedTouches: list };
  let e;
  try {
    e = new TouchEvent(type, { ...init, ...lists });
  } catch {
    // A browser that will not build one from a list: the grid only reads these.
    e = Object.defineProperties(new Event(type, init), Object.fromEntries(
      Object.entries(lists).map(([key, value]) => [key, { value }]),
    ));
  }
  SENT.add(e);
  target.dispatchEvent(e);
};

/**
 * @param {HTMLElement} root the grid's own container
 * @param {HTMLElement | null} scroller what scrolls it
 * @param {(card: HTMLElement | null) => void} onHold the card that was picked up, null when it is let go
 * @returns {() => void} stop listening
 */
export function holdToDrag(root, scroller, onHold) {
  let press = null;

  const forget = () => {
    if (!press) return;
    clearTimeout(press.timer);
    if (press.held) onHold(null);
    press = null;
  };

  const onStart = (e) => {
    if (SENT.has(e)) return;
    // A second finger. A card whose finger is gone without saying so is let go.
    if (press?.held && [...e.touches].some((t) => t.identifier === press.id)) { e.stopPropagation(); return; }
    forget();
    const card = e.target.closest?.('.react-grid-item');
    if (!card || e.target.closest('.um-resize-handle')) return;
    e.stopPropagation();
    if (e.touches.length > 1) return;
    const touch = e.changedTouches[0];
    const mine = { id: touch.identifier, x: touch.clientX, y: touch.clientY, last: touch, target: e.target, held: false };
    mine.timer = setTimeout(() => {
      mine.held = true;
      onHold(card);
      send('touchstart', mine.last, mine.target);
    }, HOLD_MS);
    press = mine;
  };

  const onMove = (e) => {
    if (SENT.has(e) || !press) return;
    const touch = [...e.changedTouches].find((t) => t.identifier === press.id);
    if (!touch) return;
    press.last = touch;
    if (press.held) e.preventDefault();
    else if (Math.hypot(touch.clientX - press.x, touch.clientY - press.y) > SLOP) forget();
  };

  const onEnd = (e) => {
    if (press && [...e.changedTouches].some((t) => t.identifier === press.id)) forget();
  };

  const onScroll = () => { if (press?.held) send('touchmove', press.last, press.target); };
  const noMenu = (e) => { if (press) e.preventDefault(); };

  root.addEventListener('touchstart', onStart, { capture: true, passive: true });
  root.addEventListener('contextmenu', noMenu);
  window.addEventListener('touchmove', onMove, { capture: true, passive: false });
  window.addEventListener('touchend', onEnd, true);
  window.addEventListener('touchcancel', onEnd, true);
  scroller?.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    forget();
    root.removeEventListener('touchstart', onStart, true);
    root.removeEventListener('contextmenu', noMenu);
    window.removeEventListener('touchmove', onMove, true);
    window.removeEventListener('touchend', onEnd, true);
    window.removeEventListener('touchcancel', onEnd, true);
    scroller?.removeEventListener('scroll', onScroll);
  };
}
