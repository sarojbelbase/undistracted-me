/**
 * Widgets: how cards sit on the new tab page, as opposed to how they look
 * (Appearance). The settings of one widget stay on that widget's own card.
 *
 * Clean up and Reset are intents: the grid owns the layout and carries them out
 * (see useUIStore).
 */

import { useProfilesStore } from '../../profiles/useProfilesStore';
import { useSettingsStore } from '../../store';
import { useUIStore } from '../../store/useUIStore';
import { Button } from '../ui/Button';
import { ConfirmButton } from '../ui/ConfirmButton';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SettingsRow } from '../ui/SettingsRow';
import { Toggle } from '../ui/Toggle';
import { rowProps } from './copy/read';
import { widgets } from './copy/widgets';

const { rows } = widgets;

/** Default positions everywhere, also in a profile that keeps its own layout. */
const resetLayout = () => {
  const { profiles, activeId, setProfileLayout } = useProfilesStore.getState();
  const own = profiles.find((p) => p.id === activeId)?.widgets?.layouts;
  if (own && Object.keys(own).length) setProfileLayout(activeId, {});
  useUIStore.getState().requestLayoutReset();
};

export const Widgets = () => {
  const arrange = useSettingsStore((s) => (s.layoutArrange === 'compact' ? 'compact' : 'free'));
  const setLayoutArrange = useSettingsStore((s) => s.setLayoutArrange);
  const widgetDim = useSettingsStore((s) => s.widgetDim);
  const setWidgetDim = useSettingsStore((s) => s.setWidgetDim);

  return (
    <div className="settings-stack">
      <div className="settings-rows">
        <SettingsRow {...rowProps(rows, 'arrange-widgets', arrange)}>
          <SegmentedControl
            inline
            size="sm"
            ariaLabel={rows['arrange-widgets'].label}
            options={rows['arrange-widgets'].options}
            value={arrange}
            onChange={setLayoutArrange}
          />
        </SettingsRow>

        <SettingsRow {...rowProps(rows, 'dim-widgets')}>
          <Toggle checked={widgetDim} onChange={setWidgetDim} ariaLabel={rows['dim-widgets'].label} />
        </SettingsRow>

        <SettingsRow {...rowProps(rows, 'clean-up-layout')}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => useUIStore.getState().requestLayoutCleanup()}
          >
            {rows['clean-up-layout'].action}
          </Button>
        </SettingsRow>

        <SettingsRow {...rowProps(rows, 'reset-layout')}>
          <ConfirmButton
            variant="secondary"
            size="sm"
            danger
            label={rows['reset-layout'].label}
            onConfirm={resetLayout}
          >
            {rows['reset-layout'].action}
          </ConfirmButton>
        </SettingsRow>
      </div>
    </div>
  );
};
