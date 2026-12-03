import { IconTile } from '../../components/ui/IconTile';
import { colorFor } from './utils';

// Solid brand tile + white initial. The PALETTE hexes in utils.js are the one
// sanctioned set of raw colors (they are brand-like and all pass AA against
// white); every other color here comes from a token.
//
// The old API took a raw pixel size. Numeric callers (32) still map to the
// "lg" tile so the expanded view and settings keep their footprint until
// task S-02 switches them to size="lg".
export const Avatar = ({ sub, size = 'md' }) => {
  const tileSize = size === 'lg' || Number(size) >= 32 ? 'lg' : size;
  return (
    <IconTile size={tileSize} tone="solid" color={colorFor(sub)}>
      {sub.name.trim().charAt(0).toUpperCase()}
    </IconTile>
  );
};
