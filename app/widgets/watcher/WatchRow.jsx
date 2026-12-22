import {
  CaretDownFill,
  CaretRightFill,
  CaretUpFill,
  CircleFill,
  ClockFill,
  ExclamationCircleFill,
  PauseCircleFill,
  PauseFill,
  PencilFill,
  PlayFill,
  Trash3Fill,
} from '../../icons';
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { ConfirmButton } from "../../components/ui/ConfirmButton";
import { IconButton } from "../../components/ui/IconButton";
import { IconTile } from "../../components/ui/IconTile";
import { useAgeLabel } from "../../hooks/useAgeLabel";
import { truncate, priceDelta, watchState } from "./utils";

/**
 * WatchRow: one watched page, shared by the card face and the expanded
 * library. Left: a white favicon plate; middle: a two-line title and value or
 * status; right: a filled status glyph, swapped for hover actions.
 *
 * Props:
 *   watch    – a watch object from watcherStore
 *   onClick  – () => void; opens the page (expanded) or the library (card)
 *   onDelete – () => void (optional); renders a confirm-delete action
 *   onToggle – () => void (optional); renders a pause/resume action
 *   size     – "face" (36px row, default) | "lg" (40px, expanded library)
 */

function statusText(watch, checkedLabel, changedLabel) {
  if (!watch.enabled) return "Paused";
  if (watch.status === "error") return "Check failed";
  if (!watch.lastCheckedAt) return "Waiting for first check";
  if (watch.status === "changed" && changedLabel) {
    return `Changed ${changedLabel} · checked ${checkedLabel}`;
  }
  return `Checked ${checkedLabel}`;
}

const GLYPHS = {
  changed: { Icon: CircleFill, size: 8, tone: "changed", label: "Changed" },
  error: { Icon: ExclamationCircleFill, size: 13, tone: "error", label: "Check failed" },
  paused: { Icon: PauseCircleFill, size: 13, tone: "muted", label: "Paused" },
  new: { Icon: ClockFill, size: 12, tone: "muted", label: "Waiting for first check" },
  ok: { Icon: CaretRightFill, size: 9, tone: "chev", label: "" },
};

export const WatchRow = ({ watch, onClick, onDelete, onToggle, onEdit, size = "face" }) => {
  const checkedLabel = useAgeLabel(watch.lastCheckedAt);
  const changedLabel = useAgeLabel(watch.lastChangedAt);
  const state = watchState(watch);
  const { Icon, size: glyphSize, tone, label } = GLYPHS[state];
  const delta = state === "changed" ? priceDelta(watch.value, watch.prevValue) : null;
  const value = watch.value ? truncate(watch.value, 60) : "";
  const sub =
    value && (state === "ok" || state === "changed")
      ? value
      : statusText(watch, checkedLabel, changedLabel);
  const clickable = typeof onClick === "function";
  const hasActions = typeof onDelete === "function" || typeof onToggle === "function" || typeof onEdit === "function";

  const onKeyDown = (e) => {
    if (!clickable || e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      className={`wt-row wt-row--${state}${size === "lg" ? " wt-row--lg" : ""}${
        clickable ? " wt-row--clickable" : ""
      }`}
      role="listitem"
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onClick : undefined}
      onKeyDown={clickable ? onKeyDown : undefined}
      aria-label={clickable ? `Open ${watch.title}. ${label || sub}` : undefined}
    >
      <IconTile size="md" tone="favicon">
        <FaviconIcon url={watch.url} size={16} inTile />
      </IconTile>

      <div className="wt-row__main">
        <span className="wt-row__title w-row-title" title={watch.title}>
          {watch.title}
        </span>
        <span className="wt-row__sub w-row-meta" title={watch.value || undefined}>
          <span className="wt-row__subtext">{sub}</span>
          {delta ? (
            <span
              className={`wt-row__move wt-row__move--${delta.dir}`}
              title={`${delta.dir === "down" ? "Down" : "Up"} ${delta.text}`}
            >
              {delta.dir === "down" ? (
                <CaretDownFill size={8} aria-hidden="true" />
              ) : (
                <CaretUpFill size={8} aria-hidden="true" />
              )}
              {delta.text}
            </span>
          ) : null}
        </span>
      </div>

      <span className="wt-row__trail" title={label || undefined}>
        <Icon size={glyphSize} className={`wt-glyph wt-glyph--${tone}`} aria-hidden="true" />
      </span>

      {hasActions ? (
        <div className="wt-row__actions" onClick={(e) => e.stopPropagation()}>
          {onToggle ? (
            <IconButton
              label={watch.enabled ? "Pause checks" : "Resume checks"}
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onToggle();
              }}
            >
              {watch.enabled ? <PauseFill size={12} /> : <PlayFill size={12} />}
            </IconButton>
          ) : null}
          {onEdit ? (
            <IconButton
              label="Edit watch"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
            >
              <PencilFill size={12} />
            </IconButton>
          ) : null}
          {onDelete ? (
            <ConfirmButton
              label="Delete watch"
              danger
              onConfirm={onDelete}
              className="wt-row__delete"
              style={{ padding: 4 }}
            >
              <Trash3Fill size={12} aria-hidden="true" />
            </ConfirmButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
