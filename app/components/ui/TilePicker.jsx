/**
 * TilePicker: choose one kind of thing from a small grid of tiles: an icon, a name, sometimes a short hint and an accent outline on the one
 * that is chosen.
 *
 * Props:
 *   options   - Array<{ value, label, hint?, Icon }>
 *   value     - the chosen value, or null while nothing is chosen
 *   onChange  - (value) => void; not called for the tile that is already on
 *   columns   - 3 or 2 for longer names
 *   ariaLabel - name of the group
 *   className - for a picker that is laid out differently
 */
import { Button } from './Button';
import { useRadioKeys } from './useRadioKeys';
import '../../styles/_form-parts.scss';

export function TilePicker({ options, value, onChange, ariaLabel, columns = 3, className = '' }) {
  const radio = useRadioKeys({ values: options.map((o) => o.value), value, onChange });

  return (
    <div {...radio.group} aria-label={ariaLabel} className={`um-choices ${className}`.trim()} data-columns={columns}>
      {options.map(({ value: v, label, hint, Icon }) => (
        <Button key={v} variant="bare" className="um-choice" {...radio.item(v)}>
          <span className="um-choice__icon" aria-hidden="true">
            <Icon size={14} />
          </span>
          <span className="um-choice__text">
            <span className="w-row-title">{label}</span>
            {hint ? <span className="w-row-meta">{hint}</span> : null}
          </span>
        </Button>
      ))}
    </div>
  );
}
