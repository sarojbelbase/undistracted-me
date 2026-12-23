import { CalendarCheck } from '../../icons';
import { IntegrationRow } from '../../components/ui/IntegrationRow';
import { EVENTS_COPY as copy } from './copy';

export const Settings = () => (
  <IntegrationRow
    icon={<CalendarCheck size={12} />}
    label={copy.google.label}
    description={copy.google.hint}
    privacyLabel={copy.google.privacyFact}
  />
);
