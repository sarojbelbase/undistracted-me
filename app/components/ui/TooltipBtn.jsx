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
export const TooltipBtn = ({ tooltip, children, onMouseEnter, onMouseLeave, ...rest }) => {
  const ref = useRef(null);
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
        onMouseEnter={(e) => {
          setAnchor(ref.current?.getBoundingClientRect() ?? null);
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
