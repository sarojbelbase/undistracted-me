import { CalendarCheck } from '../../icons';
import { AccountRow } from '../../components/ui/AccountRow';
import { DialogBody } from '../../components/ui/StepDialog';
import { EVENTS_COPY } from './copy';

export const Settings = () => (
  <DialogBody>
    <AccountRow
      icon={<CalendarCheck size={12} />}
      label={EVENTS_COPY.google.label}
      hint={EVENTS_COPY.google.hint}
    />
  </DialogBody>
);
