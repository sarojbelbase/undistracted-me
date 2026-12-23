/**
 * Notes widget settings: the "⋯ → Settings" panel for the Notes widget.
 *
 * These settings drive the Note Mode full-screen top bar (weather + clock +
 * date), which reads the same per-widget settings slot for widgetId "notes".
 */

import { Toggle } from '../../components/ui/Toggle';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsHeading } from '../../components/ui/SettingsSection';
import { NOTES_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

const ToggleRow = ({ label, checked, onChange, ariaLabel }) => (
  <div style={{
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
  }}>
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--w-ink-1)', lineHeight: '1.3' }}>
        {label}
      </div>
    </div>
    <Toggle checked={checked} onChange={onChange} ariaLabel={ariaLabel} />
  </div>
);

export const Settings = ({ id, showClock, showWeather, dateFormat, onChange }) => (
  <DialogBody>
    <SettingsHeading>{copy.section}</SettingsHeading>
    <ToggleRow
      label={copy.clock.label}
      checked={showClock}
      onChange={(v) => onChange('showClock', v)}
      ariaLabel={copy.clock.label}
    />
    <ToggleRow
      label={copy.weather.label}
      checked={showWeather}
      onChange={(v) => onChange('showWeather', v)}
      ariaLabel={copy.weather.label}
    />
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span className="w-label">{copy.calendar.label}</span>
      <SegmentedControl
        ariaLabel={copy.calendar.label}
        options={copy.calendar.options}
        value={dateFormat || 'gregorian'}
        onChange={(v) => onChange('dateFormat', v)}
      />
    </div>
  </DialogBody>
);
