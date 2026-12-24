import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { Toggle } from '../../components/ui/Toggle';
import { DialogBody } from '../../components/ui/StepDialog';
import { CalendarChoice } from '../CalendarChoice';
import { CALENDAR_COPY as copy } from './copy';

export const Settings = ({ calendarType, showHolidays, showOtherDate, onChange }) => (
  <DialogBody>
    <SettingsRows>
      <CalendarChoice value={calendarType} onChange={(v) => onChange('calendarType', v)} />
      <SettingsRow label={copy.holidays.label} description={copy.holidays.description}>
        <Toggle checked={showHolidays} onChange={(v) => onChange('showHolidays', v)} ariaLabel={copy.holidays.label} />
      </SettingsRow>
      <SettingsRow label={copy.otherDate.label} description={copy.otherDate.description}>
        <Toggle checked={!!showOtherDate} onChange={(v) => onChange('showOtherDate', v)} ariaLabel={copy.otherDate.label} />
      </SettingsRow>
    </SettingsRows>
  </DialogBody>
);
