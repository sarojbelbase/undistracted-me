import React from "react";

/**
 * Button: the shared button. Replaces the inline `primaryBtn` /
 * `secondaryBtn` objects and the `.pocket-action-btn` class, and is the only
 * place a raw <button> is written.
 *
 * Variants:
 *   primary   – solid accent fill
 *   soft      – tinted accent chip; fills accent on hover
 *   secondary – outlined (panel surface + card border)
 *   ghost     – text only, transparent
 *   danger    – red outline, red text
 *   bare      – no base styles: the caller's className / style own the whole
 *               look (rows, tiles, rail items, widget-specific pills). Still
 *               gets `type="button"`, ref forwarding and shared behaviour.
 *
 * Text never wraps (`white-space: nowrap`); on coarse pointers it enforces a
 * 44px min touch height (via CSS). Focus ring is the global accent outline.
 *
 * Props:
 *   variant – "primary" | "secondary" | "ghost" | "danger" | "bare" (default "secondary")
 *   size    – "md" | "sm" (default "md"; ignored by "bare")
 *   ...rest – forwarded to <button> (onClick, disabled, style, ref, …)
 */
export const Button = React.forwardRef(function Button(
  { variant = "secondary", size = "md", className = "", children, ...rest },
  ref,
) {
  const base = variant === "bare" ? "" : `um-btn um-btn--${variant} um-btn--${size} `;
  return (
    <button ref={ref} type="button" className={`${base}${className}`.trim()} {...rest}>
      {children}
    </button>
  );
});
