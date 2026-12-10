/**
 * Canonical hook location: app/hooks/useDevicePixelRatio.js
 *
 * Returns the current `window.devicePixelRatio` (OS display scaling × browser
 * zoom) and keeps it fresh when the page is dragged between monitors of
 * different scaling, or the browser zoom changes. Pair with `setupHiDpiCanvas`
 * so any future canvas backing store re-sizes to stay sharp instead of blurry.
 * See .docs/dpi-scaling.md.
 */
import { useEffect, useState } from "react";
import { getDevicePixelRatio } from "../utilities/canvas";

export const useDevicePixelRatio = () => {
  const [dpr, setDpr] = useState(getDevicePixelRatio);

  useEffect(() => {
    const read = () => setDpr(getDevicePixelRatio());

    // `(resolution: Ndppx)` flips its match state when the actual DPR crosses
    // N, which is how we detect a move between monitors of different scaling.
    // Re-arm the query for the current value so the next crossing is caught.
    const q = Math.round(dpr * 1000) / 1000;
    const mql =
      globalThis.window?.matchMedia?.(`(resolution: ${q}dppx)`) ?? null;
    mql?.addEventListener?.("change", read);

    // Safety net: a window resize also fires on a monitor change (and on zoom
    // in browsers where that changes DPR). setDpr with an unchanged value is a
    // no-op re-render, so this is cheap.
    globalThis.window?.addEventListener?.("resize", read);

    return () => {
      mql?.removeEventListener?.("change", read);
      globalThis.window?.removeEventListener?.("resize", read);
    };
  }, [dpr]);

  return dpr;
};
