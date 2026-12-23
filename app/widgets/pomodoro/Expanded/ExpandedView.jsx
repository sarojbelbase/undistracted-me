import { useEffect, useMemo, useRef, useState } from "react";
import {
  ClockHistory, Globe2, Grid1x2Fill, MoonFill, PencilSquare, StopwatchFill,
} from '../../../icons';
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { ExpandedShell } from "../../../components/ui/expanded/ExpandedShell";
import { SearchToolbar } from "../../../components/ui/expanded/SearchToolbar";
import { RailItem } from "../../../components/ui/expanded/RailItem";
import { RailFooter } from "../../../components/ui/expanded/RailFooter";
import { SOURCE_META, SOURCE_ORDER } from "../constants";
import {
  completionRate, filterSessions, getStreak, loadHistory, sessionSource, statsBySource,
} from "../utils";
import { PomodoroSettings } from "../Settings";
import config from "../config";

const PAGE_SIZE = 40;

const SOURCE_ICONS = {
  canvas: Grid1x2Fill,
  focus: MoonFill,
  note: PencilSquare,
  website: Globe2,
  legacy: ClockHistory,
};

// Shares of the "where you finished" bar: one accent, stepped in strength.
const SOURCE_SHADE = { canvas: 1, focus: 0.72, note: 0.5, website: 0.34, legacy: 0.18 };

const STATUS_OPTIONS = [
  { label: "All", value: "all" },
  { label: "Finished", value: "completed" },
  { label: "Stopped", value: "stopped" },
];

const fmtMinutes = (m) => {
  const total = Math.round(m);
  if (total < 60) return `${total}m`;
  const h = Math.floor(total / 60);
  const r = total % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
};

const fmtWhen = (ts) => {
  const d = new Date(ts);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const dayStart = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((dayStart(new Date()) - dayStart(d)) / 86400000);
  if (diffDays === 0) return `Today, ${time}`;
  if (diffDays === 1) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${time}`;
};

/** One session row: what ran, where it finished and how it ended. */
function SessionRow({ session }) {
  const done = session.completed !== false;
  const finishedIn = sessionSource(session);
  const startedIn = session.startedFrom;
  const parts = [fmtWhen(session.completedAt), SOURCE_META[finishedIn].label];
  if (session.host) parts.push(session.host);
  const movedOn = startedIn && startedIn !== finishedIn && SOURCE_META[startedIn];
  return (
    <div className="um-list-row pom-exp__row">
      <div className="pom-exp__row-main">
        <span className="pom-exp__row-title">{session.preset || "Focus"}</span>
        <span className="pom-exp__row-meta">
          {parts.join(", ")}
          {movedOn ? `. Started in ${SOURCE_META[startedIn].label}` : ""}
        </span>
        {session.note ? <span className="pom-exp__row-note">{session.note}</span> : null}
      </div>
      <span className="pom-exp__row-state" data-ok={done ? "" : undefined}>
        {done ? "Finished" : `Stopped at ${Math.max(1, Math.round((session.elapsed || 0) / 60))} min`}
      </span>
    </div>
  );
}

/**
 * PomodoroExpandedView: focus history, grouped by where each session finished
 * (canvas, Focus mode, Note mode or a website). Same shell as Pocket: the rail
 * filters by source, Settings sits bottom-left, the body is a calm list.
 */
export function PomodoroExpandedView({ id, onClose }) {
  const history = useMemo(() => loadHistory(), []);
  const [source, setSource] = useState(null);
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const searchRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 120);
    return () => clearTimeout(t);
  }, [query]);

  const bySource = useMemo(() => statsBySource(history), [history]);
  const scope = useMemo(
    () => (source ? history.filter((s) => sessionSource(s) === source) : history),
    [history, source],
  );
  const list = useMemo(
    () => filterSessions(history, { source, status, query: debounced }),
    [history, source, status, debounced],
  );

  const focusTotal = SOURCE_ORDER.reduce((n, k) => n + bySource[k].total, 0);
  const scopeRow = source
    ? bySource[source]
    : SOURCE_ORDER.reduce(
      (acc, k) => ({
        total: acc.total + bySource[k].total,
        completed: acc.completed + bySource[k].completed,
        stopped: acc.stopped + bySource[k].stopped,
        minutes: acc.minutes + bySource[k].minutes,
      }),
      { total: 0, completed: 0, stopped: 0, minutes: 0 },
    );
  const rate = Math.round(completionRate(scope) * 100);
  const shown = list.slice(0, visible);
  const searching = debounced.trim() !== "";
  const title = source ? SOURCE_META[source].label : "All sessions";

  const pick = (next) => {
    setSource(next);
    setVisible(PAGE_SIZE);
  };

  const rail = (
    <nav className="pocket-rail" aria-label="Focus sessions by source">
      <RailItem active={source === null} onClick={() => pick(null)} label="All" count={focusTotal} />
      {SOURCE_ORDER.filter((k) => k !== "legacy" || bySource.legacy.total > 0).map((k) => {
        const Icon = SOURCE_ICONS[k];
        return (
          <RailItem
            key={k}
            active={source === k}
            onClick={() => pick(k)}
            icon={<Icon size={14} />}
            label={SOURCE_META[k].label}
            count={bySource[k].total}
          />
        );
      })}
      <RailFooter />
    </nav>
  );

  const renderEmpty = () => {
    if (focusTotal === 0) {
      return (
        <EmptyState
          icon={<StopwatchFill size={22} />}
          title="No focus sessions yet."
          text="Start a timer from the widget, Note mode or the notch on any site. Finished and stopped sessions land here."
        />
      );
    }
    if (searching) {
      return (
        <EmptyState
          title={`No results for “${debounced}”.`}
          text=""
          action={<Button variant="ghost" size="sm" onClick={() => { setQuery(""); setDebounced(""); }}>Clear search</Button>}
        />
      );
    }
    return <EmptyState title="Nothing here." text="Try another source or status." />;
  };

  const split = SOURCE_ORDER.filter((k) => bySource[k].completed > 0);

  const subheader = focusTotal === 0 ? null : (
    <div className="pom-exp">
      <div className="pom-exp__stats">
        <div className="pom-exp__stat">
          <span className="pom-exp__stat-value">{scopeRow.completed}</span>
          <span className="pom-exp__stat-label">Finished</span>
        </div>
        <div className="pom-exp__stat">
          <span className="pom-exp__stat-value">{fmtMinutes(scopeRow.minutes)}</span>
          <span className="pom-exp__stat-label">Focus time</span>
        </div>
        <div className="pom-exp__stat">
          <span className="pom-exp__stat-value">{rate}%</span>
          <span className="pom-exp__stat-label">Seen through</span>
        </div>
        <div className="pom-exp__stat">
          <span className="pom-exp__stat-value">{getStreak(history)}d</span>
          <span className="pom-exp__stat-label">Streak</span>
        </div>
      </div>
      {source === null && split.length > 1 && (
        <div className="pom-exp__split">
          <div className="pom-exp__bar" role="img" aria-label="Finished sessions by source">
            {split.map((k) => (
              <span
                key={k}
                style={{ flex: `${bySource[k].completed} 1 0`, opacity: SOURCE_SHADE[k] }}
                title={`${SOURCE_META[k].label}: ${bySource[k].completed}`}
              />
            ))}
          </div>
          <div className="pom-exp__legend">
            {split.map((k) => (
              <span key={k}>
                <i style={{ opacity: SOURCE_SHADE[k] }} />
                {SOURCE_META[k].label} {bySource[k].completed}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <ExpandedShell
      ariaLabel="Focus history"
      icon={<StopwatchFill size={16} />}
      title="Focus history"
      count={focusTotal}
      onClose={onClose}
      searchRef={searchRef}
      libraryLabel="Sources"
      rail={rail}
      settings={{ title: config.title, content: (close) => <PomodoroSettings id={id} onClose={close} /> }}
      subheader={subheader}
      toolbar={
        <SearchToolbar
          query={query}
          onQueryChange={setQuery}
          onClear={() => { setQuery(""); setDebounced(""); }}
          title={title}
          count={searching ? `${list.length} results` : `${list.length}`}
          placeholder="Search notes and sessions"
          searchRef={searchRef}
          trailing={
            <SegmentedControl
              inline
              size="sm"
              variant="subtle"
              ariaLabel="Session status"
              options={STATUS_OPTIONS}
              value={status}
              onChange={(v) => { setStatus(v); setVisible(PAGE_SIZE); }}
            />
          }
        />
      }
    >
      {shown.length === 0 ? (
        renderEmpty()
      ) : (
        <>
          <div className="pocket-expanded__list">
            {shown.map((s) => <SessionRow key={s.id || s.completedAt} session={s} />)}
          </div>
          {list.length > visible && (
            <div className="pocket-load-more">
              <Button variant="ghost" size="sm" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                Load more
              </Button>
            </div>
          )}
        </>
      )}
    </ExpandedShell>
  );
}
