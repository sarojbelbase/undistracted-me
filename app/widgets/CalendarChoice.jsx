/**
 * Which calendar a widget uses: the one in Settings, or its own.
 *
 *   const calendar = useCalendarChoice(settings.calendar); // 'ad' | 'bs'
 *   <CalendarChoice value={settings.calendar} onChange={(v) => onChange('calendar', v)} />
 *
 * What the widgets stored before ('en', 'gregorian'…) still reads right.
 */
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { SettingsRow } from '../components/ui/SettingsRow';
import { CALENDAR_CHOICE as copy, CALENDAR_NAMES, FOLLOW_SETTINGS } from '../constants/copy';
import { useSettingsStore } from '../store/useSettingsStore';

const NEPALI = new Set(['bs', 'ne', 'bikramSambat']);
export const SAME_AS_SETTINGS = 'system';

const kind = (value) => (NEPALI.has(value) ? 'bs' : 'ad');

export function useCalendarChoice(value) {
  const inSettings = useSettingsStore((s) => s.dateFormat);
  return kind(value === SAME_AS_SETTINGS ? inSettings : value);
}

const OPTIONS = [
  { value: SAME_AS_SETTINGS, label: FOLLOW_SETTINGS },
  { value: 'ad', label: CALENDAR_NAMES.ad },
  { value: 'bs', label: CALENDAR_NAMES.bs },
];

/** The row for it in the widget's settings. `description` when the widget needs its own words. */
export const CalendarChoice = ({ value, onChange, description = copy.description }) => (
  <SettingsRow label={copy.label} description={description}>
    <SegmentedControl
      ariaLabel={copy.label}
      inline
      size="sm"
      options={OPTIONS}
      value={value === SAME_AS_SETTINGS ? value : kind(value)}
      onChange={onChange}
    />
  </SettingsRow>
);
