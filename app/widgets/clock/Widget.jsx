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
import { GlanceTile } from '../../components/ui/GlanceTile';

const SettingsPanel = lazyPanel(() => import('./Settings'), 'Settings');
const Settings = SettingsPanel.Component;

const DEFAULT_SETTINGS = WIDGET_SETTINGS_DEFAULTS.clock;

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_SETTINGS);
  const { format, timezones = [] } = settings;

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
        prev.greeting?.label === next.greeting?.label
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

  // Conservative clamp: widget is typically ~200–340 px wide.
  // Avoid vw > 4.5 to prevent overflow in small grid cells.
  const mainSize = hasTZ ? 'clamp(1.5rem, 4vw, 3rem)' : 'clamp(3rem, 6vw, 4.25rem)';

  if (!isDefault) {
    const strip = rows === 1 && cols > 1;
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        className="flex flex-col"
        settingsTitle={config.title}
        settingsContent={
          <Settings format={format} timezones={timezones} onChange={updateSetting} />
        }
        onRemove={onRemove}
      >
        <GlanceTile
          row={strip}
          value={parts.time}
          label={parts.period || `${parts.greeting.prefix} ${parts.greeting.label}`}
          sub={strip && parts.period ? `${parts.greeting.prefix} ${parts.greeting.label}` : undefined}
        />
      </BaseWidget>
    );
  }

  return (
    <BaseWidget
      preload={SettingsPanel.preload}
      className="p-4 flex flex-col items-center justify-center gap-2"
      settingsTitle={config.title}
      settingsContent={
        <Settings
          format={format}
          timezones={timezones}
          onChange={updateSetting}
        />
      }
      onRemove={onRemove}
    >
      {/* Time + AM/PM inline, baseline-aligned: no awkward stacking.
          role="timer" identifies it as a time display (and suppresses per-char
          reading) without a spammy per-minute live region. */}
      <div
        role="timer"
        aria-label={`Current time ${parts.time}${parts.period ? ' ' + parts.period : ''}`}
        className="flex items-baseline gap-1 flex-wrap justify-center"
      >
        <span className="clk-main-time" style={{ fontSize: mainSize }}>
          {parts.time}
        </span>
        {parts.period && (
          <span className="clk-period">
            {parts.period}
          </span>
        )}
      </div>

      {/* Greeting: inline natural flow, no two-column flex that can split mid-word */}
      <p className="text-center text-sm leading-snug px-1">
        <span className="w-sub-soft">{parts.greeting.prefix} </span>
        <span className="w-sub-bold">{parts.greeting.label}</span>
      </p>

      {/* Extra timezone clocks: subtle rule separates from main clock */}
      {hasTZ && (
        <div
          className={`clk-tz-section ${extraTimes.length === 1 ? 'clk-tz-section--single' : 'clk-tz-section--multi'}`}
          style={{ borderTop: `1px solid ${CLOCK_TIMEZONE_DIVIDER}` }}
        >
          {extraTimes.map(({ time, period, label }) => (
            <div key={label} className="clk-tz-item">
              <div className="clk-tz-time-row">
                <span className="clk-tz-time">
                  {time}
                </span>
                {period && (
                  <span className="clk-tz-period">
                    {period}
                  </span>
                )}
              </div>
              <span className="clk-tz-label">
                {label}
              </span>
            </div>
          ))}
        </div>
      )}
    </BaseWidget>
  );
};

