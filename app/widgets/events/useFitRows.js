import { useLayoutEffect } from 'react';

/**
 * Show only the whole rows that fit inside `ref`'s box: children that would
 * be cut off are hidden. The first row always stays, so a list with something
 * in it never looks empty. Re-measures on resize and whenever `dep` changes.
 */
export const useFitRows = (ref, dep, onCount, enabled = true) => {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return undefined;
    const fit = () => {
      const kids = Array.from(el.children);
      kids.forEach((k) => { k.style.display = ''; });
      const limit = el.clientHeight + 0.5;
      let hide = false;
      let shown = 0;
      kids.forEach((k, i) => {
        if (i > 0 && (hide || k.offsetTop + k.offsetHeight > limit)) {
          hide = true;
          k.style.display = 'none';
        } else shown += 1;
      });
      if (onCount) onCount(shown);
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
  }, [ref, dep, enabled]);
};
