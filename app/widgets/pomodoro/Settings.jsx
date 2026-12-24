import { useWidgetSettings } from '../useWidgetSettings';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { DialogBody } from '../../components/ui/StepDialog';
import { Toggle } from '../../components/ui/Toggle';
import { BREAK_OPTIONS, DEFAULT_SETTINGS } from './constants';
import { POMODORO_COPY } from './copy';

const COPY = POMODORO_COPY.settings;
const BREAKS = BREAK_OPTIONS.map((o) => ({ label: o.label, value: o.mins }));

/** Pomodoro's settings: what you hear and what comes after a session. */
export const PomodoroSettings = ({ id }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_SETTINGS);
  const toggle = (key, copy) => (
    <SettingsRow {...copy}>
      <Toggle checked={Boolean(settings[key])} onChange={(on) => updateSetting(key, on)} ariaLabel={copy.label} />
    </SettingsRow>
  );

  return (
    <DialogBody>
      <SettingsRows>
        {toggle('soundEnabled', COPY.sound)}
        {toggle('rainSound', COPY.rain)}
        {toggle('autoBreak', COPY.breaks)}
        {settings.autoBreak ? (
          <SettingsRow {...COPY.breakLength}>
            <SegmentedControl
              inline
              size="sm"
              ariaLabel={COPY.breakLength.label}
              options={BREAKS}
              value={settings.breakDuration}
              onChange={(minutes) => updateSetting('breakDuration', minutes)}
            />
          </SettingsRow>
        ) : null}
      </SettingsRows>
    </DialogBody>
  );
};
