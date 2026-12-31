import { useLayoutEffect } from "react";

/**
 * Hide trailing children of a list that would be cut by the container's
 * bottom edge, so a taller or shorter card only ever shows whole rows.
 * Pass `enabled` false to leave the list untouched (the default size).
 * Children are measured, so rows of different heights are handled.
 */
export const useWholeRows = (listRef, enabled, deps = []) => {
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || !enabled) return undefined;
    const fit = () => {
      const kids = Array.from(el.children);
      kids.forEach((k) => { k.style.display = ""; });
      const box = el.getBoundingClientRect();
      const padBottom = Number.parseFloat(getComputedStyle(el).paddingBottom) || 0;
      const limit = box.bottom - padBottom + 0.5;
      let hide = false;
      kids.forEach((k) => {
        if (!hide && k.getBoundingClientRect().bottom > limit) hide = true;
        if (hide) k.style.display = "none";
      });
    };
    fit();
    const ro = new ResizeObserver(fit);
    // The box and every row: a row can reflow without the box changing (a
    // control appears beside its title), and that changes what fits.
    ro.observe(el);
    Array.from(el.children).forEach((k) => ro.observe(k));
    return () => {
      ro.disconnect();
      // A list that stops being fitted shows every row again.
      Array.from(el.children).forEach((k) => { k.style.display = ''; });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
};
