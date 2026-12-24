import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { WatcherIcon } from '../../../assets/svg/WatcherIcon';
import { ArrowClockwise, ArrowUpRight, PauseFill, PencilFill, PlayFill, Trash3Fill } from '../../../icons';
import { Button } from "../../../components/ui/Button";
import { ConfirmButton } from "../../../components/ui/ConfirmButton";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ExpandedShell } from "../../../components/ui/expanded/ExpandedShell";
import { SearchToolbar } from "../../../components/ui/expanded/SearchToolbar";
import { EMPTY_STATES } from "../../../constants/emptyStates";
import { useAgeLabel } from "../../../hooks/useAgeLabel";
import { useOnline } from "../../../hooks/useOnline";
import { checkNow, inExtension } from "../checkNow";
import { DEFAULT_INTERVAL } from "../constants";
import { WATCHER_COPY } from "../copy";
import { describeChange, lastChange, problemOf } from "../describe";
import { markSeen, removeWatch, toggleWatch } from "../watcherStore";
import { WatchLine, WatchRow } from "../WatchRow";

const COPY = WATCHER_COPY.list;
/** Longest a "Looking…" may stay when no answer comes. */
const CHECK_MS = 20_000;

const When = ({ at }) => {
  const age = useAgeLabel(at);
  return <time className="w-row-meta" dateTime={dayjs(at).toISOString()} title={dayjs(at).format("ddd, MMM D, h:mm A")}>{age}</time>;
};

/** What opens under a row: every change we saw, when we look and what can be done. */
function WatchDetails({ watch, onEdit }) {
  const checked = useAgeLabel(watch.lastCheckedAt);
  const online = useOnline();
  const [asked, setAsked] = useState(null); // the last check when it was asked for
  const checking = asked !== null && asked === watch.lastCheckedAt;
  const last = lastChange(watch);
  const history = watch.history?.length ? watch.history : last ? [last] : [];

  useEffect(() => {
    if (!checking) return undefined;
    const timer = setTimeout(() => setAsked(null), CHECK_MS);
    return () => clearTimeout(timer);
  }, [checking]);

  const look = () => {
    setAsked(watch.lastCheckedAt);
    checkNow(watch);
  };
  const status = !online ? WATCHER_COPY.problem.offline
    : watch.status === "error" ? problemOf(watch.error)
      : COPY.checks(WATCHER_COPY.every[watch.interval] ?? WATCHER_COPY.every[DEFAULT_INTERVAL], checked);

  return (
    <div className="wt-more">
      <h3 className="w-label">{COPY.history}</h3>
      {history.length ? (
        <ol className="wt-history">
          {history.map((change) => (
            <li key={`${change.at}${change.type}`}>
              <WatchLine {...describeChange(change, watch)} />
              <When at={change.at} />
            </li>
          ))}
        </ol>
      ) : <p className="w-row-meta">{COPY.noHistory}</p>}

      <div className="wt-more__foot">
        <span className="wt-more__actions">
          <Button size="sm" variant="secondary" onClick={() => window.open(watch.url, "_blank", "noopener")}>
            <ArrowUpRight size={12} aria-hidden="true" />{COPY.openPage}
          </Button>
          {inExtension() ? (
            <Button size="sm" variant="ghost" onClick={look} disabled={checking || !online}>
              <ArrowClockwise size={12} aria-hidden="true" />{checking ? COPY.checking : COPY.checkNow}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" aria-label={watch.enabled ? COPY.pause : COPY.resume} onClick={() => toggleWatch(watch.id)}>
            {watch.enabled ? <PauseFill size={12} aria-hidden="true" /> : <PlayFill size={12} aria-hidden="true" />}
            {watch.enabled ? COPY.short.pause : COPY.short.resume}
          </Button>
          <Button size="sm" variant="ghost" aria-label={COPY.edit} onClick={onEdit}>
            <PencilFill size={12} aria-hidden="true" />{COPY.short.edit}
          </Button>
          <ConfirmButton size="sm" variant="ghost" label={COPY.remove} onConfirm={() => removeWatch(watch.id)}>
            <Trash3Fill size={12} aria-hidden="true" />{COPY.short.remove}
          </ConfirmButton>
        </span>
        <span className="w-row-meta">{status}</span>
      </div>
    </div>
  );
}

/**
 * ExpandedView: every watched page. A row opens to what changed over time and to
 * what can be done with it; opening one marks its change as read.
 */
export function ExpandedView({ items, openId = null, onClose, onAdd, onEdit }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(openId);
  const searchRef = useRef(null);

  const needle = query.trim().toLowerCase();
  const found = needle
    ? items.filter((w) => `${w.title} ${w.url} ${w.word ?? ""} ${w.part ?? ""}`.toLowerCase().includes(needle))
    : items;

  // Also for the row the card opened this with.
  useEffect(() => {
    if (open) markSeen(open);
  }, [open]);

  const empty = items.length === 0 ? (
    <EmptyState
      icon={<WatcherIcon size={22} />}
      title={EMPTY_STATES.watcher.list.title}
      text={EMPTY_STATES.watcher.list.text}
      action={<Button variant="primary" size="sm" onClick={onAdd}>{WATCHER_COPY.card.add}</Button>}
    />
  ) : (
    <EmptyState
      title={COPY.noResults.title}
      text={COPY.noResults.text}
      action={<Button variant="ghost" size="sm" onClick={() => setQuery("")}>{COPY.clear}</Button>}
    />
  );

  return (
    <ExpandedShell
      ariaLabel={WATCHER_COPY.name}
      icon={<WatcherIcon size={16} />}
      title={WATCHER_COPY.name}
      count={items.length}
      onClose={onClose}
      searchRef={searchRef}
      toolbar={
        <SearchToolbar
          query={query}
          onQueryChange={setQuery}
          onClear={() => setQuery("")}
          onAdd={onAdd}
          title={needle ? COPY.results : COPY.all}
          count={needle ? COPY.found(found.length) : items.length}
          placeholder={COPY.search}
          addLabel={COPY.add}
          searchRef={searchRef}
        />
      }
    >
      <span className="um-sr-only" role="status">{needle ? COPY.found(found.length) : ""}</span>
      {found.length === 0 ? empty : (
        <ul className="wt-list wt-list--lg">
          {found.map((watch) => (
            <WatchRow
              key={watch.id}
              watch={watch}
              size="lg"
              open={open === watch.id}
              onOpen={() => setOpen(open === watch.id ? null : watch.id)}
            >
              {open === watch.id ? <WatchDetails watch={watch} onEdit={() => onEdit(watch)} /> : null}
            </WatchRow>
          ))}
        </ul>
      )}
    </ExpandedShell>
  );
}
