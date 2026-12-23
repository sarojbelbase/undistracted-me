import { useState, useEffect } from 'react';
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

/** The seven days as dots, as wide as the date above them. */
const Week = ({ today, height }) => (
  <span className="um-datestrip__week" style={{ height }} aria-hidden="true">
    {EN_WEEKDAYS.map((day) => (
      <span key={day} className={`um-datestrip__dot${day === today ? ' um-datestrip__dot--today' : ''}`} />
    ))}
  </span>
);

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.dateToday);
  const { language } = settings;
  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 2 && rows === 2;

  const [parts, setParts] = useState(() => getDateParts(language));
  useEffect(() => {
    // Cheap day key of the calendar on show (Nepali: UTC+5:45, no DST. English:
    // the computer's zone), so the per-second tick can short-circuit BEFORE the
    // expensive getDateParts + Nepali conversion runs 86,400×/day for a value
    // that changes once.
    const dayKey = () => {
      if (language !== 'ne') return new Date().toDateString();
      const d = new Date(Date.now() + (5 * 60 + 45) * 60 * 1000);
      return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
    };
    // Starts empty for each language, so switching it redraws the card at once.
    let lastKey = '';
    const tick = () => {
      const key = dayKey();
      if (key === lastKey) return;
      lastKey = key;
      setParts(getDateParts(language));
    };
    return onClockTick(tick);
  }, [language]);

  if (!isDefault) {
    // 2x1: the day on the left, the full date and the week (today lit) beside it.
    const strip = rows === 1 && cols > 1;
    const full = strip && {
      row: true,
      sub: `${parts.month} ${parts.year}`,
      foot: <Week height={6} today={parts.weekday} />,
      ariaLabel: `${parts.weekday}, ${parts.month} ${parts.day}, ${parts.year}`,
    };
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        className="flex flex-col"
        settingsTitle={config.title}
        settingsContent={<Settings id={id} language={language} onChange={updateSetting} />}
        onRemove={onRemove}
      >
        <GlanceTile value={parts.day} label={parts.weekday} sub={parts.month} {...full} />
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
