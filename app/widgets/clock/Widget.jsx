import { useState, useEffect, useCallback, useRef } from 'react';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSize } from '../WidgetSizeContext';
import { useWidgetSettings } from '../useWidgetSettings';
import { Settings } from './Settings';
import config from './config';
import { getTimeParts, getTimeInZone } from './utils';
import { onClockTick } from '../../utilities/sharedClock';
import { CLOCK_TIMEZONE_DIVIDER } from '../../theme/canvas';
import { WIDGET_SETTINGS_DEFAULTS } from '../../constants/defaults.js';

const DEFAULT_SETTINGS = WIDGET_SETTINGS_DEFAULTS.clock;

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_SETTINGS);
  const { format, timezones = [] } = settings;
  const { tier } = useWidgetSize();
  // xs/s: time (and date) only. m: today's card. l/xl: every configured zone.
  const showGreeting = tier !== 'xs' && tier !== 's';
  const maxTz = tier === 'xs' || tier === 's' ? 0 : tier === 'm' ? 2 : 6;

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
    const key = `${format}|${timezones.join(',')}|${maxTz}|${minuteKey}`;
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
      const next = timezones.slice(0, maxTz).map((tz) => getTimeInZone(tz, format));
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
  }, [format, timezones, maxTz]);

  useEffect(() => onClockTick(update), [update]);

  const hasTZ = maxTz > 0 && timezones.length > 0;

  // Time scales with the card (container units), not the viewport. The factor
  // leaves room for the greeting and zone rows when they are shown.
  let mainSize;
  if (tier === 'xs') mainSize = '27cqmin';
  else if (tier === 's') mainSize = '34cqmin';
  else if (tier === 'm') mainSize = hasTZ ? 'clamp(1.5rem, 4vw, 3rem)' : 'clamp(3rem, 6vw, 4.25rem)';
  else mainSize = hasTZ ? 'min(22cqmin, 12cqw)' : 'min(30cqmin, 16cqw)';
  const shortDate = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return (
    <BaseWidget
      className={`${tier === 'xs' ? 'p-2' : 'p-4'} flex flex-col items-center justify-center gap-2`}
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
      {showGreeting && (
        <p className="text-center text-sm leading-snug px-1">
          <span className="w-sub-soft">{parts.greeting.prefix} </span>
          <span className="w-sub-bold">{parts.greeting.label}</span>
        </p>
      )}
      {tier === 's' && <p className="w-sub-soft text-center text-xs">{shortDate}</p>}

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

