/** Filled bullseye/target (knocked-out center ring plus a center dot). */
export const BullseyeFillIcon = ({ size = 14, color = 'currentColor', className = '', ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill={color} className={className} aria-hidden="true" {...rest}>
    <path fillRule="evenodd" d="M8 1a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" />
    <circle cx="8" cy="8" r="1.5" />
  </svg>
);
