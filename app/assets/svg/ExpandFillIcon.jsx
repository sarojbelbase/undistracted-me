/**
 * Filled "open the full view" glyph (two arrowheads on opposite corners).
 *
 * @since 5.1.0
 */
export const ExpandFillIcon = ({ size = 14, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill={color} aria-hidden="true">
    <path d="M9 2h5v5l-1.8-1.8-2.6 2.6-1.4-1.4 2.6-2.6zM7 14H2V9l1.8 1.8 2.6-2.6 1.4 1.4-2.6 2.6z" />
  </svg>
);
