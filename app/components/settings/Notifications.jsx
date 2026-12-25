/**
 * Notifications: master switch + per-type browser alert toggles.
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { resolveWidgetIcon } from '../../widgets/widgetIcons';
import { LookAwayIcon } from '../../assets/svg/LookAwayIcon';
import { useSettingsStore } from '../../store';
import { NOTIFICATION_TYPES } from '../../constants/notifications';
import { Toggle } from '../../components/ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { IconTile } from '../ui/IconTile';
import { notifications } from './copy/notifications';
import { Locked } from '../ui/Locked';
import { rowProps } from './copy/read';
import { useSettingsLock } from './settingsLock';

const { rows, text } = notifications;

// Widget-backed alert types reuse the shared widget inventory so this list
// never drifts from the widget grid. Look Away is not a widget, so it keeps a
// dedicated glyph.
const NOTIF_WIDGET_ICON = {
  events: 'CalendarEventFill',
  occasion: 'BalloonFill',
  countdown: 'HourglassSplit',
  pomodoro: 'StopwatchFill',
  watcher: 'WatcherIcon',
  subscriptions: 'CreditCard2FrontFill',
};

const NOTIF_ICONS = {
  ...Object.fromEntries(
    Object.entries(NOTIF_WIDGET_ICON).map(([id, name]) => [id, resolveWidgetIcon(name)]),
  ),
  lookaway: LookAwayIcon,
};

export const Notifications = () => {
  const lock = useSettingsLock();
  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled);
  const setNotificationsEnabled = useSettingsStore((s) => s.setNotificationsEnabled);
  const notificationTypes = useSettingsStore((s) => s.notificationTypes);
  const setNotificationType = useSettingsStore((s) => s.setNotificationType);
  const lookAwayEnabled = useSettingsStore((s) => s.lookAwayEnabled);

  return (
    <div className="settings-stack">
      <div className="settings-rows">
        <SettingsRow {...rowProps(rows, 'notifications', notificationsEnabled ? 'on' : 'off')}>
          <Toggle
            checked={notificationsEnabled}
            onChange={setNotificationsEnabled}
            ariaLabel={rows.notifications.label}
          />
        </SettingsRow>
      </div>

      <Locked block when={!notificationsEnabled} name={text.types} {...lock(text.off)}>
        <SettingsSection title={text.types}>
          <div className="settings-rows">
            {NOTIFICATION_TYPES.map(({ id }) => {
              const anchor = `alert-${id}`;
              const active = notificationTypes?.[id] !== false;
              const Icon = NOTIF_ICONS[id];
              return (
                <SettingsRow
                  key={id}
                  {...rowProps(rows, anchor)}
                  icon={(
                    <IconTile size="md" tone={active ? 'accent' : 'neutral'}>
                      {Icon && <Icon size={13} />}
                    </IconTile>
                  )}
                  locked={id === 'lookaway' && notificationsEnabled && !lookAwayEnabled && lock(rows[anchor])}
                >
                  <Toggle
                    checked={active}
                    onChange={(v) => setNotificationType(id, v)}
                    ariaLabel={rows[anchor].label}
                  />
                </SettingsRow>
              );
            })}
          </div>
        </SettingsSection>
      </Locked>
    </div>
  );
};
