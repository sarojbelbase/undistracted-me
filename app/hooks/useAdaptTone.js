import { useEffect, useState } from 'react';
import { subscribeAdapt, lumAt, toneFor } from '../utilities/adaptSampler';

/**
 * Adapt widget style: 'dark' | 'light' tone of the background directly behind
 * `ref`'s element, or undefined when disabled (any other card style: zero cost).
 *
 * Re-measures only on: source change, element resize, window resize and the end
 * of a grid move (transform transitionend). Never per frame.
 */
export function useAdaptTone(ref, enabled) {
  const [tone, setTone] = useState(undefined);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) {
      setTone(undefined);
      return undefined;
    }
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = lumAt(el.getBoundingClientRect());
        setTone((prev) => {
          const t = toneFor(next, prev);
          return t === prev ? prev : t;
        });
      });
    };
    measure();
    const off = subscribeAdapt(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const item = el.closest('.react-grid-item');
    const onEnd = (e) => {
      if (e.propertyName === 'transform') measure();
    };
    item?.addEventListener('transitionend', onEnd);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      off();
      ro.disconnect();
      item?.removeEventListener('transitionend', onEnd);
      window.removeEventListener('resize', measure);
    };
  }, [ref, enabled]);

  return tone;
}
