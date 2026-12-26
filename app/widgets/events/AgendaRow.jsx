/** One event of the agenda: its time, its color, what it is, who comes and what can be done. */
import { CameraVideoFill, GeoAlt, BoxArrowUpRight, Pencil, Trash3Fill } from '../../icons';
import { Button } from '../../components/ui/Button';
import { RowActions } from '../../components/ui/RowActions';
import { openExternal, pinItem } from '../../components/ui/eventActions';
import { AgendaDetails } from './AgendaDetails';
import { fmt12, formatExplicitDate } from './utils';
import { SOON_MINS, minutesUntil, progressOf, spanOf } from './agendaModel';
import { callUrl, initialsOf, placeOf } from './agendaText';
import { EVENTS_COPY } from './copy';
import { mono } from '../../theme/mono';

const COPY = EVENTS_COPY.agenda;
const SHOWN = 3;

function Guests({ people, count }) {
  const rest = count.all - Math.min(people.length, SHOWN);
  return (
    <span className="agd-faces">
      <span className="um-sr-only">{COPY.guests(count.all)}</span>
      {people.slice(0, SHOWN).map((person, i) => (
        <span key={`${person.name}-${i}`} className="agd-face" aria-hidden="true">{initialsOf(person.name)}</span>
      ))}
      {rest > 0 && <span className="agd-faces__rest" aria-hidden="true">+{rest}</span>}
    </span>
  );
}

function Meta({ event, span, live }) {
  const place = placeOf(event);
  const call = event.call?.name || (event.meetLink ? 'Google Meet' : '');
  const items = [
    live && {
      key: 'now',
      node: <span className="agd-now um-mark">{COPY.nowUntil(fmt12(event.endTime))}</span>,
    },
    span.days > 1 && { key: 'until', node: COPY.until(formatExplicitDate(span.last)) },
    place && { key: 'place', icon: GeoAlt, node: place },
    call && { key: 'call', icon: CameraVideoFill, node: call },
    event.organizer && { key: 'organizer', node: COPY.from(event.organizer) },
    event.repeats && { key: 'repeats', node: COPY.repeats },
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <span className="agd-meta">
      {items.map(({ key, icon: Icon, node }) => (
        <span key={key} className={`agd-meta__item agd-meta__item--${key}`}>
          {Icon && <Icon size={11} aria-hidden="true" />}
          <span className="agd-meta__text">{node}</span>
        </span>
      ))}
    </span>
  );
}

export function AgendaRow({
  id, event, now, today, next, past, open, onToggle, onEdit, onRemove, onPin, pinned, pinnedElsewhere,
}) {
  const own = event._source !== 'gcal';
  const span = spanOf(event, today);
  const declined = event.answer === 'no';
  // What you turned down is not happening for you, so it gets no "Now".
  const progress = declined ? null : progressOf(event, now);
  const live = progress !== null;
  const unsure = !declined && (event.tentative || event.answer === 'maybe');
  const mins = next ? minutesUntil(event, now) : null;
  const url = past ? null : callUrl(event);
  const pressing = live || (mins !== null && mins <= SOON_MINS);
  const answer = !past && COPY.yours[event.answer];

  const items = [];
  if (!own && event.htmlLink) {
    items.push({ label: COPY.open, icon: <BoxArrowUpRight size={13} />, onSelect: () => openExternal(event.htmlLink) });
  }
  if (onPin) {
    items.push(pinItem({
      onPin, pinned, pinnedElsewhere,
      pinLabel: COPY.pin, pinElsewhereLabel: COPY.pinnedElsewhere, unpinLabel: COPY.unpin,
    }));
  }
  if (own) {
    items.push(
      { label: COPY.edit, icon: <Pencil size={13} />, onSelect: () => onEdit(event) },
      { divider: true },
      { label: COPY.remove, icon: <Trash3Fill size={13} />, danger: true, onSelect: () => onRemove(event.id) },
    );
  }

  const state = [live && 'live', past && 'past', declined && 'declined', unsure && 'unsure', open && 'open']
    .filter(Boolean).map((name) => ` agd-item--${name}`).join('');

  return (
    <li className={`agd-item um-list-row group${state}`} style={event.color ? { '--agd-color': mono(event.color) } : undefined}>
      <div className="agd-row">
        <Button
          variant="bare"
          className="agd-main"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
        >
          <span className="agd-time">
            <span className="agd-time__start">{span.allDay ? COPY.allDay : fmt12(event.startTime)}</span>
            {!span.allDay && event.endTime && span.days === 1 && <span className="agd-time__end">{fmt12(event.endTime)}</span>}
            {mins !== null && <span className="agd-time__in">{COPY.inTime(mins)}</span>}
          </span>
          <span className="agd-bar" aria-hidden="true" />
          <span className="agd-body">
            <span className="agd-title">{event.title}</span>
            {declined && <span className="um-sr-only">{COPY.declined}</span>}
            {event.tentative && <span className="um-sr-only">{COPY.tentative}</span>}
            <Meta event={event} span={span} live={live} />
          </span>
          {(event.people?.length > 0 || answer) && (
            <span className="agd-aside">
              {event.people?.length > 0 && <Guests people={event.people} count={event.peopleCount} />}
              {answer && <span className="agd-answer">{answer}</span>}
            </span>
          )}
        </Button>

        <div className="agd-actions">
          {url && (
            <Button
              variant={pressing ? 'primary' : 'soft'}
              size="sm"
              className={pressing ? 'agd-join' : 'agd-join row-actions'}
              aria-label={COPY.joinName(event.title)}
              onClick={() => openExternal(url)}
            >
              {COPY.join}
            </Button>
          )}
          <span className="agd-menu">{items.length > 0 && <RowActions items={items} />}</span>
        </div>
      </div>

      {live && (
        <div className="agd-progress" aria-hidden="true">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}

      <div id={id} className="agd-details" hidden={!open}>
        {open && <AgendaDetails event={event} today={today} past={past} onEdit={onEdit} />}
      </div>
    </li>
  );
}
