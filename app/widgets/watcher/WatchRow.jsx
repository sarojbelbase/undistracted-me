import { ChevronRight, PauseFill, PlayFill, Trash3Fill } from "react-bootstrap-icons";
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { ConfirmButton } from "../../components/ui/ConfirmButton";
import { IconButton } from "../../components/ui/IconButton";
import { useAgeLabel } from "../../hooks/useAgeLabel";
import { truncate, priceDelta } from "./utils";

/**
 * WatchRow: one watched page, shared by the compact card face and the expanded
 * library. Left: site icon; middle: title, latest snippet and a quiet status
 * line; right: a change/new/error chip or a chevron, plus hover actions.
 *
 * Props:
 *   watch    – a watch object from watcherStore
 *   onClick  – () => void; opens the page (expanded) or the library (card)
 *   onDelete – () => void (optional); renders a confirm-delete action
 *   onToggle – () => void (optional); renders a pause/resume action
 *   compact  – bool; tighter padding and type for the card face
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

function StatusIndicator({ watch }) {
  if (watch.newChange) {
    return <span className="wt-row__badge">Changed</span>;
  }
  if (watch.status === "error") {
    return <span className="wt-row__badge wt-row__badge--error">Error</span>;
  }
  if (!watch.enabled) {
    return <span className="wt-row__badge wt-row__badge--muted">Paused</span>;
  }
  if (!watch.lastCheckedAt) {
    return <span className="wt-row__badge wt-row__badge--muted">New</span>;
  }
  return <ChevronRight size={14} className="wt-row__chev" aria-hidden="true" />;
}

export const WatchRow = ({ watch, onClick, onDelete, onToggle, compact = false }) => {
  const checkedLabel = useAgeLabel(watch.lastCheckedAt);
  const changedLabel = useAgeLabel(watch.lastChangedAt);
  const clickable = typeof onClick === "function";
  const value = watch.value ? truncate(watch.value, 60) : "";
  const delta = watch.newChange ? priceDelta(watch.value, watch.prevValue) : null;
  const hasActions = typeof onDelete === "function" || typeof onToggle === "function";

  const onKeyDown = (e) => {
    if (!clickable || e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      className={`wt-row${compact ? " wt-row--compact" : ""}${clickable ? " wt-row--clickable" : ""}`}
      role="listitem"
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onClick : undefined}
      onKeyDown={clickable ? onKeyDown : undefined}
      aria-label={clickable ? `Open ${watch.title}` : undefined}
    >
      <span className="wt-row__icon">
        <FaviconIcon url={watch.url} size={compact ? 26 : 32} />
      </span>

      <div className="wt-row__main">
        <span className="wt-row__title" title={watch.title}>
          {watch.title}
        </span>
        {value || delta ? (
          <span className="wt-row__value-line">
            {value ? (
              <span className="wt-row__value" title={watch.value}>
                {value}
              </span>
            ) : null}
            {delta ? (
              <span
                className={`wt-row__move wt-row__move--${delta.dir}`}
                title={`${delta.dir === "down" ? "Down" : "Up"} ${delta.text}`}
              >
                {delta.dir === "down" ? "▼" : "▲"} {delta.text}
              </span>
            ) : null}
          </span>
        ) : null}
        <span className="wt-row__status">{statusText(watch, checkedLabel, changedLabel)}</span>
      </div>

      <StatusIndicator watch={watch} />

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
              {watch.enabled ? <PauseFill size={11} /> : <PlayFill size={11} />}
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
