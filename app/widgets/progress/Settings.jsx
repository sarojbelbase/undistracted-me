import { PERIOD_TYPES } from './utils';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { DialogBody } from '../../components/ui/StepDialog';
import { CalendarChoice } from '../CalendarChoice';
import { PROGRESS_COPY as copy } from './copy';

const PERIOD_OPTIONS = PERIOD_TYPES.map((p) => ({ label: p.label, value: p.id }));

export const Settings = ({ period = 'day', calendar = 'system', onChange }) => (
  <DialogBody>
    <SettingsRows>
      <SettingsRow label={copy.period.label} description={copy.period.description}>
        <SegmentedControl
          ariaLabel={copy.period.label}
          inline
          size="sm"
          options={PERIOD_OPTIONS}
          value={period}
          onChange={(v) => onChange('period', v)}
        />
      </SettingsRow>
      {/* Every period names a date, the month and the year also count by it. */}
      <CalendarChoice value={calendar} onChange={(v) => onChange('calendar', v)} />
    </SettingsRows>
  </DialogBody>
);
