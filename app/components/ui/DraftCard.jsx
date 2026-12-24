/**
 * DraftCard: what a form is about to save, the way it will read later. It keeps
 * the later steps of an add dialog in touch with the first one.
 *
 * Props:
 *   icon  - an icon for the tile or `tile` for a leading visual of its own
 *   title - what it is called
 *   text  - one line about it (optional)
 *   action - ReactNode at the end (optional)
 */
import { IconTile } from './IconTile';
import '../../styles/_form-parts.scss';

export const DraftCard = ({ icon, tile, title, text, action }) => (
  <div className="um-draft" data-grain>
    {tile ?? <IconTile size="lg" tone="accent">{icon}</IconTile>}
    <span className="um-choice__text">
      <span className="um-draft__title">{title}</span>
      {text ? <span className="w-caption um-draft__line">{text}</span> : null}
    </span>
    {action ? <span className="um-draft__action">{action}</span> : null}
  </div>
);
