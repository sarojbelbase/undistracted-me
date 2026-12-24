/**
 * The palettes of the Solid widget style, on the shared TilePicker: one tile per
 * palette, its name and a swatch that shows its dark and light tone with the
 * accent between them.
 *
 * Props:
 *   value     palette id
 *   onChange  (id) => void
 */
import { TilePicker } from '../ui/TilePicker';
import { PALETTES } from '../../theme/palettes';
import { appearance } from './copy/appearance';

// TilePicker draws an Icon component per tile: these draw the palette instead
// of a glyph. Built once per palette, so a render makes no new components.
const swatch = (p) => {
  function PaletteSwatch() {
    return (
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
        <path d="M11 1a10 10 0 0 0 0 20z" fill={p.dark.ground} />
        <path d="M11 1a10 10 0 0 1 0 20z" fill={p.light.ground} />
        <circle cx="11" cy="11" r="10" fill="none" stroke={p.dark.border} strokeWidth="1" />
        <circle cx="11" cy="11" r="4" fill={p.dark.accent} />
      </svg>
    );
  }
  return PaletteSwatch;
};

const OPTIONS = PALETTES.map((p) => ({ value: p.id, label: p.name, Icon: swatch(p) }));

export const PalettePicker = ({ value, onChange }) => (
  <TilePicker
    ariaLabel={appearance.text.palette}
    options={OPTIONS}
    value={value}
    onChange={onChange}
  />
);
