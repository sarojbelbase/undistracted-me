// One ResizeObserver for every outline on the page.
let observer = null;
const watched = new Map();

const tell = (entries) => {
  for (const { target, borderBoxSize, contentRect } of entries) {
    const box = borderBoxSize?.[0];
    watched.get(target)?.(
      Math.round(box?.inlineSize ?? contentRect.width),
      Math.round(box?.blockSize ?? contentRect.height),
    );
  }
};

/** Calls onSize(width, height) in whole pixels now and on every change. Returns the stop function. */
export function watchSize(el, onSize) {
  if (typeof ResizeObserver !== 'function') return () => {};
  observer ??= new ResizeObserver(tell);
  watched.set(el, onSize);
  observer.observe(el);
  return () => {
    watched.delete(el);
    observer.unobserve(el);
  };
}
