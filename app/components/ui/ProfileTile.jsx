/**
 * ProfileTile (atom): the one visual that stands for a profile, everywhere.
 *
 * A rounded tile holding the profile's icon, washed in the profile colour: the
 * same in the dock, the switcher, the settings list and the dialogs.
 *
 * It is purely presentational and aria-hidden: the name always sits beside it as
 * text, so the tile never carries meaning alone (colour is not the only cue).
 *
 * Props:
 *   icon    – profile icon name (see PROFILE_ICON_MAP)
 *   hex     – resolved colour for the current mode (use useProfileHex)
 *   size    – "sm" 22px (dock) | "md" 28px (rows) | "lg" 40px (switcher header, tour)
 *   active  – stronger wash and a full ring (the current profile)
 *
 * Styling lives in app/styles/_v5-polish.scss (.um-tile); the ring width follows
 * --card-border-width, so Comic's heavier outline carries over without a branch.
 */
import { ProfileIcon } from '../settings/profileVisuals';

const SIZES = {
  sm: { box: 22, glyph: 12 },
  md: { box: 28, glyph: 14 },
  lg: { box: 40, glyph: 19 },
};

export function ProfileTile({ icon, hex, size = 'md', active = false, className = '' }) {
  const s = SIZES[size] ?? SIZES.md;
  const cls = ['um-tile', active && 'is-active', className].filter(Boolean).join(' ');

  return (
    <span
      aria-hidden="true"
      className={cls}
      style={{ '--tile': hex, width: s.box, height: s.box }}
    >
      <ProfileIcon name={icon} size={s.glyph} color="var(--tile)" />
    </span>
  );
}
