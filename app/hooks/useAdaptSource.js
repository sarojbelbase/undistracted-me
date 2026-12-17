import { useEffect } from 'react';
import { setAdaptSource } from '../utilities/adaptSampler';

/** Feeds the current canvas background to the Adapt sampler (adapt style only). */
export function useAdaptSource(enabled, { bgType, bgUrl, bgColor }, isDark) {
  useEffect(() => {
    if (!enabled) return undefined;
    return setAdaptSource({ bgType, bgUrl, bgColor, isDark });
  }, [enabled, bgType, bgUrl, bgColor, isDark]);
}
