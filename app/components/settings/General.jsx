/**
 * General: Launch mode and Look Away settings.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 */

import { useSettingsStore } from '../../store';
import { useUIStore } from '../../store/useUIStore';
import { Button } from '../ui/Button';
import { Toggle } from '../../components/ui/Toggle';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow } from '../ui/SettingsRow';
import { useState, useRef, useEffect } from 'react';

export const General = ({ onPreviewLookAway }) => {
  // Narrow selectors: avoid re-rendering the whole panel on any single change.
  const defaultView = useSettingsStore((s) => s.defaultView);
  const setDefaultView = useSettingsStore((s) => s.setDefaultView);
  const lookAwayEnabled = useSettingsStore((s) => s.lookAwayEnabled);
  const setLookAwayEnabled = useSettingsStore((s) => s.setLookAwayEnabled);
  const lookAwayInterval = useSettingsStore((s) => s.lookAwayInterval);
  const setLookAwayInterval = useSettingsStore((s) => s.setLookAwayInterval);
  const layoutArrange = useSettingsStore((s) => s.layoutArrange);
  const setLayoutArrange = useSettingsStore((s) => s.setLayoutArrange);

  // Two-step confirm for the destructive "Reset layout" action: first click arms
  // it, second click executes; auto-disarms after 3s.
  const [confirmReset, setConfirmReset] = useState(false);
  const confirmTimerRef = useRef(null);
  // Clear the auto-disarm timer if the panel unmounts while "Confirm reset" shows.
  useEffect(() => () => clearTimeout(confirmTimerRef.current), []);
  const handleResetLayout = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      confirmTimerRef.current = setTimeout(() => setConfirmReset(false), 3000);
      return;
    }
    clearTimeout(confirmTimerRef.current);
    setConfirmReset(false);
    useUIStore.getState().requestLayoutReset();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>

      {/* ── Launch Mode ── */}
      <SettingsRow
        label="Launch Mode"
        description={{
          canvas: 'Widgets & content on every new tab',
          note: 'A distraction-free note on every new tab',
          focus: 'Distraction-free sessions',
        }[defaultView]}
      >
        <SegmentedControl
          inline
          size="sm"
          ariaLabel="Launch Mode"
          options={[
            { value: 'canvas', label: 'Canvas' },
            { value: 'note', label: 'Note' },
            { value: 'focus', label: 'Focus' },
          ]}
          value={defaultView}
          onChange={setDefaultView}
        />
      </SettingsRow>

      {/* ── Look Away ── */}
      <SettingsRow label="Look Away" description="Reminds you to rest your eyes regularly">
        <Toggle checked={lookAwayEnabled} onChange={setLookAwayEnabled} ariaLabel="Look Away" />
      </SettingsRow>

      {lookAwayEnabled && (
        <>
          <SettingsRow label="Remind every" description="How often to pause">
            <SegmentedControl
              ariaLabel="Remind every"
              inline
              size="sm"
              options={[
                { value: '20', label: '20m' },
                { value: '30', label: '30m' },
                { value: '60', label: '1 hr' },
              ]}
              value={String(lookAwayInterval)}
              onChange={(v) => setLookAwayInterval(Number(v))}
            />
          </SettingsRow>

          {onPreviewLookAway && (
            <SettingsRow label="Preview" description="See a look-away reminder now">
              <Button variant="ghost" size="sm" onClick={onPreviewLookAway}>
                Preview
              </Button>
            </SettingsRow>
          )}
        </>
      )}

      {/* ── Widget arrangement ── */}
      <SettingsRow
        label="Arrange widgets"
        description={{
          free: 'Widgets stay exactly where you drop them',
          compact: 'Widgets slide together after every move, leaving no gaps',
        }[layoutArrange] ?? 'Widgets stay exactly where you drop them'}
      >
        <SegmentedControl
          inline
          size="sm"
          ariaLabel="Arrange widgets"
          options={[
            { value: 'free', label: 'Free' },
            { value: 'compact', label: 'Keep together' },
          ]}
          value={layoutArrange === 'compact' ? 'compact' : 'free'}
          onChange={setLayoutArrange}
        />
      </SettingsRow>

      <SettingsRow label="Clean up" description="Pack widgets together once, keeping their order">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => useUIStore.getState().requestLayoutCleanup()}
        >
          Clean up
        </Button>
      </SettingsRow>

      {/* ── Reset Layout ── */}
      <SettingsRow label="Reset layout" description="Restore widgets to their default positions and sizes">
        <Button
          variant={confirmReset ? 'danger' : 'secondary'}
          size="sm"
          onClick={handleResetLayout}
        >
          {confirmReset ? 'Confirm reset' : 'Reset'}
        </Button>
      </SettingsRow>

    </div>
  );
};
