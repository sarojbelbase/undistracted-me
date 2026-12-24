/** A pleated, half-moon momo in one line weight, for the support dialog. */
export const MomoMark = ({ size = 20, color = 'var(--w-accent-fg)' }) => (
  <svg
    width={size}
    height={(size * 5) / 6}
    viewBox="0 0 48 40"
    fill="none"
    stroke={color}
    strokeWidth="3.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 31C3 12 13 8 24 8s21 4 21 23c-6 3-36 3-42 0z" />
    <path d="M24 8v13M16.5 10.5l2.5 12M31.5 10.5L29 22.5M10 15l5 9M38 15l-5 9" />
  </svg>
);
