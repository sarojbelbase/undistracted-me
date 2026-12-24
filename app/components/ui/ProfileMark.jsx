/**
 * ProfileMark (atom): the one visual that stands for a profile, everywhere.
 *
 * The profile's icon in its colour with nothing around it: the same in the dock,
 * the switcher, the settings list and the dialogs. The icon `picture` is the
 * picture of the profile's Google account, or the person while there is none.
 *
 * It is purely presentational and aria-hidden: the name always sits beside it as
 * text, so the mark never carries meaning alone (colour is not the only cue).
 *
 * Props:
 *   icon    - profile icon name (see PROFILE_ICONS)
 *   hex     - resolved colour for the current mode (use useProfileHex)
 *   picture - URL of the account's picture, or null
 *   size    - "sm" 16px (dock) | "md" 20px (rows) | "lg" 32px (dialogs, veil)
 *
 * Styling lives in app/styles/_v5-polish.scss (.um-profile-mark).
 */
import { useState } from 'react';
import { useOnline } from '../../hooks/useOnline';
import { ProfileIcon } from '../settings/profileVisuals';

const SIZES = { sm: 16, md: 20, lg: 32 };

/** Mounted afresh for each address, so a new one is tried again. */
function Picture({ src, fallback }) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback;
  return (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      loading="eager"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

export function ProfileMark({ icon, hex, picture = null, size = 'md', className = '' }) {
  const online = useOnline();
  const px = SIZES[size] ?? SIZES.md;
  const glyph = <ProfileIcon name={icon} size={px} color="currentColor" />;

  return (
    <span
      aria-hidden="true"
      className={`um-profile-mark ${className}`.trim()}
      style={{ color: hex, width: px, height: px }}
    >
      {icon === 'picture' && picture && online
        ? <Picture key={picture} src={picture} fallback={glyph} />
        : glyph}
    </span>
  );
}
