/**
 * ItemToggle: the part of an editor row that opens its fields.
 *
 * A routine's actions and a flow's steps are both rows that open in place, so
 * they share it: a tile, the name over one line about it, then a chevron. The
 * handle, the remove button and the open fields belong to the list around it.
 *
 * Props:
 *   icon     - icon component for the tile
 *   name     - string
 *   detail   - string; the line under the name, cut off when it is too long
 *   tone     - "danger" when that line says what went wrong
 *   open     - bool
 *   onToggle - () => void
 *   children - tags in front of the chevron
 */
import { ChevronDown } from '../../../icons';
import { Button } from '../../ui/Button';
import { IconTile } from '../../ui/IconTile';

export function ItemToggle({ icon: Icon, name, detail, tone, open, onToggle, children }) {
  return (
    <Button variant="bare" className="auto-item" aria-expanded={open} onClick={onToggle}>
      <IconTile tone="accent">
        <Icon size={12} />
      </IconTile>
      <span className="settings-preset__text">
        <span className="w-row-title">{name}</span>
        {detail ? (
          <span className="w-row-meta" data-tone={tone}>
            {detail}
          </span>
        ) : null}
      </span>
      {children}
      <ChevronDown size={11} className="auto-item__chevron" aria-hidden="true" />
    </Button>
  );
}
