import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { LANGUAGES } from '../../constants';
import { CALENDAR_NAMES } from '../../constants/copy';
import { DATE_TODAY_COPY as copy } from './copy';

const DATE_FORMAT_OPTIONS = [
  { label: CALENDAR_NAMES.ad, value: LANGUAGES.en },
  { label: CALENDAR_NAMES.bs, value: LANGUAGES.ne },
];

export const Settings = ({ id, language, onChange }) => (
  <SegmentedControl
    label={copy.calendar.label}
    options={DATE_FORMAT_OPTIONS}
    value={language}
    onChange={(v) => onChange('language', v)}
  />
);
