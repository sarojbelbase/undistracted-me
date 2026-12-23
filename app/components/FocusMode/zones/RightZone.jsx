// ─── Right zone ───────────────────────────────────────────────────────────────
//
// Ambient world clocks: rendered as right-side floating text (no glass card).
// Hidden on screens narrower than 900 px via .fm-world-panel CSS.

import { useState, useEffect } from 'react';
import { getTimeInZone, loadZones } from '../../../widgets/clock/utils';
import { onClockTick } from '../../../utilities/sharedClock';
import { useSettingsStore } from '../../../store';
import { useResolvedFocus } from '../../../hooks/useResolvedFocus';
import { useFocusTimezones } from '../hooks';
import { ZONES } from '../config';
import { getPhotoTokens } from '../theme';

const RIGHT = ZONES.right.items;

export const RightZone = ({ centerOnDark = true }) => {
  const clockFormat = useSettingsStore(s => s.clockFormat) || '24h';
  const { focusWorldClocks } = useResolvedFocus();
  const timezones = useFocusTimezones();
  const [times, setTimes] = useState([]);

  useEffect(() => {
    if (!timezones?.length) return;
    const fmt = clockFormat || '24h';
    const tick = () =>
      setTimes((prev) => {
        const next = timezones.map((tz) => getTimeInZone(tz, fmt));
        // World clocks display HH:MM: the value changes once a minute. Skip the
        // per-second re-render (and allocation) when the formatted times match.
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
    // Start ticking once the zone names are in, so labels never change on screen.
    let stop;
    let cancelled = false;
    loadZones().then(() => { if (!cancelled) stop = onClockTick(tick); });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [timezones, clockFormat]);

  if (!RIGHT.worldClocks.enable || !focusWorldClocks || !times.length) return null;

  // Adapt text colors to the luminance of the background image
  const photo = getPhotoTokens(centerOnDark);
  const timeColor = photo.timeColor;
  const cityColor = photo.cityColor;
  const periodColor = photo.periodRightColor;
  const timeShadow = photo.timeShadow;
  const cityShadow = photo.cityShadow;

  return (
    <div className="fm-world-panel">
      {times.map(({ time, period, label }, i) => {
        const city = label.replace(/\s*\([^)]+\)/, '').trim() || label;
        return (
          <div
            key={label}
            style={{
              animation: `worldClockIn 0.52s cubic-bezier(0.16,1,0.3,1) ${i * 90}ms both`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 3,
            }}
          >
            <span style={{
              fontSize: 9,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: cityColor,
              fontWeight: 600,
              fontFamily: "'Google Sans', ui-sans-serif, sans-serif",
              textShadow: cityShadow,
            }}>
              {city}
            </span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
              <span style={{
                fontSize: 'clamp(1.4rem, 2.2vw, 2rem)',
                fontWeight: 600,
                fontFamily: "'Google Sans', ui-sans-serif, sans-serif",
                color: timeColor,
                letterSpacing: '-0.02em',
                lineHeight: 1,
                fontVariantNumeric: 'tabular-nums',
                textShadow: timeShadow,
              }}>
                {time}
              </span>
              {period && (
                <span style={{
                  fontSize: 'clamp(0.5rem, 0.7vw, 0.65rem)',
                  fontWeight: 700,
                  color: periodColor,
                  letterSpacing: '0.09em',
                  textTransform: 'uppercase',
                  textShadow: cityShadow,
                }}>
                  {period}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
