import { useCallback, useMemo } from 'react';
import { ClockHistory } from '../../icons';
import { useWidgetSettings } from '../useWidgetSettings';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SettingsSection, SettingsField, SettingsToggleRow } from '../../components/ui/SettingsSection';
import { BREAK_OPTIONS, DEFAULT_SETTINGS } from './constants';
import { loadHistory, getStreak, getTodayMinutes, getWeeklyStats } from './utils';
import { POMODORO_COPY as copy } from './copy';
import { DialogBody } from '../../components/ui/StepDialog';

// ─── Weekly bar chart ─────────────────────────────────────────────────────

export const WeeklyChart = ({ stats }) => {
  const maxMin = Math.max(...stats.map((s) => s.minutes), 1);
  return (
    <div className="pom-stats-chart">
      {stats.map((s) => (
        <div key={s.day} className="pom-stats-chart__col">
          <span className="pom-stats-chart__value">
            {s.minutes > 0 ? `${s.minutes}m` : ''}
          </span>
          <div className="pom-stats-chart__bar-wrap">
            <div
              className="pom-stats-chart__bar"
              style={{ height: `${(s.minutes / maxMin) * 100}%` }}
            />
          </div>
          <span className="pom-stats-chart__day">{s.day}</span>
        </div>
      ))}
    </div>
  );
};

// ─── Settings component ──────────────────────────────────────────────────

export const PomodoroSettings = ({ id }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULT_SETTINGS);

  const soundEnabled = settings.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled;
  const autoBreak = settings.autoBreak ?? DEFAULT_SETTINGS.autoBreak;
  const breakDuration = settings.breakDuration ?? DEFAULT_SETTINGS.breakDuration;
  const rainSound = settings.rainSound ?? DEFAULT_SETTINGS.rainSound;

  const toggleSound = useCallback(() => updateSetting('soundEnabled', !soundEnabled), [updateSetting, soundEnabled]);
  const toggleAutoBreak = useCallback(() => updateSetting('autoBreak', !autoBreak), [updateSetting, autoBreak]);
  const toggleRain = useCallback(() => updateSetting('rainSound', !rainSound), [updateSetting, rainSound]);
  const setBreakDuration = useCallback((val) => updateSetting('breakDuration', val), [updateSetting]);

  // ── Stats ────────────────────────────────────────────────────────────
  const history = useMemo(() => loadHistory(), []);
  const streak = useMemo(() => getStreak(history), [history]);
  const todayMin = useMemo(() => getTodayMinutes(history), [history]);
  const weeklyStats = useMemo(() => getWeeklyStats(history), [history]);
  const sessionCount = history.filter((s) => s.type === 'focus' && s.completed !== false).length;

  return (
    <DialogBody>

      {/* ── Timer ──────────────────────────────────────────────────── */}
      <SettingsSection title={copy.timer.title}>
        <SettingsToggleRow
          label={copy.sound.label}
          checked={soundEnabled}
          onChange={toggleSound}
          ariaLabel={copy.sound.label}
        />
        <SettingsToggleRow
          label={copy.rain.label}
          hint={copy.rain.hint}
          checked={rainSound}
          onChange={toggleRain}
          ariaLabel={copy.rain.label}
        />
      </SettingsSection>

      {/* ── Divider ────────────────────────────────────────────────── */}
      <div style={{ height: 1, background: 'var(--w-divider)' }} />

      {/* ── Breaks ─────────────────────────────────────────────────── */}
      <SettingsSection title={copy.breaks.title}>
        <SettingsToggleRow
          label={copy.autoBreak.label}
          checked={autoBreak}
          onChange={toggleAutoBreak}
          ariaLabel={copy.autoBreak.label}
        />

        {/* Break duration */}
        <SettingsField label={copy.breakLength.label}>
          <div style={{ opacity: autoBreak ? 1 : 0.35, pointerEvents: autoBreak ? 'auto' : 'none', transition: 'opacity 0.2s ease' }}>
            <SegmentedControl
              options={BREAK_OPTIONS.map((o) => ({ label: o.label, value: o.mins }))}
              value={breakDuration}
              onChange={setBreakDuration}
            />
          </div>
        </SettingsField>
      </SettingsSection>

      {/* ── Divider ────────────────────────────────────────────────── */}
      <div style={{ height: 1, background: 'var(--w-divider)' }} />

      {/* ── Stats ──────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        <span className="w-label">{copy.stats.title}</span>

        {/* Stat chips: evenly spaced grid */}
        <div className="pom-stats-grid">
          <div className="pom-stat-chip">
            <span className="pom-stat-chip__value">{sessionCount}</span>
            <span className="pom-stat-chip__label">{copy.stats.sessions}</span>
          </div>
          <div className="pom-stat-chip">
            <span className="pom-stat-chip__value">{copy.stats.streak.amount(streak)}</span>
            <span className="pom-stat-chip__label">{copy.stats.streak.label}</span>
          </div>
          <div className="pom-stat-chip">
            <span className="pom-stat-chip__value">{copy.stats.today.amount(Math.round(todayMin))}</span>
            <span className="pom-stat-chip__label">{copy.stats.today.label}</span>
          </div>
        </div>

        {/* Weekly bar chart */}
        {sessionCount > 0 && (
          <div className="mt-1">
            <p
              style={{
                fontSize: '0.625rem',
                fontWeight: 600,
                color: 'var(--w-ink-4)',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                marginBottom: 8,
              }}
            >
              {copy.stats.week}
            </p>
            <WeeklyChart stats={weeklyStats} />
          </div>
        )}

        {/* Empty note: shown until the first session is finished */}
        {sessionCount === 0 && (
          <div className="flex items-start gap-1.5">
            <ClockHistory size={11} style={{ color: 'var(--w-ink-4)', marginTop: 1, flexShrink: 0 }} />
            <p style={{ fontSize: '0.625rem', color: 'var(--w-ink-4)', lineHeight: 1.4 }}>
              {copy.stats.empty}
            </p>
          </div>
        )}
      </div>
    </DialogBody>
  );
};
