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
import { SectionLabel } from './profileVisuals';

// Widget-backed alert types reuse the shared widget inventory so this list
// never drifts from the widget grid. Look Away is not a widget, so it keeps a
// dedicated glyph.
const NOTIF_WIDGET_ICON = {
  events: 'CalendarEventFill',
  occasion: 'BalloonFill',
  countdown: 'HourglassSplit',
  pomodoro: 'StopwatchFill',
  watcher: 'Clipboard2DataFill',
  subscriptions: 'CreditCard2FrontFill',
};

const NOTIF_ICONS = {
  ...Object.fromEntries(
    Object.entries(NOTIF_WIDGET_ICON).map(([id, name]) => [id, resolveWidgetIcon(name)]),
  ),
  lookaway: LookAwayIcon,
};

export const Notifications = () => {
  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled);
  const setNotificationsEnabled = useSettingsStore((s) => s.setNotificationsEnabled);
  const notificationTypes = useSettingsStore((s) => s.notificationTypes);
  const setNotificationType = useSettingsStore((s) => s.setNotificationType);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <SettingsRow
        label="Notifications"
        description="Browser alerts from the extension"
      >
        <Toggle checked={notificationsEnabled} onChange={setNotificationsEnabled} ariaLabel="Notifications" />
      </SettingsRow>

      {notificationsEnabled ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <SectionLabel>Alert types</SectionLabel>
          <div style={{
            display: 'flex', flexDirection: 'column',
            borderRadius: 12,
            border: '1px solid var(--card-border)',
            overflow: 'hidden',
          }}>
            {NOTIFICATION_TYPES.map(({ id, label, description }, i) => {
              const active = notificationTypes?.[id] !== false;
              const isLast = i === NOTIFICATION_TYPES.length - 1;
              const Icon = NOTIF_ICONS[id];
              return (
                <div
                  key={id}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '9px 12px',
                    background: 'var(--panel-bg)',
                    borderBottom: isLast ? 'none' : '1.5px solid var(--w-divider)',
                    transition: 'background 0.14s',
                  }}
                >
                  <div style={{
                    width: 26, height: 26, borderRadius: 7, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: active
                      ? 'color-mix(in srgb, var(--w-accent) 12%, transparent)'
                      : 'rgba(0,0,0,0.04)',
                    color: active ? 'var(--w-accent)' : 'var(--w-ink-5)',
                    transition: 'background 0.2s, color 0.2s',
                  }}>
                    {Icon ? <Icon size={13} /> : null}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{
                      fontSize: 11.5, fontWeight: 600, lineHeight: 1.2,
                      color: active ? 'var(--w-ink-2)' : 'var(--w-ink-4)',
                      transition: 'color 0.2s',
                    }}>
                      {label}
                    </p>
                    <p style={{ fontSize: 10, color: 'var(--w-ink-5)', marginTop: 1, lineHeight: 1.3 }}>
                      {description}
                    </p>
                  </div>

                  <Toggle
                    checked={active}
                    onChange={(v) => setNotificationType(id, v)}
                    ariaLabel={label}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', lineHeight: 1.5 }}>
          Enable notifications to choose which alerts you want to receive.
        </p>
      )}
    </div>
  );
};
