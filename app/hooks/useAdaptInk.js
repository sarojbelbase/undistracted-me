import { useEffect } from 'react';
import { subscribeAdapt, statsAt } from '../utilities/adaptSampler';
import { solveInk, solveAccent, hexToRgb } from '../utilities/adaptColor';

const rgbStr = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const VARS = [
  '--w-ink-1', '--w-ink-2', '--w-ink-3', '--w-ink-4', '--w-ink-5', '--w-ink-6',
  '--w-surface', '--w-surface-2', '--w-surface-3', '--w-border', '--w-divider',
  '--w-accent', '--w-accent-rgb', '--w-accent-fg', '--card-texture', '--card-texture-size', '--card-shadow',
  '--adapt-halo',
];

const rootAccent = (polarity) => {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue(polarity === 'light' ? '--w-accent-on-dark' : '--w-accent-on-light');
  return hexToRgb(v) || [128, 128, 128];
};

function scrimProps(ink) {
  if (ink.scrim <= 0.02) {
    return { '--card-texture': 'none', '--card-texture-size': 'auto', '--card-shadow': 'none' };
  }
  const c = rgba(ink.scrimRgb, (0.38 * ink.scrim).toFixed(3));
  return {
    '--card-texture': `linear-gradient(${c}, ${c})`,
    '--card-texture-size': '100% 100%',
    '--card-shadow': `0 0 44px 6px ${c}`,
  };
}

/** All Adapt tokens for one card, as a property map. */
function tokensFor(stats, prevPolarity) {
  const ink = solveInk(stats, prevPolarity);
  const base = ink.inks[0];
  const accent = solveAccent(rootAccent(ink.polarity), stats, ink.polarity);
  return {
    polarity: ink.polarity,
    props: {
      '--w-ink-1': rgbStr(ink.inks[0]),
      '--w-ink-2': rgbStr(ink.inks[1]),
      '--w-ink-3': rgbStr(ink.inks[2]),
      '--w-ink-4': rgbStr(ink.inks[3]),
      '--w-ink-5': rgbStr(ink.inks[4]),
      '--w-ink-6': rgbStr(ink.inks[5]),
      // Surfaces and lines are the ink itself at low alpha, so chips and
      // dividers carry the same tint as the text.
      '--w-surface': rgba(base, 0.08),
      '--w-surface-2': rgba(base, 0.12),
      '--w-surface-3': rgba(base, 0.17),
      '--w-border': rgba(base, 0.2),
      '--w-divider': rgba(base, 0.2),
      '--w-accent': rgbStr(accent.rgb),
      '--w-accent-rgb': accent.rgb.join(','),
      '--w-accent-fg': rgbStr(accent.fg),
      // Scrim: a wash tinted from the backdrop, raised only as far as the
      // primary ink falls short on this spot. A flat fill inside the card plus
      // a wide soft glow outside it, so it reads as a feathered patch, not a box.
      // Rides the card's texture and shadow slots (both are empty in Adapt).
      ...scrimProps(ink),
      '--adapt-halo': ink.halo.toFixed(2),
    },
  };
}

/**
 * Adapt widget style: solves tinted, contrast-checked ink for the backdrop
 * behind `ref`'s element and writes it as CSS custom properties on that
 * element. Writes go straight to the DOM (no React state, no re-render).
 *
 * Re-solves only on: source change, element resize, window resize and the end
 * of a grid move (transform transitionend). Never per frame.
 */
export function useAdaptInk(ref, enabled) {
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return undefined;
    let raf = 0;
    let last = '';
    const solve = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // data-adapt-tone names the backdrop: 'dark' backdrop = 'light' ink.
        const tone = el.dataset.adaptTone;
        const prev = tone === 'dark' ? 'light' : tone === 'light' ? 'dark' : undefined;
        const { polarity, props } = tokensFor(statsAt(el.getBoundingClientRect()), prev);
        const sig = polarity + Object.values(props).join('|');
        if (sig === last) return;
        last = sig;
        el.dataset.adaptTone = polarity === 'light' ? 'dark' : 'light';
        for (const k in props) el.style.setProperty(k, props[k]);
      });
    };
    solve();
    const off = subscribeAdapt(solve);
    const ro = new ResizeObserver(solve);
    ro.observe(el);
    const item = el.closest('.react-grid-item');
    const onEnd = (e) => {
      if (e.propertyName === 'transform') solve();
    };
    item?.addEventListener('transitionend', onEnd);
    window.addEventListener('resize', solve);
    return () => {
      cancelAnimationFrame(raf);
      off();
      ro.disconnect();
      item?.removeEventListener('transitionend', onEnd);
      window.removeEventListener('resize', solve);
      VARS.forEach((k) => el.style.removeProperty(k));
      delete el.dataset.adaptTone;
    };
  }, [ref, enabled]);
}
