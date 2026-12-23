/**
 * TilePicker: choose one kind of thing from a small grid of tiles.
 *
 * Used for what starts a routine and for what it does, so both look and work
 * the same: an icon, a name, sometimes a short hint and one accent outline on
 * the chosen tile.
 *
 * Props:
 *   options   - Array<{ value, label, hint?, Icon }>
 *   value     - the chosen value, or null while nothing is chosen
 *   onChange  - (value) => void; not called for the tile that is already on
 *   ariaLabel - name of the group
 */
import { Button } from '../../ui/Button';
import { useRadioKeys } from './useRadioKeys';

export function TilePicker({ options, value, onChange, ariaLabel }) {
  const radio = useRadioKeys({ values: options.map((o) => o.value), value, onChange });

  return (
    <div {...radio.group} aria-label={ariaLabel} className="rt-tiles">
      {options.map(({ value: v, label, hint, Icon }) => (
        <Button key={v} variant="bare" className="settings-preset rt-tile" {...radio.item(v)}>
          <span className="rt-tile__icon" aria-hidden="true">
            <Icon size={14} />
          </span>
          <span className="settings-preset__text">
            <span className="w-row-title">{label}</span>
            {hint ? <span className="w-row-meta">{hint}</span> : null}
          </span>
        </Button>
      ))}
    </div>
  );
}
