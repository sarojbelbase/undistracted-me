import { memo, useLayoutEffect, useRef } from 'react';
import { box } from './pen';
import { watchSize } from './watchSize';

// A card's line is a little heavier than the default nib. The inset moves it in
// so the whole nib stays inside the card.
const PEN = { width: 2.5, inset: 1.2 };

/**
 * The pen line around a paper card. It lies over the card and takes no room.
 * The same `seed` always gives the same line, and the line is drawn again only
 * when the card has a new size: the path is written straight to the element, so
 * a render of the card never touches it.
 */
export const PenOutline = memo(({ seed }) => {
  const svg = useRef(null);
  const path = useRef(null);

  useLayoutEffect(() => {
    let drawn = '';
    return watchSize(svg.current, (width, height) => {
      const size = `${width}x${height}`;
      if (size === drawn || width < 24 || height < 24) return;
      drawn = size;
      path.current.setAttribute('d', box(width, height, seed, PEN));
    });
  }, [seed]);

  return (
    <svg ref={svg} className="um-pen" aria-hidden="true">
      <path ref={path} transform="scale(.1)" />
    </svg>
  );
});
PenOutline.displayName = 'PenOutline';
