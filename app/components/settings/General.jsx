/**
 * General: what a new tab opens on, the date and clock formats and Look Away
 * breaks. How widgets sit on the page is the Widgets tab.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 */

import { useSettingsStore } from '../../store';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { general } from './copy/general';
import { rowProps } from './copy/read';
import { DateTime } from './DateTime';

const { rows, text } = general;
const launch = rows['launch-mode'];
const lookAway = rows['look-away'];

export const General = ({ onPreviewLookAway }) => {
  // Narrow selectors: avoid re-rendering the whole panel on any single change.
  const defaultView = useSettingsStore((s) => s.defaultView);
  const setDefaultView = useSettingsStore((s) => s.setDefaultView);
  const lookAwayEnabled = useSettingsStore((s) => s.lookAwayEnabled);
  const setLookAwayEnabled = useSettingsStore((s) => s.setLookAwayEnabled);
  const lookAwayInterval = useSettingsStore((s) => s.lookAwayInterval);
  const setLookAwayInterval = useSettingsStore((s) => s.setLookAwayInterval);

  // One control for the switch and the interval. Off keeps the last interval.
  const setLookAway = (value) => {
    if (value !== 'off') setLookAwayInterval(Number(value));
    setLookAwayEnabled(value !== 'off');
  };

  return (
    <div className="settings-stack">
      <div className="settings-rows">

        {/* ── Launch mode ── */}
        <SettingsRow {...rowProps(rows, 'launch-mode', defaultView)}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={launch.label}
            options={launch.options}
            value={defaultView}
            onChange={setDefaultView}
          />
        </SettingsRow>

      </div>

      {/* ── Date and time ── */}
      <SettingsSection title={text.dateAndTime}>
        <DateTime />
      </SettingsSection>

      {/* ── Look Away ── */}
      <SettingsSection title={text.breaks}>
        <div className="settings-rows">
          <SettingsRow {...rowProps(rows, 'look-away')}>
            {lookAwayEnabled && onPreviewLookAway && (
              <Button variant="ghost" size="sm" onClick={onPreviewLookAway}>
                {lookAway.action}
              </Button>
            )}
            <SegmentedControl
              inline
              size="sm"
              ariaLabel={lookAway.label}
              options={lookAway.options}
              value={lookAwayEnabled ? String(lookAwayInterval) : 'off'}
              onChange={setLookAway}
            />
          </SettingsRow>
        </div>
      </SettingsSection>
    </div>
  );
};
