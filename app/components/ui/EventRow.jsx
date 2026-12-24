import { useMemo } from 'react';
import {
  Trash3Fill, Pin, PinFill, PencilFill,
  CameraVideoFill, Calendar3,
} from '../../icons';
import { useFitText, UI_FACE } from '../../hooks/useFitText';
import { RowActions } from './RowActions';
import { fmt12, calcDuration, datePrefixFor, isLiveNow } from '../../widgets/events/utils';

function openExternal(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

const TITLE_FIT = { family: UI_FACE, weight: 600, lineHeight: 1.375, min: 11, max: 13 };

// The Paper style runs a highlighter over the next event. The others leave it.
const NextMark = ({ on, children }) => (on ? <span className="um-mark">{children}</span> : children);

// On a card face the title is fitted to `lines`: a long one gets smaller and
// then ends at a whole word, so one event cannot push itself out of the card.
function FittedTitle({ text, lines, next }) {
  const type = useMemo(() => ({ ...TITLE_FIT, maxLines: lines, height: Infinity }), [lines]);
  const [ref, fit] = useFitText(text, type);
  return (
    <span ref={ref} className="block w-full" title={fit?.shortened ? text : undefined}>
      {/* Unfitted it is still shown: a title of the usual length needs no fit. */}
      <span className="block" style={fit?.style}><NextMark on={next}>{fit?.text ?? text}</NextMark></span>
    </span>
  );
}

function EventTitle({ event, live, titleSz, clickable, lines, next }) {
  const text = lines ? <FittedTitle text={event.title} lines={lines} next={next} /> : event.title;
  const wide = lines ? 'flex-1 min-w-0' : '';
  return (
    <div className="flex items-start gap-2">
      <div className="flex-1 min-w-0 flex items-center gap-1.5">
        {event.htmlLink && !clickable
          ? <a
            href={event.htmlLink}
            target="_blank"
            rel="noreferrer"
            className={`${titleSz} font-semibold leading-snug hover:opacity-80 block transition-opacity ${wide}`}
            style={{ color: live ? 'var(--w-success)' : 'var(--w-accent)' }}
          >{text}</a>
          : <p
            className={`${titleSz} font-semibold leading-snug ${clickable ? 'hover:opacity-80 transition-opacity' : ''} ${wide}`}
            style={{ color: live ? 'var(--w-success)' : clickable ? 'var(--w-accent)' : 'var(--w-ink-1)' }}
          >{text}</p>
        }
      </div>
    </div>
  );
}

function EventMeta({ live, metaParts, endLabel, metaSz }) {
  if (live) {
    return (
      <div className="flex items-center gap-1">
        <span className={`${metaSz} font-semibold`} style={{ color: 'color-mix(in srgb, var(--w-success) 75%, transparent)' }}>
          in progress{endLabel ? ` \u00B7 ends ${endLabel}` : ''}
        </span>
      </div>
    );
  }
  if (metaParts.length === 0) return null;
  // Each part stays whole, with the dot after it, and a narrow row wraps between parts.
  return (
    <div className="flex items-center flex-wrap gap-x-1">
      {metaParts.map((part, i) => (
        <span key={`part-${part.text}`} className={`${metaSz} font-semibold whitespace-nowrap`}>
          <span style={{ color: part.accent ? 'var(--w-accent)' : 'var(--w-ink-5)' }}>{part.text}</span>
          {i < metaParts.length - 1 && (
            <span className="ml-1 select-none" style={{ color: 'var(--w-ink-6)' }}>{'\u00B7'}</span>
          )}
        </span>
      ))}
    </div>
  );
}

/**
 * EventActions: pocket-style primary action + "More actions" menu for an event
 * row. Primary is "Go to Meet" (join now) > "Go to Calendar" (view) > "Edit"
 * (local). The menu holds the rest: Go to Calendar, Go to Meet, Pin/Unpin and
 * Remove (local only). Revealed on hover / keyboard focus via `.row-actions`,
 * kept visible while the menu is open via `--active`.
 */
function EventActions({ event, onOpen, onPin, pinned, pinnedElsewhere, pinLabel, pinElsewhereLabel, onRemove, meetLink, calLink }) {
  const isGcal = event._source === 'gcal';
  const canRemove = !!onRemove && !isGcal;

  const primaryKind = meetLink ? 'meet' : calLink ? 'calendar' : (typeof onOpen === 'function' ? 'edit' : null);

  const menuItems = [];
  if (calLink && primaryKind !== 'calendar') {
    menuItems.push({ label: 'Go to Calendar', icon: <Calendar3 size={13} />, onSelect: () => openExternal(calLink) });
  }
  if (meetLink && primaryKind !== 'meet') {
    menuItems.push({ label: 'Go to Meet', icon: <CameraVideoFill size={13} />, onSelect: () => openExternal(meetLink) });
  }
  if (onPin) {
    if (menuItems.length) menuItems.push({ divider: true });
    if (pinned) {
      menuItems.push({ label: 'Unpin', icon: <PinFill size={13} />, onSelect: onPin });
    } else if (pinnedElsewhere) {
      menuItems.push({ label: pinElsewhereLabel, icon: <PinFill size={13} style={{ color: 'var(--w-ink-5)' }} />, onSelect: onPin });
    } else {
      menuItems.push({ label: pinLabel, icon: <Pin size={13} />, onSelect: onPin });
    }
  }
  if (canRemove) {
    if (menuItems.length) menuItems.push({ divider: true });
    menuItems.push({ label: 'Remove', icon: <Trash3Fill size={13} />, danger: true, onSelect: () => onRemove(event.id) });
  }

  const primary = primaryKind === 'meet'
    ? { label: 'Go to Meet', icon: <CameraVideoFill size={13} />, onClick: () => openExternal(meetLink) }
    : primaryKind === 'calendar'
      ? { label: 'Go to Calendar', icon: <Calendar3 size={13} />, onClick: () => openExternal(calLink) }
      : primaryKind === 'edit'
        ? { label: 'Edit', icon: <PencilFill size={13} />, onClick: () => onOpen(event) }
        : null;

  return <RowActions primary={primary} items={menuItems} />;
}

/**
 * EventRow - reusable event row shared across Events widget, expanded view and Calendar tooltip.
 *
 * Props:
 *  event       - { id, title, htmlLink?, startTime?, endTime?, startDate?, endDate?, meetLink?, _source? }
 *  onRemove    - optional handler; exposes a "Remove" action for local (non-gcal) events
 *  onPin       - optional handler; exposes a pin/unpin action (countdown face)
 *  pinned      - whether the event is currently pinned to the target countdown (default false)
 *  pinnedElsewhere - whether the event is pinned to a *different* countdown than
 *                the target; renders a distinct "pinned elsewhere" state instead
 *                of looking unpinned (default false)
 *  pinLabel    - label for the pin action (default 'Count down to this')
 *  pinElsewhereLabel - label when pinned to another countdown (default 'Pinned to another countdown')
 *  showMeet    - show Meet/Calendar link actions (default true)
 *  showPrefix  - prepend Today/Tomorrow/date prefix to meta row (default true)
 *  showBar     - render the left accent bar (default true); disable in the
 *                expanded list for a cleaner, bar-less pocket look
 *  compact     - compact variant for calendar tooltip - thinner bar, smaller text, no actions
 *  onOpen      - optional handler; makes the row clickable (goes to the event)
 *                and renders the title as accent text instead of a link
 *  next        - this is the next event of a list; the Paper style highlights it
 */
export const EventRow = ({
  event,
  onRemove,
  onPin,
  pinned = false,
  pinnedElsewhere = false,
  pinLabel = 'Count down to this',
  pinElsewhereLabel = 'Pinned to another countdown',
  showMeet = true,
  showPrefix = true,
  showBar = true,
  compact = false,
  onOpen,
  titleLines,
  next = false,
}) => {
  const live = !compact && isLiveNow(event);
  const endLabel = fmt12(event.endTime);
  const startLabel = fmt12(event.startTime);
  const duration = calcDuration(event.startTime, event.endTime, event.startDate, event.endDate);
  const prefix = showPrefix ? datePrefixFor(event.startDate) : null;
  const meetLink = showMeet ? (event.meetLink || null) : null;
  const calLink = event.htmlLink || null;

  const metaParts = [];
  if (!live) {
    if (prefix) metaParts.push({ text: prefix, accent: true });
    if (startLabel) metaParts.push({ text: startLabel });
    if (duration) metaParts.push({ text: duration });
  }

  const SIZE = compact
    ? { bar: 'w-[3.5px]', minH: '24px', title: 'text-[12px]', meta: 'text-[10px]' }
    : { bar: 'w-[6px]', minH: '38px', title: 'text-[13px]', meta: 'text-[11px]' };
  const { bar: barW, minH, title: titleSz, meta: metaSz } = SIZE;

  const clickable = typeof onOpen === 'function';
  const hasActions = !compact && !!(meetLink || calLink || onPin || (onRemove && event._source !== 'gcal'));

  const handleKeyDown = (e) => {
    if (!clickable) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen(event);
    }
  };

  return (
    <div
      className={`relative flex ${showBar ? 'items-stretch gap-3' : 'items-center'} group${clickable ? ' cursor-pointer' : ''}`}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? () => onOpen(event) : undefined}
      onKeyDown={handleKeyDown}
    >

      {/* Accent bar - pulses when live */}
      {showBar && (
        <div
          className={`${barW} rounded-xs shrink-0 self-stretch${live ? ' animate-pulse' : ''}`}
          style={{ backgroundColor: live ? 'var(--w-success)' : 'var(--w-accent)', minHeight: minH }}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">

        {/* Title row */}
        <EventTitle event={event} live={live} titleSz={titleSz} clickable={clickable} lines={titleLines} next={next} />

        {/* Meta: prefix / time / duration  OR  in progress / ends HH:MM */}
        <EventMeta live={live} metaParts={metaParts} endLabel={endLabel} metaSz={metaSz} />
      </div>

      {/* Actions: pocket-style primary + "More actions", revealed on hover */}
      {hasActions && (
        <EventActions
          event={event}
          onOpen={onOpen}
          onPin={onPin}
          pinned={pinned}
          pinnedElsewhere={pinnedElsewhere}
          pinLabel={pinLabel}
          pinElsewhereLabel={pinElsewhereLabel}
          onRemove={onRemove}
          meetLink={meetLink}
          calLink={calLink}
        />
      )}
    </div>
  );
};
