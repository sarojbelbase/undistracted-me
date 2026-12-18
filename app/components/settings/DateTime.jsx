/**
 * Date & time: global calendar and clock format.
 * These are app-wide preferences: Focus Mode reads them from the same store,
 * so there is no longer a separate copy in the Focus Mode settings.
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { useSettingsStore } from '../../store';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SettingsRow } from '../ui/SettingsRow';

const DATE_OPTIONS = [
  { label: 'CE', value: 'gregorian' },
  { label: 'BS', value: 'bikramSambat' },
];
const CLOCK_OPTIONS = [
  { label: '24h', value: '24h' },
  { label: '12h', value: '12h' },
];

export const DateTime = () => {
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const setDateFormat = useSettingsStore((s) => s.setDateFormat);
  const clockFormat = useSettingsStore((s) => s.clockFormat);
  const setClockFormat = useSettingsStore((s) => s.setClockFormat);

  return (
    <div className="settings-stack">
      <div className="settings-rows">
        <SettingsRow
          label="Calendar"
          description="Common Era or Bikram Sambat"
        >
          <SegmentedControl
            inline
            size="sm"
            ariaLabel="Calendar"
            options={DATE_OPTIONS}
            value={dateFormat || 'gregorian'}
            onChange={setDateFormat}
          />
        </SettingsRow>

        <SettingsRow
          label="Clock"
          description="24-hour or 12-hour"
        >
          <SegmentedControl
            inline
            size="sm"
            ariaLabel="Clock"
            options={CLOCK_OPTIONS}
            value={clockFormat || '24h'}
            onChange={setClockFormat}
          />
        </SettingsRow>
      </div>
    </div>
  );
};
