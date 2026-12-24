import { CaretDownFill, CaretUpFill, PauseFill, PencilFill, PlayFill, Trash3Fill } from '../../icons';
import { ConfirmButton } from "../../components/ui/ConfirmButton";
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { IconButton } from "../../components/ui/IconButton";
import { IconTile } from "../../components/ui/IconTile";
import { useAgeLabel } from "../../hooks/useAgeLabel";
import { WATCHER_COPY } from "./copy";
import { describeWatch } from "./describe";
import { hostFromUrl } from "./utils";

const COPY = WATCHER_COPY.list;

/** "$249 was $299 $50 less": what it is, what it was and by how much. */
export const WatchLine = ({ now, was, delta }) => (
  <span className="wt-line w-row-meta">
    <span className="wt-line__now">{now}</span>
    {was ? <span className="wt-line__was">{was}</span> : null}
    {delta ? (
      <span className={`wt-line__delta wt-line__delta--${delta.dir}`}>
        {delta.dir === "down" ? <CaretDownFill size={8} aria-hidden="true" /> : <CaretUpFill size={8} aria-hidden="true" />}
        {delta.text}
      </span>
    ) : null}
  </span>
);

/**
 * WatchRow: one watched page. The first line names it and says when it changed,
 * the second says what it is now and what it was.
 *
 * Props:
 *   watch    - a watch from watcherStore
 *   onOpen   - () => void; the row is then a button
 *   open     - bool (optional); the row opens something below it (`children`)
 *   size     - "face" (default) | "lg": the expanded list, with the site and what is watched
 *   onToggle, onEdit, onDelete - optional; shown on hover, over the end of the row
 */
export function WatchRow({ watch, onOpen, open, size = "face", onToggle, onEdit, onDelete, children }) {
  const { name, about, isNew, at, note, ...line } = describeWatch(watch);
  const age = useAgeLabel(at);
  const lg = size === "lg";
  const Row = onOpen ? "button" : "div";
  const button = onOpen ? { type: "button", onClick: onOpen, "aria-expanded": open } : null;

  return (
    <li className={`wt-row${lg ? " wt-row--lg" : ""}${isNew ? " wt-row--new" : ""}${watch.enabled ? "" : " wt-row--paused"}${open ? " is-open" : ""}`}>
      <Row {...button} className="wt-row__main">
        {lg ? (
          <IconTile size="md" tone="favicon"><FaviconIcon url={watch.url} size={16} inTile /></IconTile>
        ) : null}
        <span className="wt-row__text">
          <span className="wt-row__top">
            <span className="wt-row__name w-row-title">{name}</span>
            {note || age ? <span className="wt-row__when w-row-meta">{note ?? age}</span> : null}
          </span>
          <WatchLine {...line} />
          {lg ? <span className="wt-row__about w-row-meta">{COPY.on(about, hostFromUrl(watch.url))}</span> : null}
        </span>
      </Row>
      {onToggle ? (
        <span className="wt-row__actions">
          <IconButton size="sm" label={watch.enabled ? COPY.pause : COPY.resume} onClick={onToggle}>
            {watch.enabled ? <PauseFill size={12} /> : <PlayFill size={12} />}
          </IconButton>
          <IconButton size="sm" label={COPY.edit} onClick={onEdit}><PencilFill size={12} /></IconButton>
          <ConfirmButton label={COPY.remove} onConfirm={onDelete} className="um-icon-btn um-icon-btn--sm">
            <Trash3Fill size={12} aria-hidden="true" />
          </ConfirmButton>
        </span>
      ) : null}
      {children}
    </li>
  );
}
