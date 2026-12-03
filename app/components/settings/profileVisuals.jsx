/**
 * Shared profile visuals: the colour and icon mapping plus the small
 * presentational helpers used by both the Profiles list and the Profile Studio.
 *
 * Extracted from `app/components/settings/Profiles.jsx` so the list and the
 * Studio share one source of truth for profile colour and icon rendering. The
 * profiles list still owns its own dialogs (create/rename); only these
 * stateless visual helpers moved.
 *
 * @since 4.11.0
 */

import {
  BriefcaseFill,
  BookFill,
  PersonFill,
  Search,
  MoonFill,
  HeartFill,
  StarFill,
  HouseFill,
  MusicNoteBeamed,
  Controller,
} from 'react-bootstrap-icons';
import { ACCENT_COLORS } from '../../theme';

/** Profile icon name → react-bootstrap-icons glyph. */
export const PROFILE_ICON_MAP = {
  briefcase: BriefcaseFill,
  book: BookFill,
  person: PersonFill,
  search: Search,
  moon: MoonFill,
  heart: HeartFill,
  star: StarFill,
  home: HouseFill,
  music: MusicNoteBeamed,
  gamepad: Controller,
};

/** Accent colour name → accent def (for the per-mode hex lookup). */
const ACCENT_BY_NAME = Object.fromEntries(ACCENT_COLORS.map((c) => [c.name, c]));

/**
 * Resolve a profile accent name to the hex tone for the current mode.
 * Light mode uses `hex`; dark mode uses the luminous `darkHex` variant,
 * falling back to `hex` when a dark tone is absent. Same resolution the
 * `--w-accent` accent swatches use.
 *
 * @param {string} name   Accent name from `ACCENT_COLORS`.
 * @param {boolean} isDark True when the effective canvas mode is dark.
 * @returns {string} Resolved hex colour (with leading `#`).
 */
export const colorHex = (name, isDark) => {
  const c = ACCENT_BY_NAME[name] || ACCENT_COLORS[0];
  return isDark ? (c.darkHex ?? c.hex) : c.hex;
};

/** Render a profile icon glyph, falling back to the person glyph. */
export const ProfileIcon = ({ name, size = 14, color = 'var(--w-ink-1)' }) => {
  const Glyph = PROFILE_ICON_MAP[name] || PersonFill;
  return <Glyph size={size} color={color} aria-hidden="true" />;
};

/** Small uppercase section caption, matching General and Appearance. */
export const SectionLabel = ({ children }) => (
  <p
    style={{
      fontSize: 10,
      fontWeight: 700,
      letterSpacing: '0.09em',
      textTransform: 'uppercase',
      color: 'var(--w-ink-3)',
      marginBottom: 8,
    }}
  >
    {children}
  </p>
);

/** A 12px colour dot for a profile, tinted for the current mode. */
export const ColorDot = ({ color, isDark }) => (
  <span
    aria-hidden="true"
    style={{
      width: 12,
      height: 12,
      borderRadius: '50%',
      flexShrink: 0,
      background: colorHex(color, isDark),
    }}
  />
);
