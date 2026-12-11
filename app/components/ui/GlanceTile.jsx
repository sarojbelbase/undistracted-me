import React from 'react';

/**
 * GlanceTile: the shared 1x1 face (and 2x1 strip with `row`) for a widget.
 * One headline value, a short label and an optional sub line. With `onClick`
 * the whole tile is a button (usually "open the full view").
 *
 * Props:
 *   value     - headline (number or short string)
 *   label     - what the value counts ("tasks", "days")
 *   sub       - optional one-line detail, truncated
 *   icon      - optional leading icon node
 *   row       - horizontal layout for strips
 *   onClick   - () => void; renders a button
 *   ariaLabel - accessible name for the button form
 *   tone      - 'accent' tints the value
 *   wrapSub   - let the sub line wrap to two lines in a strip
 *   phrase    - value is words, not a number: smaller, wraps to two lines
 */

// Plain text of a node (a string or a span wrapping one), so a strip can be
// sized around the words it has to show.
const textOf = (node) => {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return textOf(node.props?.children);
};
const longestWord = (text) => text.split(/\s+/).reduce((max, word) => Math.max(max, word.length), 0);

export const GlanceTile = ({ value, label, sub, icon, row = false, onClick, ariaLabel, tone, phrase = false, wrapSub = false }) => {
  const chars = typeof value === 'string' || typeof value === 'number' ? String(value).length : 3;
  const Tag = onClick ? 'button' : 'div';
  // Strips keep room for the longest word of the label and of the sub line, so
  // a narrow card shrinks the number instead of cutting the words.
  const words = row
    ? { '--lw': Math.min(longestWord(textOf(label)), 10), '--sw': Math.min(longestWord(textOf(sub)), 9) }
    : undefined;
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      aria-label={onClick ? ariaLabel : undefined}
      onClick={onClick}
      onMouseDown={onClick ? (e) => e.stopPropagation() : undefined}
      className={`um-glance${row ? ' um-glance--row' : ''}${icon ? ' um-glance--icon' : ''}${wrapSub ? ' um-glance--wrapsub' : ''}`}
      style={words}
    >
      {icon && <span className="um-glance__icon" aria-hidden="true">{icon}</span>}
      <span
        className={`um-glance__value${phrase ? ' um-glance__value--phrase' : ''}`}
        style={{ '--chars': Math.max(chars, 2), ...(tone === 'accent' ? { color: 'var(--w-accent)' } : null) }}
      >
        {value}
      </span>
      <span className="um-glance__text">
        {label && <span className="um-glance__label">{label}</span>}
        {sub && <span className="um-glance__sub">{sub}</span>}
      </span>
    </Tag>
  );
};
