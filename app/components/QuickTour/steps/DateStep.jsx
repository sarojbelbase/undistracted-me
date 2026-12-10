/**
 * Step 2, Date: how this person reads dates and the clock. Applied LIVE.
 *
 * Same contract as Look: it is the preview, it is reversible in Settings >
 * Date and time, and Skip keeps what is showing. The card shows today in the
 * chosen calendar, with the other one underneath, so the choice is visible
 * before it is made: nobody has to know what "Bikram Sambat" looks like to
 * pick it. When the calendar flips, the numbers slide in rather than jump.
 */
import { useMemo } from 'react';
import { useSettingsStore } from '../../../store/useSettingsStore';
import { LANGUAGES } from '../../../constants';
import { getDateParts } from '../../../widgets/dateToday/utils';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { StepHeader } from '../StepHeader';

const CALENDARS = [
  { label: 'Gregorian (CE)', value: 'gregorian' },
  { label: 'Bikram Sambat (BS)', value: 'bikramSambat' },
];
const CLOCKS = [
  { label: '24-hour', value: '24h' },
  { label: '12-hour', value: '12h' },
];

export function DateStep() {
  const dateFormat = useSettingsStore((s) => s.dateFormat) || 'gregorian';
  const setDateFormat = useSettingsStore((s) => s.setDateFormat);
  const clockFormat = useSettingsStore((s) => s.clockFormat) || '24h';
  const setClockFormat = useSettingsStore((s) => s.setClockFormat);

  const ce = useMemo(() => getDateParts(LANGUAGES.en), []);
  const bs = useMemo(() => getDateParts(LANGUAGES.ne), []);
  const isBS = dateFormat === 'bikramSambat';
  const main = isBS ? bs : ce;
  const other = isBS ? ce : bs;

  const time = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: clockFormat === '12h',
  });

  return (
    <div className="qt2-step">
      <StepHeader
        title="How do you read dates?"
        subtitle="Pick the one you use every day. The other stays one setting away."
      />

      <div className="qt2-preview qt2-preview--date" aria-hidden="true">
        <div key={dateFormat} className="qt2-swap">
          <p className="qt2-preview__time">
            {main.day} {main.month}
          </p>
          <p className="qt2-preview__date">
            {main.weekday}, {main.year} · also {other.day} {other.month} {other.year} {isBS ? 'CE' : 'BS'}
          </p>
        </div>
        <span key={clockFormat + time} className="qt2-preview__chip qt2-swap">
          {time}
        </span>
      </div>

      <div className="qt2-field qt2-field--split">
        <div>
          <p className="qt2-field__label">Calendar</p>
          <SegmentedControl ariaLabel="Date calendar" options={CALENDARS} value={dateFormat} onChange={setDateFormat} size="md" />
        </div>
        <div>
          <p className="qt2-field__label">Clock</p>
          <SegmentedControl ariaLabel="Clock format" options={CLOCKS} value={clockFormat} onChange={setClockFormat} size="md" />
        </div>
      </div>
    </div>
  );
}
