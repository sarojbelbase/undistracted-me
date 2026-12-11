import { useState, useEffect, useRef } from 'react';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSize } from '../WidgetSizeContext';
import RingProgress from '../../components/ui/RingProgress';
import { useSettingsStore } from '../../store';
import { useWidgetSettings } from '../useWidgetSettings';
import { getProgress, PERIOD_TYPES } from './utils';
import { Settings } from './Settings';
import config from './config';
import { onClockTick } from '../../utilities/sharedClock';
import { WIDGET_SETTINGS_DEFAULTS } from '../../constants/defaults.js';

const DEFAULT_SETTINGS = WIDGET_SETTINGS_DEFAULTS.progress;

export const Widget = ({ id = 'progress', onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_SETTINGS);
  const { period, calendar } = settings;
  const { tier, rows } = useWidgetSize();
  const isDark = useSettingsStore((st) => st.mode === 'dark');
  const multi = tier === 'l' || tier === 'xl';

  const [progress, setProgress] = useState(() => getProgress(period, calendar));
  // Every period at once, only built for the large sizes.
  const [all, setAll] = useState(null);

  const lastMinuteRef = useRef(-1);
  useEffect(() => {
    // Commit only when a visible field actually changes: year/month progress
    // would otherwise re-render 1,440×/day (every minute) while the integer
    // percentage changes ~every 3.6 days.
    const commit = () => {
      if (multi) {
        setAll(PERIOD_TYPES.map((p) => ({ id: p.id, ...getProgress(p.id, calendar) })));
      }
      const next = getProgress(period, calendar);
      setProgress((prev) =>
        prev &&
        prev.percentage === next.percentage &&
        prev.filledDots === next.filledDots &&
        prev.label === next.label &&
        prev.subtitle === next.subtitle
          ? prev
          : next,
      );
    };
    // Reflect setting changes immediately (don't wait for the next minute tick).
    lastMinuteRef.current = -1;
    commit();
    return onClockTick(() => {
      const m = new Date().getMinutes();
      if (m === lastMinuteRef.current) return;
      lastMinuteRef.current = m;
      commit();
    });
  }, [period, calendar, multi]);

  const settingsContent = (
    <Settings period={period} calendar={calendar} onChange={updateSetting} />
  );

  const bar = (pct, h = 6) => (
    <div
      className="w-full rounded-full overflow-hidden"
      style={{ height: h, background: 'color-mix(in srgb, var(--w-ink-4) 22%, transparent)' }}
    >
      <div
        className="h-full rounded-full"
        style={{ width: `${pct}%`, background: 'var(--w-accent)' }}
      />
    </div>
  );

  let face;
  if (tier === 'xs') {
    face = (
      <div
        role="progressbar"
        aria-label={`${progress.label} progress`}
        aria-valuenow={progress.percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        className="flex-1 flex items-center justify-center relative"
      >
        <RingProgress progress={progress.percentage / 100} size={64} radius={26} strokeWidth={5} isDark={isDark} />
        <span className="prg-pct absolute" style={{ fontSize: 15 }}>{progress.percentage}%</span>
      </div>
    );
  } else if (tier === 's') {
    face = (
      <div className="flex-1 flex flex-col justify-center gap-2 mx-2">
        <div className="flex justify-between items-baseline gap-2">
          <span className="w-sub-soft truncate">{progress.label}</span>
          <span className="prg-pct">{progress.percentage}%</span>
        </div>
        {bar(progress.percentage, 8)}
      </div>
    );
  } else if (multi && all) {
    face = (
      <div className={`flex-1 flex flex-col justify-center ${rows >= 3 ? 'gap-4' : 'gap-1'} mx-2`}>
        {all.map((p) => (
          <div key={p.id} className="flex flex-col gap-1">
            <div className="flex justify-between items-baseline gap-2">
              <span className="w-sub-soft truncate">{p.label}</span>
              <span className="prg-pct" style={{ fontSize: '1.1rem' }}>{p.percentage}%</span>
            </div>
            {bar(p.percentage, 8)}
          </div>
        ))}
      </div>
    );
  } else {
    face = (
      <>
        <div className="flex justify-between mx-2 items-baseline gap-2">
          <div className="flex flex-col min-w-0">
            <span className="w-sub-soft truncate">{progress.label} Progress</span>
            {progress.subtitle && <span className="w-sub-soft truncate text-xs" style={{ opacity: 0.75 }}>{progress.subtitle}</span>}
          </div>
          <span className="prg-pct" style={{ fontSize: '1.4rem' }}>{progress.percentage}%</span>
        </div>
        <div className="flex-1 flex items-center">
          <div
            role="progressbar"
            aria-label={`${progress.label} progress`}
            aria-valuenow={progress.percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            className="grid grid-cols-6 w-full place-items-center"
            style={{ rowGap: '5cqmin' }}
          >
            {Array.from({ length: 24 }, (_, i) => (
              <div
                key={i}
                className={`w-dot${i < progress.filledDots ? ' w-dot-active' : ''}`}
                style={{
                  width: '7.5cqmin',
                  height: '7.5cqmin',
                  ...(i < progress.filledDots ? null : { opacity: 0.22 }),
                }}
              />
            ))}
          </div>
        </div>
      </>
    );
  }

  return (
    <BaseWidget
      className={`${tier === 'xs' ? 'p-2' : multi && rows < 3 ? 'p-3' : 'p-4'} flex flex-col`}
      settingsTitle={config.title}
      settingsContent={settingsContent}
      onRemove={onRemove}
    >
      {face}
    </BaseWidget>
  );
};
