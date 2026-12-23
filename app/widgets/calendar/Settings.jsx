import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { CALENDAR_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

export const Settings = ({ id, calendarType, showHolidays, onChange }) => (
  <DialogBody>
    <SegmentedControl
      label={copy.calendar.label}
      options={copy.calendar.options}
      value={calendarType}
      onChange={(v) => onChange('calendarType', v)}
    />

    <SegmentedControl
      label={copy.holidays.label}
      options={copy.holidays.options}
      value={showHolidays}
      onChange={(v) => onChange('showHolidays', v)}
    />
  </DialogBody>
);
