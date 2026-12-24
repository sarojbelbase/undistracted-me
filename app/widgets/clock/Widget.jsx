import { useState, useEffect, useCallback, useRef } from 'react';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSettings } from '../useWidgetSettings';
import { lazyPanel } from '../lazyPanel';
import config from './config';
import { getTimeParts, getTimeInZone, loadZones, zonesLoaded } from './utils';
import { onClockTick } from '../../utilities/sharedClock';
import { CLOCK_TIMEZONE_DIVIDER } from '../../theme/canvas';
import { WIDGET_SETTINGS_DEFAULTS } from '../../constants/defaults.js';
import { useWidgetSize } from '../WidgetSizeContext';
import { useClockFormat } from './useClockFormat';

const SettingsPanel = lazyPanel(() => import('./Settings'), 'Settings');
const Settings = SettingsPanel.Component;

const DEFAULT_SETTINGS = WIDGET_SETTINGS_DEFAULTS.clock;

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_SETTINGS);
  const { timezones = [] } = settings;
  const format = useClockFormat(settings.format);

  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 2 && rows === 2;

  const [parts, setParts] = useState(() => getTimeParts(format));
  const [extraTimes, setExtraTimes] = useState([]);

  // Key that fingerprints everything the clock output depends on: the minute
  // boundary (HH:MM drives the time + greeting) plus the format/timezone
  // settings. Used to skip the per-second dayjs().tz() allocations when nothing
  // actually changed.
  const lastKeyRef = useRef('');

  const update = useCallback(() => {
    const d = new Date();
    const minuteKey = d.getHours() * 60 + d.getMinutes();
    const key = `${format}|${timezones.join(',')}|${minuteKey}|${zonesLoaded()}`;
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;

    // Gate on actual change: the clock shows HH:MM (no seconds), so skip the
    // per-second re-render when the formatted time/period/greeting is unchanged.
    setParts((prev) => {
      const next = getTimeParts(format);
      if (
        prev &&
        prev.time === next.time &&
        prev.period === next.period &&
        prev.greeting?.label === next.greeting?.label &&
        prev.weekday === next.weekday
      ) return prev;
      return next;
    });
    // Clamp to the first 2 timezones: out-of-band data (import/legacy) can
    // exceed the settings limit, and the widget must not render 3+ clocks.
    setExtraTimes((prev) => {
      // Wait for the zone names so a label never changes on screen.
      const next = zonesLoaded() ? timezones.slice(0, 2).map((tz) => getTimeInZone(tz, format)) : [];
      if (
        prev.length === next.length &&
        prev.every(
          (p, i) =>
            p.time === next[i].time &&
            p.period === next[i].period &&
            p.label === next[i].label,
        )
      ) return prev;
      return next;
    });
  }, [format, timezones]);

  useEffect(() => onClockTick(update), [update]);
  useEffect(() => {
    if (timezones.length) loadZones().then(update);
  }, [timezones, update]);

  const hasTZ = timezones.length > 0;
  const strip = rows === 1 && cols > 1;
  const settingsContent = <Settings format={settings.format} timezones={timezones} onChange={updateSetting} />;

  // Hours, minutes and AM/PM are one line at every size: it shrinks, it never wraps.
  // role="timer" names it as a time display without a per-minute live region.
  const time = (
    <div
      role="timer"
      aria-label={`Current time ${parts.time}${parts.period ? ' ' + parts.period : ''}`}
      className={`clk-time${parts.period ? ' clk-time--12h' : ''}`}
    >
      <span className="clk-main-time">{parts.time}</span>
      {parts.period && <span className="clk-period">{parts.period}</span>}
    </div>
  );
  const greeting = (
    <p className="clk-greeting">
      <span className="w-sub-soft">{parts.greeting.prefix} </span>
      <span className="w-sub-bold">{parts.greeting.label}</span>
    </p>
  );
  // Extra clocks, under a thin rule.
  const zones = hasTZ && (
    <div className="clk-tz-section" style={{ borderTopColor: CLOCK_TIMEZONE_DIVIDER }}>
      {extraTimes.map(({ time: there, period, label }) => (
        <div key={label} className="clk-tz-item">
          <div className="clk-tz-time-row">
            <span className="clk-tz-time">{there}</span>
            {period && <span className="clk-tz-period">{period}</span>}
          </div>
          <span className="clk-tz-label">{label}</span>
        </div>
      ))}
    </div>
  );

  const shape = strip ? 'strip' : isDefault ? 'card' : 'tile';
  return (
    <BaseWidget
      preload={SettingsPanel.preload}
      className={`clk clk--${shape}${hasTZ ? ' clk--zones' : ''} flex flex-col items-center justify-center`}
      settingsTitle={config.title}
      settingsContent={settingsContent}
      onRemove={onRemove}
    >
      {time}
      {shape === 'card' && greeting}
      {shape === 'card' && zones}
      {shape === 'strip' && (zones || greeting)}
      {shape === 'tile' && <span className="clk-day">{parts.weekday}</span>}
    </BaseWidget>
  );
};
