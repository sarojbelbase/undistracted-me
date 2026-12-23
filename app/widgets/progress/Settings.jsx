import { PERIOD_TYPES, CALENDAR_TYPES } from './utils';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { PROGRESS_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

const CALENDAR_PERIODS = new Set(['month', 'year']);

export const Settings = ({ period = 'day', calendar = 'ad', onChange }) => (
  <DialogBody>
    <SegmentedControl
      label={copy.period.label}
      options={PERIOD_TYPES.map(p => ({ label: p.label, value: p.id }))}
      value={period}
      onChange={(v) => onChange('period', v)}
    />
    {CALENDAR_PERIODS.has(period) && (
      <SegmentedControl
        label={copy.calendar.label}
        options={CALENDAR_TYPES.map(c => ({ label: c.label, value: c.id }))}
        value={calendar}
        onChange={(v) => onChange('calendar', v)}
      />
    )}
  </DialogBody>
);
