import { SettingsRows } from '../../components/ui/SettingsRow';
import { DialogBody } from '../../components/ui/StepDialog';
import { LANGUAGES } from '../../constants';
import { CalendarChoice } from '../CalendarChoice';

/** The key is older than the choice: it keeps the values it always had. */
const STORED = { ad: LANGUAGES.en, bs: LANGUAGES.ne };

export const Settings = ({ language, onChange }) => (
  <DialogBody>
    <SettingsRows>
      <CalendarChoice value={language} onChange={(v) => onChange('language', STORED[v] ?? v)} />
    </SettingsRows>
  </DialogBody>
);
