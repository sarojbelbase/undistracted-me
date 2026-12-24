/**
 * Notes widget settings. They drive the top bar of Note Mode, which reads the
 * same per-widget settings slot (widget id "notes").
 */

import { Toggle } from '../../components/ui/Toggle';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { SettingsHeading } from '../../components/ui/SettingsSection';
import { DialogBody } from '../../components/ui/StepDialog';
import { CalendarChoice } from '../CalendarChoice';
import { NOTES_COPY as copy } from './copy';

/** The key is older than the choice: it keeps the values it always had. */
const STORED = { ad: 'gregorian', bs: 'bikramSambat' };

export const Settings = ({ showClock, showWeather, dateFormat = 'system', onChange }) => (
  <DialogBody>
    <div className="flex flex-col gap-3">
      <SettingsHeading>{copy.section}</SettingsHeading>
      <SettingsRows>
        <SettingsRow label={copy.clock.label} description={copy.clock.description}>
          <Toggle checked={showClock} onChange={(v) => onChange('showClock', v)} ariaLabel={copy.clock.label} />
        </SettingsRow>
        {/* The calendar only names the date, so it goes when the date does. */}
        {showClock && <CalendarChoice value={dateFormat} onChange={(v) => onChange('dateFormat', STORED[v] ?? v)} />}
        <SettingsRow label={copy.weather.label} description={copy.weather.description}>
          <Toggle checked={showWeather} onChange={(v) => onChange('showWeather', v)} ariaLabel={copy.weather.label} />
        </SettingsRow>
      </SettingsRows>
    </div>
  </DialogBody>
);
