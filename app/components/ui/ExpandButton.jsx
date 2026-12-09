import { ArrowUpRight } from '../../icons';
import { IconButton } from './IconButton';

/**
 * ExpandButton: the one "open the full view" control for every widget face.
 * Always the same arrow, always hidden until the card is hovered or the button
 * has keyboard focus (touch screens keep it visible). Opacity only, so the
 * header never shifts when it appears.
 *
 * Props:
 *   label     - string; accessible name + tooltip (e.g. "Open tasks")
 *   onClick   - () => void
 *   className - extra classes (e.g. negative margins in a tight header)
 */
export const ExpandButton = ({ label, onClick, className = '', ...rest }) => (
  <IconButton
    label={label}
    size="sm"
    className={`um-expand-btn ${className}`.trim()}
    onClick={onClick}
    {...rest}
  >
    <ArrowUpRight size={14} />
  </IconButton>
);
