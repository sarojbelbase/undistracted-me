/**
 * General: Launch mode and Look Away settings.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 */

import { useSettingsStore } from '../../store';
import { useUIStore } from '../../store/useUIStore';
import { Divider } from '../ui/Divider';
import { Button } from '../ui/Button';
import { Toggle } from '../../components/ui/Toggle';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow } from '../ui/SettingsRow';
import { useState, useRef, useEffect } from 'react';

const SectionLabel = ({ children }) => (
  <p style={{
    fontSize: 10, fontWeight: 700, letterSpacing: '0.09em',
    textTransform: 'uppercase', color: 'var(--w-ink-3)', marginBottom: 8,
  }}>
    {children}
  </p>
);

export const General = ({ onPreviewLookAway }) => {
  // Narrow selectors: avoid re-rendering the whole panel on any single change.
  const defaultView = useSettingsStore((s) => s.defaultView);
  const setDefaultView = useSettingsStore((s) => s.setDefaultView);
  const lookAwayEnabled = useSettingsStore((s) => s.lookAwayEnabled);
  const setLookAwayEnabled = useSettingsStore((s) => s.setLookAwayEnabled);
  const lookAwayInterval = useSettingsStore((s) => s.lookAwayInterval);
  const setLookAwayInterval = useSettingsStore((s) => s.setLookAwayInterval);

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Header row */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <SectionLabel>Look Away</SectionLabel>
            <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', marginTop: -4, lineHeight: '1.4' }}>
              Reminds you to rest your eyes regularly
            </p>
          </div>
          <Toggle checked={lookAwayEnabled} onChange={setLookAwayEnabled} ariaLabel="Look Away" />
        </div>

        {/* Expanded controls */}
        {lookAwayEnabled && (
          <div style={{
            display: 'flex', flexDirection: 'column', gap: 10,
            padding: 12, borderRadius: 12,
            background: 'var(--panel-bg)',
            border: '1px solid var(--card-border)',
          }}>
            {/* Interval */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--w-ink-3)' }}>Remind every</span>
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
            </div>

            <Divider />

            {/* Preview */}
            {onPreviewLookAway && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--w-ink-3)' }}>Preview</span>
                <Button variant="ghost" size="sm" onClick={onPreviewLookAway}>
                  Preview
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Reset Layout ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <SectionLabel>Reset Layout</SectionLabel>
          <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', marginTop: -4, lineHeight: '1.4' }}>
            Restore widgets to their default positions &amp; sizes
          </p>
        </div>
        <Button
          variant={confirmReset ? 'danger' : 'secondary'}
          size="sm"
          onClick={handleResetLayout}
        >
          {confirmReset ? 'Confirm reset' : 'Reset'}
        </Button>
      </div>

    </div>
  );
};
