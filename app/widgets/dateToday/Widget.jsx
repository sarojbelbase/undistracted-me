import { useState, useEffect, useRef } from 'react';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSize } from '../WidgetSizeContext';
import { useWidgetSettings } from '../useWidgetSettings';
import { Settings } from './Settings';
import config from './config';
import { WIDGET_SETTINGS_DEFAULTS } from '../../constants/defaults.js';
import { getDateParts, getYearPosition } from './utils';
import { onClockTick } from '../../utilities/sharedClock';

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.dateToday);
  const { language } = settings;
  const { tier } = useWidgetSize();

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

  const short = (v) => v.slice(0, 3);

  let face;
  if (tier === 'xs') {
    // Glance tile: the day number with the weekday under it.
    face = (
      <>
        <span className="w-display" style={{ fontSize: '46cqmin', lineHeight: 1 }}>{parts.day}</span>
        <span className="w-title-soft" style={{ fontSize: '14cqmin' }}>{short(parts.weekday)}</span>
      </>
    );
  } else if (tier === 's') {
    // Strip: day number beside weekday and month.
    face = (
      <div className="flex items-center gap-3 max-w-full min-w-0">
        <span className="w-display" style={{ fontSize: '58cqmin', lineHeight: 1 }}>{parts.day}</span>
        <div className="flex flex-col leading-tight min-w-0">
          <span className="w-title-bold truncate">{parts.weekday}</span>
          <span className="w-title-soft truncate">{parts.month}</span>
        </div>
      </div>
    );
  } else {
    const big = 'min(60cqmin, 40cqw)';
    const { dayOfYear, week } = getYearPosition();
    face = (
      <>
        <div className="flex items-baseline gap-1.5 max-w-full min-w-0">
          <span className="w-title-soft truncate">{parts.weekday}</span>
          <span className="w-title-bold truncate">{parts.month}</span>
        </div>
        <div className="flex items-end">
          <span className="w-display" style={{ fontSize: big }}>{parts.day}</span>
        </div>
        <span className="w-sub-soft text-xs truncate max-w-full">
          {tier === 'm' ? parts.year : `${parts.year} · Week ${week} · Day ${dayOfYear}`}
        </span>
      </>
    );
  }

  return (
    <BaseWidget
      className={`${tier === 'xs' ? 'p-2' : 'p-4'} flex flex-col items-center justify-center`}
      settingsTitle={config.title}
      settingsContent={<Settings id={id} language={language} onChange={updateSetting} />}
      onRemove={onRemove}
    >
      {face}
    </BaseWidget>
  );
};
