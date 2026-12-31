import { useState, useRef } from 'react';
import { Popup } from './Popup';

/**
 * Drop-in <button> replacement that shows a styled Popup tooltip on hover
 * instead of the browser-native `title` tooltip.
 *
 * Usage:
 *   <TooltipBtn tooltip="My label" className="..." onClick={...}>
 *     children
 *   </TooltipBtn>
 *
 * All standard button props are forwarded. Existing onMouseEnter/onMouseLeave
 * handlers are composed: not replaced.
 */
export const TooltipBtn = ({ tooltip, children, onMouseEnter, onMouseLeave, onPointerDown, onPointerMove, ...rest }) => {
  const ref = useRef(null);
  // A tap is followed by a made-up mouse that never leaves: the tip would stay.
  const tapped = useRef(false);
  const [anchor, setAnchor] = useState(null);

  // Forward tooltip string as aria-label when no explicit aria-label is passed,
  // so screen readers announce the button purpose even without hover.
  const ariaLabel = rest['aria-label'] ?? (typeof tooltip === 'string' ? tooltip : undefined);

  return (
    <>
      <button
        type="button"
        ref={ref}
        aria-label={ariaLabel}
        onPointerDown={(e) => {
          tapped.current = e.pointerType === 'touch';
          onPointerDown?.(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'touch') tapped.current = false;
          onPointerMove?.(e);
        }}
        onMouseEnter={(e) => {
          if (!tapped.current) setAnchor(ref.current?.getBoundingClientRect() ?? null);
          onMouseEnter?.(e);
        }}
        onMouseLeave={(e) => {
          setAnchor(null);
          onMouseLeave?.(e);
        }}
        onFocus={(e) => {
          // For the keyboard only: a dialog that opens with focus here says nothing.
          if (e.currentTarget.matches(':focus-visible')) setAnchor(ref.current?.getBoundingClientRect() ?? null);
        }}
        onBlur={() => setAnchor(null)}
        {...rest}
      >
        {children}
      </button>
      {tooltip && anchor && (
        <Popup anchor={anchor} preferAbove className="px-2.5 py-1">
          <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--w-ink-2)', whiteSpace: 'nowrap' }}>
            {tooltip}
          </span>
        </Popup>
      )}
    </>
  );
};
