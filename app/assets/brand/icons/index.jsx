/**
 * Brand icons: single source of truth for all third-party service logos.
 *
 * Each component accepts an optional `size` prop (default 18).
 * Import from here everywhere: never inline brand SVGs in component files.
 *
 * Google and Spotify use the dooicons glyphs (currentColor, cartoon style) so
 * they inherit the surrounding text colour instead of carrying their own
 * brand palette. See tools/dooicons/icon-picker.html for the full migration.
 *
 * Usage:
 *   import { GoogleIcon, SpotifyIcon } from '../../assets/brand/icons';
 */


// ─── Google ───────────────────────────────────────────────────────────────────
// dooicons `google` (stroke variant; dooicons has no solid Google glyph).

export const GoogleIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.6"
      fill="none"
      d="M18.054 4.518A9.4 9.4 0 0 0 12.69 2.85c-5.147 0-9.44 3.931-9.44 9.15 0 5.053 4.183 9.1 9.44 9.1 5.364 0 8.807-4.126 8.546-9.1H12.69"
    />
  </svg>
);

// ─── Spotify ──────────────────────────────────────────────────────────────────
// dooicons `spotify` (solid variant).

export const SpotifyIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
    <path
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
      d="M1.85 12C1.85 6.394 6.394 1.85 12 1.85S22.15 6.394 22.15 12 17.606 22.15 12 22.15 1.85 17.606 1.85 12Zm9.102-3.9c-1.44 0-2.838.18-4.173.52a.9.9 0 0 0 .443 1.744 15 15 0 0 1 3.73-.464c2.203 0 4.294.471 6.18 1.318a.9.9 0 0 0 .737-1.642A16.8 16.8 0 0 0 10.952 8.1Zm0 3c-1.277 0-2.514.172-3.69.495a.9.9 0 1 0 .477 1.736 12 12 0 0 1 3.212-.431c1.757 0 3.424.374 4.928 1.045a.9.9 0 1 0 .734-1.643 13.85 13.85 0 0 0-5.661-1.202Zm0 3c-1.119 0-2.2.169-3.217.483a.9.9 0 1 0 .53 1.72 9.1 9.1 0 0 1 2.686-.403c1.331 0 2.592.285 3.73.796a.9.9 0 0 0 .738-1.641 10.9 10.9 0 0 0-4.468-.955Z"
    />
  </svg>
);
