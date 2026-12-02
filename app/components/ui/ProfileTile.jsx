/**
 * ProfileTile (atom): the one visual that stands for a profile, everywhere.
 *
 * A rounded tile holding the profile's icon, washed in the profile colour. It
 * replaces three different stand-ins that grew up independently: the 8px dot in
 * ProfileChip, the 10px dot in the switcher rows and the 12px ColorDot in the
 * Profiles settings list. One atom means the colour reads the same in the dock,
 * the switcher, the settings list, the Studio and the Quick Tour.
 *
 * It is purely presentational and aria-hidden: the name always sits beside it as
 * text, so the tile never carries meaning alone (colour is not the only cue).
 *
 * Props:
 *   icon    – profile icon name (see PROFILE_ICON_MAP)
 *   hex     – resolved colour for the current mode (use useProfileHex)
 *   size    – "sm" 22px (dock) | "md" 28px (rows) | "lg" 40px (switcher header, tour)
 *   active  – stronger wash and a full ring (the current profile)
 *   locked  – small lock badge (strict mode)
 *
 * Styling lives in app/styles/_v5-polish.scss (.um-tile); the ring width follows
 * --card-border-width, so Comic's heavier outline carries over without a branch.
 */
import { LockFill } from 'react-bootstrap-icons';
import { ProfileIcon } from '../settings/profileVisuals';

const SIZES = {
  sm: { box: 22, glyph: 12, lock: 7 },
  md: { box: 28, glyph: 14, lock: 8 },
  lg: { box: 40, glyph: 19, lock: 10 },
};

export function ProfileTile({ icon, hex, size = 'md', active = false, locked = false, className = '' }) {
  const s = SIZES[size] ?? SIZES.md;
  const cls = ['um-tile', active && 'is-active', className].filter(Boolean).join(' ');

  return (
    <span
      aria-hidden="true"
      className={cls}
      style={{ '--tile': hex, width: s.box, height: s.box }}
    >
      <ProfileIcon name={icon} size={s.glyph} color="var(--tile)" />
      {locked ? (
        <span className="um-tile__lock">
          <LockFill size={s.lock} />
        </span>
      ) : null}
    </span>
  );
}
