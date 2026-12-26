/** Everything about one event, opened under its row. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowUpRight, BoxArrowUpRight, CameraVideoFill, Check2, CheckCircleLine, Clock, Copy,
  FileEarmarkText, GeoAlt, ListUl, Pencil, PeopleFill, QuestionCircleFill, SlashCircleLine,
} from '../../icons';
import { Button } from '../../components/ui/Button';
import { openExternal } from '../../components/ui/eventActions';
import { textParts, webUrl } from '../../utilities/calendarEvent';
import { calcDuration, fmt12 } from './utils';
import { dateOf, spanOf } from './agendaModel';
import { callUrl, placeOf } from './agendaText';
import { EVENTS_COPY } from './copy';

const COPY = EVENTS_COPY.agenda;
const LINES = 6;
const STATUS_ICONS = { yes: CheckCircleLine, maybe: QuestionCircleFill, waiting: Clock, no: SlashCircleLine };

const mapsLink = (place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;

const Link = ({ href, children }) => (
  <a className="agd-link" href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

const Block = ({ icon: Icon, label, children }) => (
  <div className="agd-block">
    <span className="agd-block__icon" aria-hidden="true"><Icon size={14} /></span>
    <div className="agd-block__body">
      {label && <span className="um-sr-only">{label}: </span>}
      {children}
    </div>
  </div>
);

const whenWords = (event, today) => {
  const { first, last, allDay, days } = spanOf(event, today);
  const day = (value, long) => dateOf(value).toLocaleDateString('en-US', {
    weekday: long ? 'long' : 'short',
    month: long ? 'long' : 'short',
    day: 'numeric',
    ...(value.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
  });
  if (allDay) {
    if (days === 1) return [day(first, true), COPY.allDay];
    return [`${day(first)} to ${day(last)}`, `${COPY.allDay}, ${COPY.days(days)}`];
  }
  const start = fmt12(event.startTime);
  const end = fmt12(event.endTime);
  if (days > 1) return [[`${day(first)}, ${start} to ${day(last)}`, end].filter(Boolean).join(', ')];
  if (!end) return [day(first, true), start];
  const length = calcDuration(event.startTime, event.endTime, event.startDate, event.endDate);
  return [day(first, true), [`${start} to ${end}`, length].filter(Boolean).join(', ')];
};

function CopyLink({ url }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = () => navigator.clipboard?.writeText(url).then(() => setCopied(true), () => {});
  return (
    <Button variant="ghost" size="sm" onClick={copy}>
      {copied ? <Check2 size={13} /> : <Copy size={13} />}
      <span aria-live="polite">{copied ? COPY.copied : COPY.copyLink}</span>
    </Button>
  );
}

function Guests({ event }) {
  const { people, peopleCount: count } = event;
  const summary = ['yes', 'maybe', 'waiting', 'no']
    .filter((status) => count[status])
    .map((status) => `${count[status]} ${COPY.counts[status]}`)
    .join(', ');
  const rest = count.all - people.length;
  return (
    <Block icon={PeopleFill}>
      <div className="agd-strong">{count.omitted ? COPY.guestList : COPY.guests(count.all)}</div>
      <div className="agd-quiet">{count.omitted ? COPY.shortList : summary}</div>
      <ul className="agd-people">
        {people.map((person, i) => {
          const Icon = STATUS_ICONS[person.status];
          const notes = [
            person.me && COPY.you,
            i === 0 && event.organizer === person.name && COPY.organizer,
            person.optional && COPY.optional,
          ].filter(Boolean).join(', ');
          return (
            <li key={`${person.name}-${i}`} className="agd-person">
              <span className={`agd-person__name${person.status === 'no' ? ' agd-person__name--no' : ''}`}>{person.name}</span>
              <span className="agd-person__notes">{notes}</span>
              <span className={`agd-person__answer agd-person__answer--${person.status}`}>
                <Icon size={12} aria-hidden="true" />
                {COPY.answers[person.status]}
              </span>
            </li>
          );
        })}
      </ul>
      {rest > 0 && <div className="agd-quiet">{COPY.others(rest)}</div>}
    </Block>
  );
}

function Description({ parts }) {
  const ref = useRef(null);
  const [long, setLong] = useState(false);
  const [all, setAll] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !all) setLong(el.scrollHeight > el.clientHeight + 1);
  }, [parts, all]);
  return (
    <Block icon={ListUl} label={COPY.about}>
      <div ref={ref} className={`agd-about${all ? '' : ' agd-about--clamped'}`} style={{ '--agd-lines': LINES }}>
        {parts.map((part, i) => (part.href
          ? <Link key={i} href={part.href}>{part.text}</Link>
          : <span key={i}>{part.text}</span>))}
      </div>
      {long && (
        <Button variant="bare" className="agd-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? COPY.showLess : COPY.showMore}
        </Button>
      )}
    </Block>
  );
}

export function AgendaDetails({ event, today, past, onEdit }) {
  const own = event._source !== 'gcal';
  const place = placeOf(event);
  const url = callUrl(event);
  const address = webUrl(event.location);
  const about = textParts(event.description);
  const page = !own && webUrl(event.htmlLink);
  const organizerListed = event.people?.some((person) => person.name === event.organizer);
  const [day, time] = whenWords(event, today);
  const notes = [event.tentative && COPY.tentative, event.repeats && COPY.repeats].filter(Boolean).join(', ');

  return (
    <div className="agd-details__inner">
      <Block icon={Clock}>
        <div className="agd-strong">{day}</div>
        {time && <div>{time}</div>}
        {notes && <div className="agd-quiet">{notes}</div>}
      </Block>

      {(place || (address && address !== url)) && (
        <Block icon={GeoAlt} label={COPY.place}>
          <Link href={place ? mapsLink(place) : address}>
            {place || address}
            <ArrowUpRight size={11} aria-hidden="true" />
          </Link>
        </Block>
      )}

      {url && (
        <Block icon={CameraVideoFill} label={COPY.call}>
          <div className="agd-strong">{event.call?.name || 'Google Meet'}</div>
          <div className="agd-quiet agd-url">{url.replace(/^https?:\/\//, '')}</div>
          <div className="agd-buttons">
            <Button variant={past || event.answer === 'no' ? 'secondary' : 'primary'} size="sm" onClick={() => openExternal(url)}>{COPY.join}</Button>
            <CopyLink url={url} />
          </div>
        </Block>
      )}

      {event.people?.length > 0 && <Guests event={event} />}
      {event.organizer && !organizerListed && (
        <Block icon={PeopleFill}>
          <div>{event.organizer}</div>
          <div className="agd-quiet">{COPY.organizer}</div>
        </Block>
      )}

      {about.length > 0 && <Description parts={about} />}

      {event.files > 0 && (
        <Block icon={FileEarmarkText}>
          <div>{COPY.files(event.files)}</div>
        </Block>
      )}

      {(page || own) && (
        <div className="agd-details__foot">
          {page ? (
            <a className="agd-link agd-link--open" href={page} target="_blank" rel="noopener noreferrer">
              <BoxArrowUpRight size={12} aria-hidden="true" />
              {COPY.open}
            </a>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => onEdit(event)}>
              <Pencil size={12} />
              {COPY.edit}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
