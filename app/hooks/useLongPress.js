// A finger that rests on something opens what a right click opens. Android sends
// `contextmenu` for that, iPhone Safari does not. A mouse and a pen never start
// the timer: their menu comes by `contextmenu`, as before.

import { useEffect, useRef, useState } from 'react';

const HOLD_MS = 500;
const SLOP = 10;
// How long after the finger lifts its click and late contextmenu can still come.
const AFTER_MS = 700;

const pressControl = () => {
  let press = null; // a finger that is down and has not opened anything yet
  let opened = false; // this press opened the menu
  let holdTimer;
  let afterTimer;

  const swallow = (e) => {
    e.preventDefault();
    e.stopPropagation();
    release();
  };

  const cancel = () => {
    clearTimeout(holdTimer);
    if (!press) return;
    press = null;
    window.removeEventListener('scroll', cancel, true);
  };

  /** The next press, or its click, is nothing to do with the last one. */
  function release() {
    clearTimeout(afterTimer);
    opened = false;
    window.removeEventListener('click', swallow, true);
    window.removeEventListener('pointerdown', release, true);
  }

  const markOpened = () => {
    cancel();
    opened = true;
    window.addEventListener('click', swallow, true);
    // The click a lift sends comes with no press of its own: a new press is a tap.
    window.addEventListener('pointerdown', release, true);
  };

  const lift = () => {
    cancel();
    if (opened) afterTimer = setTimeout(release, AFTER_MS);
  };

  const destroy = () => {
    cancel();
    release();
  };

  const handlersFor = (open) => ({
    onPointerDown: (e) => {
      const second = !!press && e.isPrimary === false;
      cancel();
      release();
      if (second || e.pointerType !== 'touch' || e.isPrimary === false) return;
      const at = {
        currentTarget: e.currentTarget,
        clientX: e.clientX,
        clientY: e.clientY,
        preventDefault: () => {},
        stopPropagation: () => {},
      };
      press = at;
      window.addEventListener('scroll', cancel, true);
      holdTimer = setTimeout(() => {
        markOpened();
        open(at);
      }, HOLD_MS);
    },
    onPointerMove: (e) => {
      if (press && Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) > SLOP) cancel();
    },
    onPointerUp: lift,
    onPointerCancel: lift,
    onContextMenu: (e) => {
      if (opened) { e.preventDefault(); return; }
      if (press) markOpened();
      open(e);
    },
  });

  return { handlersFor, destroy };
};

/**
 * @param {(e: object) => void} open the `onContextMenu` handler; a long press
 *   calls it with where the finger is
 * @returns {object} handlers for the element, all five of them
 */
export function useLongPress(open) {
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; });
  const [control] = useState(pressControl);
  useEffect(() => control.destroy, [control]);
  const [handlers] = useState(() => control.handlersFor((e) => openRef.current(e)));
  return handlers;
}
