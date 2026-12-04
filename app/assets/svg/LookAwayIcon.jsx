/**
 * Look Away: a cartoon eye with an arrow glancing up and away. Used for the
 * eye-break reminder in the Notifications "Alert types" list.
 */

export const LookAwayIcon = ({ size = 13, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      fill={color}
      d="M3.5 13C3.5 10.8 6 9 9 9c3 0 5.5 1.8 5.5 4s-2.5 4-5.5 4-5.5-1.8-5.5-4Z"
    />
    <circle cx="9.3" cy="12.6" r="2.3" fill={color} />
    <path
      d="M13.6 7.6 16.7 4.5"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      fill="none"
    />
    <path fill={color} d="M18.4 2.8 17.7 5.5 15.7 3.5Z" />
  </svg>
);
