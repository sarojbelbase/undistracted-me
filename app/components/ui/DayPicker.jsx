/**
 * DayPicker: pick the days of the week something runs on.
 *
 * Seven toggle buttons, Sunday first. A picked day is filled with the accent, a
 * day that is off keeps the quiet outlined look, so the selection reads at a
 * glance in every card style. Used by the routine schedule.
 *
 * Props:
 *   value     - number[]; picked days, 0 is Sunday
 *   onChange  - (days: number[]) => void; a new array in week order
 *   disabled  - bool; greys out the whole row
 *   ariaLabel - name of the group (default "Days")
 */
import { Button } from './Button';

export const WEEKDAYS = [
  { value: 0, short: 'Sun', long: 'Sunday' },
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
];

/** Add or remove a day, kept in week order. Never changes the array passed in. */
const toggleDay = (days, day) =>
  days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);

export const DayPicker = ({ value, onChange, disabled = false, ariaLabel = 'Days' }) => {
  const picked = Array.isArray(value) ? value : [];

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}
    >
      {WEEKDAYS.map((day) => {
        const on = picked.includes(day.value);
        return (
          <Button
            key={day.value}
            size="sm"
            variant={on ? 'primary' : 'secondary'}
            aria-pressed={on}
            aria-label={day.long}
            disabled={disabled}
            onClick={() => onChange(toggleDay(picked, day.value))}
            style={{ padding: 0 }}
          >
            {day.short}
          </Button>
        );
      })}
    </div>
  );
};

export default DayPicker;
