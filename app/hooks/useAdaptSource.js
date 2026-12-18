import { useEffect } from 'react';
import { setAdaptSource, refreshAdapt } from '../utilities/adaptSampler';
import { ACCENT_COLORS } from '../constants/accents';
import { hexToRgb } from '../utilities/adaptColor';

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/**
 * Representative colour of a flat background (orb / solid mesh): the page base
 * tinted by the orb or accent colour, about as much as the gradients tint it.
 */
function flatRgb(bgType, bgOrbRgb, accent, isDark) {
  const def = ACCENT_COLORS.find((a) => a.name === accent) || ACCENT_COLORS[0];
  const accentRgb = hexToRgb(isDark ? def.darkHex : def.hex) || [128, 128, 128];
  if (bgType === 'orb') {
    const orb = bgOrbRgb ? bgOrbRgb.split(',').map(Number) : accentRgb;
    return mix(isDark ? [6, 6, 8] : [235, 235, 235], orb, 0.22);
  }
  return mix(isDark ? [18, 19, 26] : [232, 234, 240], accentRgb, 0.2);
}

/** Feeds the current canvas background to the Adapt sampler (adapt style only). */
export function useAdaptSource(enabled, { bgType, bgUrl, bgColor, bgOrbRgb }, isDark, accent) {
  useEffect(() => {
    if (!enabled) return undefined;
    return setAdaptSource({
      bgType,
      bgUrl,
      bgColor,
      bgRgb: flatRgb(bgType, bgOrbRgb, accent, isDark),
      isDark,
    });
  }, [enabled, bgType, bgUrl, bgColor, bgOrbRgb, isDark, accent]);

  // Accent changes re-solve the per-widget accent without re-reading pixels.
  useEffect(() => {
    if (enabled) refreshAdapt();
  }, [enabled, accent]);
}
