/** An event in the add dialog (components/ui/UnifiedAddDialog.jsx): its fields and what they are stored as. */
import { useState } from 'react';
import { CalendarEvent } from '../../icons';
import { DraftCard } from '../../components/ui/DraftCard';
import { FieldNote } from '../../components/ui/FieldNote';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { SettingsField } from '../../components/ui/SettingsSection';
import { todayStr } from '../../utilities';
import { EVENTS_COPY } from './copy';
import { LENGTHS, applyDuration, fmt12, formatExplicitDate, getDateOffset, lengthOf } from './utils';

const COPY = EVENTS_COPY.form;

/** The parts of the draft that are stored. An event is today until told otherwise. */
function stored({ date, time, length, endDate, endTime }) {
  const start = { startDate: date || todayStr(), startTime: time };
  if (length === 'none') return { ...start, endDate: '', endTime: '' };
  if (length === 'custom') return { ...start, endDate: endDate || start.startDate, endTime };
  return { ...start, ...applyDuration(start.startDate, time, Number(length)) };
}

const endsEarly = (draft) => {
  if (draft.length !== 'custom') return false;
  const e = stored(draft);
  // A day alone is meant whole, so only a time can be too early on the same day.
  if (!e.endTime || !e.startTime) return e.endDate < e.startDate;
  return `${e.endDate}T${e.endTime}` <= `${e.startDate}T${e.startTime}`;
};

const dayName = (date) => {
  if (date === todayStr()) return COPY.when.today;
  if (date === getDateOffset(1)) return COPY.when.tomorrow;
  return formatExplicitDate(date);
};

/** "Tomorrow at 3:00 PM to 4:00 PM" */
function summary(draft) {
  const e = stored(draft);
  const start = COPY.at(dayName(e.startDate), fmt12(e.startTime));
  if (!e.endTime && e.endDate <= e.startDate) return start;
  const end = e.endDate === e.startDate ? fmt12(e.endTime) : COPY.at(dayName(e.endDate), fmt12(e.endTime));
  return COPY.until(start, end);
}

function When({ draft, set }) {
  const date = draft.date || todayStr();
  const days = { today: todayStr(), tomorrow: getDateOffset(1) };
  const [picking, setPicking] = useState(false); // "Pick a date" while it is still today or tomorrow
  const near = Object.keys(days).find((k) => days[k] === date);

  return (
    <SettingsField label={COPY.when.label}>
      <div className="um-fields">
        <SegmentedControl
          size="md"
          ariaLabel={COPY.when.label}
          options={['today', 'tomorrow', 'other'].map((value) => ({ value, label: COPY.when[value] }))}
          value={picking || !near ? 'other' : near}
          onChange={(value) => {
            setPicking(value === 'other');
            if (days[value]) set({ date: days[value] });
          }}
        />
        <SegmentedDateTime
          mode={picking || !near ? 'datetime' : 'time'}
          date={date}
          time={draft.time}
          onDateChange={(next) => set({ date: next })}
          onTimeChange={(time) => set({ time })}
        />
        {draft.time ? null : <FieldNote>{COPY.when.noTime}</FieldNote>}
      </div>
    </SettingsField>
  );
}

function End({ draft, set }) {
  const custom = draft.length === 'custom';
  const pick = (length) => {
    if (length !== 'custom') return set({ length });
    // Start from the end that was showing or an hour in.
    const start = draft.date || todayStr();
    const from = LENGTHS.includes(draft.length) ? draft.length : '60';
    return set({ length, ...(draft.endDate ? {} : applyDuration(start, draft.time, Number(from))) });
  };

  return (
    <>
      <DraftCard icon={<CalendarEvent size={14} />} title={draft.title.trim() || COPY.newTitle} text={summary(draft)} />
      <SettingsField label={COPY.end.label}>
        <div className="um-fields">
          <SegmentedControl
            size="md"
            ariaLabel={COPY.end.label}
            options={['none', ...LENGTHS, 'custom'].map((value) => ({
              value,
              label: COPY.end[value],
              disabled: !draft.time && LENGTHS.includes(value),
            }))}
            value={draft.length}
            onChange={pick}
          />
          {custom ? (
            <SegmentedDateTime
              ariaLabel={COPY.end.aria}
              date={draft.endDate}
              time={draft.endTime}
              onDateChange={(endDate) => set({ endDate })}
              onTimeChange={(endTime) => set({ endTime })}
            />
          ) : null}
          {endsEarly(draft) ? <FieldNote tone="error">{COPY.end.early}</FieldNote> : null}
          {!draft.time && !custom ? <FieldNote>{COPY.end.needsStart}</FieldNote> : null}
        </div>
      </SettingsField>
    </>
  );
}

export const eventForm = {
  Icon: CalendarEvent,
  copy: COPY,

  draft: (event, initialDate) => ({
    title: event?.title ?? '',
    date: event?.startDate ?? initialDate ?? '',
    time: event?.startTime ?? '',
    length: lengthOf(event),
    endDate: event?.endDate ?? '',
    endTime: event?.endTime ?? '',
  }),

  // What a name can say: a day, a time and where it ends (ui/TitleWithDate.jsx).
  titleWant: 'datetime',
  dateKeys: ['date', 'time', 'endDate', 'endTime'],
  fromTitle: (found, draft) => {
    const date = found.dated || !draft.date ? found.date : draft.date;
    const time = found.time || draft.time;
    if (!found.endTime) return { date, time };
    const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    const end = applyDuration(date, time, (mins(found.endTime) - mins(time) + 1440) % 1440);
    return { date, time, ...end, length: lengthOf({ startDate: date, startTime: time, ...end }) };
  },

  ready: (draft) => !endsEarly(draft),
  When,
  details: { label: COPY.end.step, Content: End, valid: (draft) => !endsEarly(draft) },
  toItem: (draft) => ({ title: draft.title.trim(), ...stored(draft) }),
};
