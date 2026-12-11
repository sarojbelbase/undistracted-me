import "./faces.scss";
import { Button } from "../../components/ui/Button";

/**
 * EmptyFace: the empty state shared by tasks, pocket, watcher and expense.
 * One short line and one clear action, shaped by the card size:
 *   1x1   a single glyph over a verb; the whole tile is the button
 *   2x1   glyph, line and action on one row
 *   other glyph, line, then the action centered below
 *
 * Props: cols, rows (cells), icon, line, action (label), verb (1x1 word),
 * stripLine / stripAction (shorter copy for the 2x1 row),
 * onAction, ariaLabel (defaults to the action label).
 */
export const EmptyFace = ({ cols, rows, icon, line, action, verb, stripLine, stripAction, onAction, ariaLabel }) => {
  const stop = (e) => e.stopPropagation();
  if (cols === 1 && rows === 1) {
    return (
      <button
        type="button"
        className="mw-empty mw-empty--tile"
        aria-label={ariaLabel ?? action}
        onClick={onAction}
        onMouseDown={stop}
      >
        <span className="mw-empty__glyph" aria-hidden="true">{icon}</span>
        <span className="mw-empty__verb">{verb ?? action}</span>
      </button>
    );
  }
  const strip = rows === 1;
  return (
    <div className={`mw-empty${strip ? " mw-empty--strip" : ""}`}>
      <span className="mw-empty__glyph" aria-hidden="true">{icon}</span>
      <span className="mw-empty__line">{strip ? stripLine ?? line : line}</span>
      <Button variant="soft" size="sm" onClick={onAction} onMouseDown={stop} aria-label={strip && stripAction ? action : undefined}>
        {strip ? stripAction ?? action : action}
      </Button>
    </div>
  );
};
