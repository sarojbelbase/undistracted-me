import React from 'react';

/**
 * Checkbox: the native checkbox, accent-coloured. For list selection (feed
 * import, flow steps). For a task's completion circle use `TaskCheck`; for an
 * on/off setting use `Toggle`.
 *
 * Props:
 *   checked, onChange, disabled – as on <input type="checkbox">
 *   size      – pixel width/height (default 13)
 *   className – extra classes
 *   style     – extra inline styles
 *   ...rest   – forwarded (aria-label, …)
 */
export const Checkbox = React.forwardRef(function Checkbox(
  { size = 13, style, disabled, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      type="checkbox"
      disabled={disabled}
      style={{
        width: size,
        height: size,
        accentColor: 'var(--w-accent)',
        flexShrink: 0,
        cursor: disabled ? 'default' : 'pointer',
        ...style,
      }}
      {...rest}
    />
  );
});
