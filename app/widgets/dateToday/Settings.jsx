import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { LANGUAGES } from '../../constants';
import { CALENDAR_NAMES } from '../../constants/copy';
import { DATE_TODAY_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

const DATE_FORMAT_OPTIONS = [
  { label: CALENDAR_NAMES.ad, value: LANGUAGES.en },
  { label: CALENDAR_NAMES.bs, value: LANGUAGES.ne },
];

export const Settings = ({ id, language, onChange }) => (
  <DialogBody>
  <SegmentedControl
    label={copy.calendar.label}
    options={DATE_FORMAT_OPTIONS}
    value={language}
    onChange={(v) => onChange('language', v)}
  />
  </DialogBody>
);
