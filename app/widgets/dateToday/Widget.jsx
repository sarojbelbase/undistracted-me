import { useState, useEffect, useRef } from 'react';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSettings } from '../useWidgetSettings';
import { lazyPanel } from '../lazyPanel';
import config from './config';
import { WIDGET_SETTINGS_DEFAULTS } from '../../constants/defaults.js';
import { getDateParts, EN_WEEKDAYS } from './utils';
import { onClockTick } from '../../utilities/sharedClock';
import { useWidgetSize } from '../WidgetSizeContext';
import { GlanceTile } from '../../components/ui/GlanceTile';

const SettingsPanel = lazyPanel(() => import('./Settings'), 'Settings');
const Settings = SettingsPanel.Component;

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.dateToday);
  const { language } = settings;
  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 2 && rows === 2;

  const [parts, setParts] = useState(() => getDateParts(language));
  // Tracks the last rendered date key so we only re-render when the day actually
  // rolls over: onClockTick fires every second, but the date changes once/day.
  const lastKeyRef = useRef('');

  useEffect(() => {
    // Cheap Nepal-calendar-date key (Asia/Kathmandu is UTC+5:45, no DST) so the
    // per-second tick can short-circuit BEFORE the expensive getDateParts +
    // Nepali conversion runs 86,400×/day for a value that changes once.
    const nepalDateKey = () => {
      const d = new Date(Date.now() + (5 * 60 + 45) * 60 * 1000);
      return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
    };
    const tick = () => {
      const key = nepalDateKey();
      if (key === lastKeyRef.current) return;
      lastKeyRef.current = key;
      setParts(getDateParts(language));
    };
    tick();
    return onClockTick(tick);
  }, [language]);

  if (!isDefault) {
    const strip = rows === 1 && cols > 1;
    if (strip) {
      // 2x1: the day on the left, the full date and the week (today lit) beside it.
      const weekdayIdx = EN_WEEKDAYS.indexOf(parts.weekday);
      return (
        <BaseWidget
          preload={SettingsPanel.preload}
          className="flex flex-col"
          settingsTitle={config.title}
          settingsContent={<Settings id={id} language={language} onChange={updateSetting} />}
          onRemove={onRemove}
        >
          <div className="um-datestrip" role="img" aria-label={`${parts.weekday}, ${parts.month} ${parts.day}, ${parts.year}`}>
            <span className="um-datestrip__day">{parts.day}</span>
            <span className="um-datestrip__text">
              <span className="um-datestrip__weekday">{parts.weekday}</span>
              <span className="um-datestrip__month">{parts.month} {parts.year}</span>
              <span className="um-datestrip__week" aria-hidden="true">
                {EN_WEEKDAYS.map((w, i) => (
                  <span key={w} className={`um-datestrip__dot${i === weekdayIdx ? ' um-datestrip__dot--today' : ''}`} />
                ))}
              </span>
            </span>
          </div>
        </BaseWidget>
      );
    }
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        className="flex flex-col"
        settingsTitle={config.title}
        settingsContent={<Settings id={id} language={language} onChange={updateSetting} />}
        onRemove={onRemove}
      >
        <GlanceTile row={strip} value={parts.day} label={parts.weekday} sub={parts.month} />
      </BaseWidget>
    );
  }

  return (
    <BaseWidget
      preload={SettingsPanel.preload}
      className="p-4 flex flex-col items-center justify-center"
      settingsTitle={config.title}
      settingsContent={<Settings id={id} language={language} onChange={updateSetting} />}
      onRemove={onRemove}
    >
      <div className="flex items-baseline gap-1.5">
        <span className="w-title-soft">{parts.weekday}</span>
        <span className="w-title-bold">{parts.month}</span>
      </div>
      <div className="flex items-end">
        <span className="w-display text-[clamp(4rem,9vw,7rem)]">
          {parts.day}
        </span>
      </div>
    </BaseWidget>
  );
};
