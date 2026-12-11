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
  const { tier, cols, rows } = useWidgetSize();
  // 1x1 time only. 2x1 time + date + greeting. 2x2 greeting + up to 2 zones.
  // Wider than 2 cells: time left, zone rows right (as many as fit, max 4).
  const wide = cols >= 3;
  const strip = rows === 1 && cols >= 2;
  const showGreeting = tier !== 'xs' && !strip && !wide;
  const maxTz = tier === 'xs' || strip ? 0 : wide ? Math.min(4, Math.max(1, rows * 2)) : 2;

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

  // Time scales with the card (container units), not the viewport.
  let mainSize;
  if (tier === 'xs') mainSize = '27cqmin';
  else if (strip) mainSize = '32cqmin';
  else if (wide) mainSize = hasTZ ? '25cqmin' : '34cqmin';
  else mainSize = hasTZ ? '24cqmin' : '32cqmin';
  const shortDate = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const timeBlock = (
    <div
      role="timer"
      aria-label={`Current time ${parts.time}${parts.period ? ' ' + parts.period : ''}`}
      className={`flex gap-1 justify-center ${tier === 'xs' ? 'flex-col items-center' : 'items-baseline'}`}
      style={{ whiteSpace: 'nowrap' }}
    >
      <span className="clk-main-time" style={{ fontSize: mainSize }}>
        {parts.time}
      </span>
      {parts.period && <span className="clk-period">{parts.period}</span>}
    </div>
  );

  const greetingEl = (
    <p
      className={`${strip || wide ? 'text-left' : 'text-center'} ${strip ? 'text-xs' : 'text-sm'} leading-snug m-0`}
      style={{ display: '-webkit-box', WebkitLineClamp: strip ? 2 : 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
    >
      <span className="w-sub-soft">{parts.greeting.prefix} </span>
      <span className="w-sub-bold">{parts.greeting.label}</span>
    </p>
  );

  const zoneRows = extraTimes.map(({ time, period, label }) => (
    <div
      key={label}
      className="flex items-baseline justify-between gap-2 min-w-0"
      style={{ borderTop: `1px solid ${CLOCK_TIMEZONE_DIVIDER}`, padding: '0.35rem 0' }}
    >
      <span className="clk-tz-label" style={{ textAlign: 'left', maxWidth: 'none', flex: 1, minWidth: 0 }}>{label}</span>
      <span className="clk-tz-time" style={{ whiteSpace: 'nowrap' }}>
        {time}
        {period && <span className="clk-tz-period"> {period}</span>}
      </span>
    </div>
  ));

  const tzCompact = hasTZ && !wide && (
    <div
      className={`clk-tz-section ${extraTimes.length === 1 ? 'clk-tz-section--single' : 'clk-tz-section--multi'}`}
      style={{ borderTop: `1px solid ${CLOCK_TIMEZONE_DIVIDER}` }}
    >
      {extraTimes.map(({ time, period, label }) => (
        <div key={label} className="clk-tz-item min-w-0">
          <div className="clk-tz-time-row">
            <span className="clk-tz-time">{time}</span>
            {period && <span className="clk-tz-period">{period}</span>}
          </div>
          <span className="clk-tz-label">{label}</span>
        </div>
      ))}
    </div>
  );

  let face;
  if (strip) {
    face = (
      <div className="flex items-center justify-between gap-3 w-full min-w-0">
        {timeBlock}
        <div className="flex flex-col gap-1 min-w-0" style={{ flex: '1 1 0' }}>
          <span className="w-title-bold truncate" style={{ fontSize: '0.95rem' }}>{shortDate}</span>
          {greetingEl}
        </div>
      </div>
    );
  } else if (wide) {
    face = (
      <div className={`flex items-center gap-4 w-full min-w-0 ${hasTZ ? '' : 'justify-center'}`}>
        <div className={`flex flex-col gap-1 ${hasTZ ? 'items-start' : 'items-center'}`} style={{ flex: '0 0 auto' }}>
          {timeBlock}
          {greetingEl}
        </div>
        {hasTZ && (
          <div className="flex flex-col min-w-0" style={{ flex: '1 1 0', borderBottom: `1px solid ${CLOCK_TIMEZONE_DIVIDER}` }}>
            {zoneRows}
          </div>
        )}
      </div>
    );
  } else {
    face = (
      <>
        {timeBlock}
        {showGreeting && greetingEl}
        {tzCompact}
      </>
    );
  }

  return (
    <BaseWidget
      className={`${tier === 'xs' ? 'p-2' : 'p-4'} flex flex-col items-center justify-center gap-2 overflow-hidden`}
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
      {face}
    </BaseWidget>
  );
};

