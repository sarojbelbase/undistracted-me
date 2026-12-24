import { useMemo, useRef, useState } from "react";
import dayjs from "dayjs";
import { StopwatchFill } from '../../../icons';
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ExpandedShell } from "../../../components/ui/expanded/ExpandedShell";
import { SearchToolbar } from "../../../components/ui/expanded/SearchToolbar";
import { formatMinutes, POMODORO_COPY } from "../copy";
import { dayKey, findSessions, focusStats, groupByDay, isDone, sessionSource } from "../stats";
import { loadHistory } from "../utils";

const { stats: STATS, list: LIST, empty: EMPTY } = POMODORO_COPY;
const PAGE = 40;

/** "Today", "Yesterday", "Mon, Dec 21" */
const dayName = (date) => {
  const day = dayjs(date);
  if (day.isSame(dayjs(), "day")) return LIST.today;
  if (day.isSame(dayjs().subtract(1, "day"), "day")) return LIST.yesterday;
  return day.format(day.isSame(dayjs(), "year") ? "ddd, MMM D" : "MMM D, YYYY");
};

const Figure = ({ label, value, note }) => (
  <div className="pom-figure">
    <dt className="w-label">{label}</dt>
    <dd className="pom-figure__value">{value}</dd>
    <dd className="w-row-meta">{note}</dd>
  </div>
);

/** Today, the last 7 days and the streak, each with what makes it good or not. */
function Figures({ stats, sessionsToday }) {
  const { today, week, before, streak, longest } = stats;
  const change = week - before;
  const weekNote = !before ? STATS.week.first
    : change === 0 ? STATS.week.same
      : STATS.week[change > 0 ? "more" : "less"](formatMinutes(Math.abs(change)));
  const streakNote = !streak ? STATS.streak.none
    : !today ? STATS.streak.keep
      : streak >= longest ? STATS.streak.record : STATS.streak.longest(longest);
  return (
    <dl className="pom-figures">
      <Figure label={STATS.today.label} value={formatMinutes(today)} note={sessionsToday ? STATS.today.some(sessionsToday) : STATS.today.none} />
      <Figure label={STATS.week.label} value={formatMinutes(week)} note={weekNote} />
      <Figure label={STATS.streak.label} value={STATS.streak.amount(streak)} note={streakNote} />
    </dl>
  );
}

/** One bar a day, from zero. A bar is a button that shows only its day below. */
function WeekChart({ days, picked, onPick }) {
  const most = Math.max(...days.map((d) => d.minutes), 1);
  return (
    <div className="pom-week" role="group" aria-label={STATS.chart} data-picked={picked ? "" : undefined}>
      {days.map(({ key, date, minutes }) => (
        <button
          key={key}
          type="button"
          className="pom-week__day"
          aria-pressed={picked === key}
          aria-label={STATS.bar(dayName(date), minutes ? formatMinutes(minutes) : STATS.nothing)}
          onClick={() => onPick(picked === key ? null : key)}
        >
          <span className="pom-week__bar">
            {minutes ? <span className="pom-week__time">{formatMinutes(minutes)}</span> : null}
            <span className="pom-week__fill" style={{ "--share": minutes / most }} />
          </span>
          <span className="pom-week__name">{dayjs().isSame(date, "day") ? LIST.today : dayjs(date).format("ddd")}</span>
        </button>
      ))}
    </div>
  );
}

/** What was done, when, for how long and where. */
function SessionRow({ session }) {
  const length = formatMinutes((session.duration || 0) / 60);
  const place = session.host ? LIST.onSite(session.host) : LIST.source[sessionSource(session)];
  const time = [dayjs(session.completedAt).format("h:mm A"), place].filter(Boolean).join(" ");
  return (
    <li className="pom-session" data-stopped={isDone(session) ? undefined : ""}>
      <span className="pom-session__text">
        <span className="w-row-title">{session.note || LIST.session}</span>
        <span className="w-row-meta">{time}</span>
      </span>
      <span className="w-row-meta">
        {isDone(session) ? length : LIST.stopped(Math.max(1, Math.round((session.elapsed || 0) / 60)), length)}
      </span>
    </li>
  );
}

/**
 * PomodoroExpandedView: the one place for focus numbers. How today, the week and
 * the streak are going, a bar for each day and under it the sessions themselves.
 */
export function PomodoroExpandedView({ onClose }) {
  const [history] = useState(loadHistory);
  const [query, setQuery] = useState("");
  const [day, setDay] = useState(null);
  const [visible, setVisible] = useState(PAGE);
  const searchRef = useRef(null);

  const stats = useMemo(() => focusStats(history), [history]);
  const searching = query.trim() !== "";
  const sessions = useMemo(() => findSessions(history, searching ? { query } : { day }), [history, searching, query, day]);
  const groups = useMemo(() => groupByDay(sessions.slice(0, visible)), [sessions, visible]);
  const sessionsToday = useMemo(() => findSessions(history, { day: dayKey(Date.now()) }).filter(isDone).length, [history]);

  const search = (text) => {
    setQuery(text);
    setVisible(PAGE);
  };

  if (stats.total === 0) {
    return (
      <ExpandedShell ariaLabel={POMODORO_COPY.history} icon={<StopwatchFill size={16} />} title={POMODORO_COPY.history} onClose={onClose}>
        <EmptyState icon={<StopwatchFill size={22} />} title={EMPTY.history.title} text={EMPTY.history.text} />
      </ExpandedShell>
    );
  }

  return (
    <ExpandedShell
      ariaLabel={POMODORO_COPY.history}
      icon={<StopwatchFill size={16} />}
      title={POMODORO_COPY.history}
      onClose={onClose}
      searchRef={searchRef}
      toolbar={
        <SearchToolbar
          query={query}
          onQueryChange={search}
          onClear={() => search("")}
          title={searching ? LIST.results : STATS.title}
          count={searching ? LIST.found(sessions.length) : null}
          placeholder={LIST.search}
          searchRef={searchRef}
        />
      }
    >
      {searching ? null : (
        <div className="pom-overview">
          <Figures stats={stats} sessionsToday={sessionsToday} />
          <WeekChart days={stats.days} picked={day} onPick={setDay} />
        </div>
      )}
      <div className="pom-sessions">
        <span className="um-sr-only" role="status">{searching ? LIST.found(sessions.length) : ""}</span>
        {groups.map((group) => (
          <section key={group.key}>
            <h3 className="pom-sessions__day">
              <span className="w-label">{dayName(group.key)}</span>
              {group.minutes ? <span className="w-row-meta">{formatMinutes(group.minutes)}</span> : null}
              {day && !searching ? (
                <Button size="sm" variant="ghost" onClick={() => setDay(null)}>{LIST.allDays}</Button>
              ) : null}
            </h3>
            <ul>{group.sessions.map((s) => <SessionRow key={s.id || s.completedAt} session={s} />)}</ul>
          </section>
        ))}
        {groups.length ? null : searching ? (
          <EmptyState
            title={EMPTY.search.title}
            text={EMPTY.search.text}
            action={<Button variant="ghost" size="sm" onClick={() => search("")}>{EMPTY.search.clear}</Button>}
          />
        ) : (
          <EmptyState
            title={EMPTY.day.title}
            text={EMPTY.day.text}
            action={<Button variant="ghost" size="sm" onClick={() => setDay(null)}>{LIST.allDays}</Button>}
          />
        )}
        {sessions.length > visible ? (
          <div className="pocket-load-more">
            <Button variant="ghost" size="sm" onClick={() => setVisible((v) => v + PAGE)}>{LIST.more}</Button>
          </div>
        ) : null}
      </div>
    </ExpandedShell>
  );
}
