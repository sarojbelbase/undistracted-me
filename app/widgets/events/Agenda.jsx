/** The events as a printed agenda: one block a day, the day on the left. */
import { useEffect, useId, useState } from 'react';
import { onClockTick } from '../../utilities/sharedClock';
import { toLocalDateStr } from '../../utilities';
import { AgendaRow } from './AgendaRow';
import { byDay, dateOf, keyOf, nextToday, summaryOf } from './agendaModel';
import { EVENTS_COPY } from './copy';

const COPY = EVENTS_COPY.agenda;

/** The time, renewed when the minute turns. */
const useMinute = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => onClockTick(() => {
    const at = new Date();
    setNow((was) => (Math.floor(was / 60_000) === Math.floor(at / 60_000) ? was : at));
  }), []);
  return now;
};

const part = (date, options) => date.toLocaleDateString('en-US', options);

function DayDate({ id, day, today, month }) {
  const date = dateOf(day);
  const isToday = day === today;
  const thisYear = day.slice(0, 4) === today.slice(0, 4);
  return (
    <h3 id={id} className="agd-date">
      <span className="um-sr-only">
        {isToday ? `${COPY.today}, ` : ''}
        {part(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
      </span>
      <span className={`agd-date__num${isToday ? ' um-mark' : ''}`} aria-hidden="true">{date.getDate()}</span>
      <span className="agd-date__dow" aria-hidden="true">{part(date, { weekday: 'short' })}</span>
      {month && (
        <span className="agd-date__month" aria-hidden="true">
          {part(date, { month: 'short', ...(!thisYear && { year: 'numeric' }) })}
        </span>
      )}
    </h3>
  );
}

function Days({ days, today, idBase, row }) {
  return days.map(({ day, events }, i) => (
    <section
      key={day}
      className={`agd-day ui-divider${day === today ? ' agd-day--today' : ''}`}
      aria-labelledby={`${idBase}-${day}`}
    >
      <DayDate
        id={`${idBase}-${day}`}
        day={day}
        today={today}
        month={i === 0 || days[i - 1].day.slice(0, 7) !== day.slice(0, 7)}
      />
      <ul className="agd-events">{events.map(row)}</ul>
    </section>
  ));
}

/**
 * `upcoming` and `past` are what the list shows now. `all` is every event of the
 * picked source, which the top line is about: leave it out while searching.
 */
export function Agenda({ upcoming, past, all, onEdit, onRemove, pinProps }) {
  const now = useMinute();
  const today = toLocalDateStr(now);
  const idBase = useId();
  const [openKey, setOpenKey] = useState(null);
  const next = nextToday(upcoming, now);

  const row = (isPast) => (event) => {
    const key = keyOf(event);
    return (
      <AgendaRow
        key={key}
        id={`${idBase}-${key}`}
        event={event}
        now={now}
        today={today}
        past={isPast}
        next={event === next}
        open={openKey === key}
        onToggle={() => setOpenKey((was) => (was === key ? null : key))}
        onEdit={onEdit}
        onRemove={onRemove}
        {...(isPast ? {} : pinProps?.(event))}
      />
    );
  };

  return (
    <div className="agd">
      {all && <p className="agd-summary">{summaryOf(all, now)}</p>}
      <Days days={byDay(upcoming, today)} today={today} idBase={`${idBase}-up`} row={row(false)} />
      {past.length > 0 && (
        <>
          <h3 className="w-label agd-past">{EVENTS_COPY.list.past}</h3>
          <Days days={byDay(past, today, { newestFirst: true })} today={today} idBase={`${idBase}-past`} row={row(true)} />
        </>
      )}
    </div>
  );
}
