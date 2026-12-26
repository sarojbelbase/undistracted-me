/**
 * The calendar, clock and dates-in-names rows of the General tab.
 * These are app-wide preferences: Focus Mode reads them from the same store,
 * so there is no separate copy in the Focus Mode settings.
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { useSettingsStore } from '../../store';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SettingsRow } from '../ui/SettingsRow';
import { Toggle } from '../ui/Toggle';
import { general } from './copy/general';
import { rowProps } from './copy/read';

const { rows } = general;

export const DateTime = () => {
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const setDateFormat = useSettingsStore((s) => s.setDateFormat);
  const clockFormat = useSettingsStore((s) => s.clockFormat);
  const setClockFormat = useSettingsStore((s) => s.setClockFormat);
  const titleDates = useSettingsStore((s) => s.titleDates);
  const setTitleDates = useSettingsStore((s) => s.setTitleDates);

  return (
    <div className="settings-rows">
      <SettingsRow {...rowProps(rows, 'calendar')}>
        <SegmentedControl
          inline
          size="sm"
          ariaLabel={rows.calendar.label}
          options={rows.calendar.options}
          value={dateFormat || 'gregorian'}
          onChange={setDateFormat}
        />
      </SettingsRow>

      <SettingsRow {...rowProps(rows, 'clock')}>
        <SegmentedControl
          inline
          size="sm"
          ariaLabel={rows.clock.label}
          options={rows.clock.options}
          value={clockFormat || '24h'}
          onChange={setClockFormat}
        />
      </SettingsRow>

      <SettingsRow {...rowProps(rows, 'title-dates')}>
        <Toggle checked={titleDates} onChange={setTitleDates} ariaLabel={rows['title-dates'].label} />
      </SettingsRow>
    </div>
  );
};
