/**
 * ColorSwatches: one row of round swatches of which one is chosen. The accent,
 * the highlight of the Retro style and the color of one Retro widget use it.
 *
 * Props:
 *   ariaLabel  name of the group
 *   colors     [{ id, name, hex, ink }], ink is the tick on it. Without a hex it is
 *              the automatic one, drawn as an A
 *   value      the chosen id
 *   onChange   (id) => void
 */
import { CheckLg } from '../../icons';
import { TooltipBtn } from './TooltipBtn';
import { useRadioKeys } from './useRadioKeys';

export function ColorSwatches({ ariaLabel, colors, value, onChange }) {
  const radio = useRadioKeys({ values: colors.map((c) => c.id), value, onChange });
  return (
    <div {...radio.group} aria-label={ariaLabel} className="um-swatches">
      {colors.map(({ id, name, hex, ink }) => (
        <TooltipBtn
          key={id}
          tooltip={name}
          aria-label={name}
          className="um-swatch"
          data-auto={hex ? undefined : ''}
          style={hex ? { backgroundColor: hex } : undefined}
          {...radio.item(id)}
        >
          {hex ? value === id && <CheckLg size={12} style={{ color: ink }} /> : 'A'}
        </TooltipBtn>
      ))}
    </div>
  );
}
