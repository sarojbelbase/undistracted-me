/**
 * General: Launch mode and Look Away settings.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 */

import { useSettingsStore } from '../../store';
import { useUIStore } from '../../store/useUIStore';
import { Button } from '../ui/Button';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Toggle } from '../../components/ui/Toggle';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsRow } from '../ui/SettingsRow';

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

  return (
    <div className="settings-stack">
      <div className="settings-rows">

        {/* ── Launch mode ── */}
        <SettingsRow
          label="Launch mode"
          description={{
            canvas: 'Widgets on every new tab',
            note: 'A blank note on every new tab',
            focus: 'Focus Mode on every new tab',
          }[defaultView]}
        >
          <SegmentedControl
            inline
            size="sm"
            ariaLabel="Launch mode"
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
        <SettingsRow label="Look Away" description="A short break reminder for your eyes">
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
            compact: 'Widgets close gaps after every move',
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
          <ConfirmButton
            variant="secondary"
            size="sm"
            danger
            label="Reset layout"
            onConfirm={() => useUIStore.getState().requestLayoutReset()}
          >
            Reset
          </ConfirmButton>
        </SettingsRow>

      </div>
    </div>
  );
};
