import React, { useState, useEffect, useRef, useCallback, useMemo, Suspense } from 'react';
import {
  PlayFill, PauseFill, ArrowCounterclockwise, ArrowLeft,
} from '../../icons';
import { BaseWidget } from '../BaseWidget';
import { PillButton } from '../../components/ui/PillButton';
import { ConfirmButton } from '../../components/ui/ConfirmButton';
import { ExpandButton } from '../../components/ui/ExpandButton';
import { useRainStream } from '../../hooks/useRainStream';
import { useWidgetSettings } from '../useWidgetSettings';
import { lazyPanel } from '../lazyPanel';
import { STORAGE_KEYS } from '../../constants/storageKeys';
import {
  PRESETS, PHASE, SESSION_TYPE, SOURCE, DEFAULT_SETTINGS, MIN_ABANDON_SECS,
} from './constants';
import {
  formatTime, saveSession, firePomodoroComplete, POMODORO_ADOPTED_EVENT,
} from './utils';
import { writeNotchPomodoro } from '../../utilities/notchMirrors';
import { useWidgetSize } from '../WidgetSizeContext';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { Textarea } from '../../components/ui/Textarea';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { formatMinutes, POMODORO_COPY } from './copy';
import config from './config';

const ExpandedPanel = lazyPanel(() => import('./Expanded/ExpandedView'), 'PomodoroExpandedView');
const PomodoroExpandedView = ExpandedPanel.Component;

const SettingsPanel = lazyPanel(() => import('./Settings'), 'PomodoroSettings');
const PomodoroSettings = SettingsPanel.Component;

const { pick: PICK, timer: TIMER, done: DONE, tile: TILE } = POMODORO_COPY;

// ─── Persistence helpers (keyed per widget instance id) ───────────────────
const loadTimer = (id) => {
  // Per-instance state first: the per-widget key is scoped by id so duplicated
  // pomodoros restore their own timer, not each other's.
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.pomodoroTimerState(id)));
    if (raw?.phase && raw.phase !== PHASE.PICK) {
      if (raw.running && raw.endTime) {
        const remaining = Math.round((raw.endTime - Date.now()) / 1000);
        // Already reached zero: the session completed while this widget was
        // unmounted. Don't restore a "done" state that would re-fire completion.
        if (remaining <= 0) return null;
        return { ...raw, remaining, running: true };
      }
      return raw;
    }
  } catch { /* fall through to the shared key */ }

  // Focus Mode sync fallback: only the canonical "pomodoro" instance reads (and
  // writes) the shared `fm_pomodoro` key; duplicates must not clobber it.
  if (id === "pomodoro") {
    try {
      const fmRaw = localStorage.getItem(STORAGE_KEYS.POMODORO);
      if (fmRaw) {
        const fm = JSON.parse(fmRaw);
        if (fm.running && fm.endTime) {
          const remaining = Math.round((fm.endTime - Date.now()) / 1000);
          if (remaining > 0) {
            return {
              phase: fm.sessionType === SESSION_TYPE.BREAK ? PHASE.BREAK : PHASE.TIMER,
              preset: fm.preset,
              duration: fm.total,
              remaining,
              running: true,
              sessionType: fm.sessionType,
              source: fm.source,
              host: fm.host,
            };
          }
        }
      }
    } catch { /* ignore */ }
  }

  return null;
};

const saveTimer = (id, state) => {
  if (!state || state.phase === PHASE.PICK) {
    localStorage.removeItem(STORAGE_KEYS.pomodoroTimerState(id));
    return;
  }
  localStorage.setItem(STORAGE_KEYS.pomodoroTimerState(id), JSON.stringify({
    ...state,
    endTime: state.running ? Date.now() + state.remaining * 1000 : undefined,
  }));
};

// ─── Sub-components ──────────────────────────────────────────────────────

/** Done state: completion label, note input and action buttons. */
const DoneState = React.memo(({ isBreak, note, onNoteChange, autoBreak, breakDuration, onStartBreak, onDone }) => (
  <div className="flex-1 flex flex-col items-center justify-center gap-2 min-h-0 overflow-hidden">
    <p className="pom-timer-done-label">
      {isBreak ? DONE.break : DONE.focus}
    </p>
    <Textarea
      className="pom-note-input"
      placeholder={DONE.note.placeholder}
      value={note}
      onChange={(e) => onNoteChange(e.target.value)}
      rows={2}
      aria-label={DONE.note.label}
    />
    <div className="flex gap-2 mt-1">
      {!isBreak && autoBreak && (
        <Button variant="bare" onClick={onStartBreak} className="pom-action-btn pom-action-btn--primary">
          {DONE.startBreak(breakDuration)}
        </Button>
      )}
      <Button variant="bare" onClick={onDone} className="pom-action-btn pom-action-btn--ghost">
        {DONE.finish}
      </Button>
    </div>
  </div>
));

/** Pick phase: preset selection + custom input. */
const PickPhase = React.memo(({
  showCustom, customInput, onCustomInputChange, onCustomStart,
  onPresetClick, onRemove, settingsContent, onOpenStats,
}) => (
  <BaseWidget preload={SettingsPanel.preload} className="p-3 flex flex-col items-center justify-center gap-3" onRemove={onRemove} settingsContent={settingsContent} settingsTitle={config.title}>
    <div className="pom-stats-btn">
      <ExpandButton label={POMODORO_COPY.history} onClick={onOpenStats} preload={ExpandedPanel.preload} />
    </div>
    <div className="text-center">
      <p className="w-heading">{PICK.title}</p>
      <p className="w-muted mt-0.5">{PICK.text}</p>
    </div>

    <div className="flex flex-col gap-2 w-full items-center">
      <div className="pom-preset-row flex gap-1.5 justify-center flex-wrap">
        {PRESETS.map((p) => (
          <PillButton
            key={p.label}
            active={showCustom && p.secs === null}
            accent
            onClick={() => onPresetClick(p)}
          >
            {p.label}
          </PillButton>
        ))}
      </div>

      {showCustom && (
        <div className="flex items-center gap-2 mt-1">
          <Input unstyled
            autoFocus
            id="pomodoro-custom"
            name="pomodoro-custom"
            type="number"
            placeholder={PICK.custom}
            aria-label={PICK.custom}
            min="1"
            value={customInput}
            onChange={(e) => onCustomInputChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onCustomStart()}
            className="pom-custom-input"
          />
          <Button variant="bare"
            onClick={onCustomStart}
            disabled={!customInput}
            className="pom-custom-start-btn"
          >{PICK.start}</Button>
        </div>
      )}
    </div>
  </BaseWidget>
));

// ─── Widget ──────────────────────────────────────────────────────────────

export const Widget = ({ id = "pomodoro", onRemove }) => {
  // ── Settings ──────────────────────────────────────────────────────────
  const [settings] = useWidgetSettings(id, DEFAULT_SETTINGS);
  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 2 && rows === 2;
  const strip = rows === 1 && cols > 1;

  const soundEnabled = settings.soundEnabled ?? DEFAULT_SETTINGS.soundEnabled;
  const autoBreak = settings.autoBreak ?? DEFAULT_SETTINGS.autoBreak;
  const breakDuration = settings.breakDuration ?? DEFAULT_SETTINGS.breakDuration;

  // ── Settings modal content ────────────────────────────────────────────
  const settingsContent = useMemo(
    () => (onClose) => <PomodoroSettings id={id} onClose={onClose} />, // NOSONAR
    [id]
  );

  // ── Rain stream (hidden: toggled from settings, not widget face) ─────
  const rainSound = settings.rainSound ?? DEFAULT_SETTINGS.rainSound;
  const {
    play: playRain,
    pause: pauseRain,
    audioRef: rainAudioRef,
  } = useRainStream(3000);

  // ── Init from localStorage (once) ─────────────────────────────────────
  // Lazy initializer (not a render-phase ref write) so the localStorage read +
  // JSON.parse runs once and a discarded concurrent render can't observe a
  // stale ref.
  const [init] = useState(() => loadTimer(id));

  // ── Timer state ───────────────────────────────────────────────────────
  const [phase, setPhase] = useState(() => init?.phase ?? PHASE.PICK);
  const [preset, setPreset] = useState(() => init?.preset ?? null);
  const [duration, setDuration] = useState(() => init?.duration ?? 0);
  const [remaining, setRemaining] = useState(() => init?.remaining ?? 0);
  const [running, setRunning] = useState(() => init?.running ?? false);
  const [sessionType, setSessionType] = useState(() => init?.sessionType ?? SESSION_TYPE.FOCUS);
  const [customInput, setCustomInput] = useState('');
  const [showCustom, setShowCustom] = useState(false);
  const [note, setNote] = useState('');
  const [statsOpen, setStatsOpen] = useState(false);
  // Where this session started (canvas, Note Mode, a website...): kept for the
  // history record so the expanded view can group sessions by source.
  const originRef = useRef({ source: init?.source ?? SOURCE.CANVAS, host: init?.host ?? '' });
  const intervalRef = useRef(null);
  const completedRef = useRef(false);
  const pendingSessionRef = useRef(null);
  // Stable ref mirroring `note` so startBreak can read the latest note without
  // changing its own dependency list (which would cancel the auto-break timer).
  const noteRef = useRef('');
  // Wall-clock deadline + mirror of `remaining` so the countdown survives
  // background-tab throttling (setInterval in hidden tabs drops to ~1/min).
  const remainingRef = useRef(remaining);
  const endTimeRef = useRef(null);
  // Throttle the per-second Focus Mode / per-widget mirror: localStorage.setItem
  // is a blocking disk flush, and the wall-clock `endTime` we persist is correct
  // regardless of cadence: only "fresh enough" matters for remount recovery.
  const lastRunningPersistRef = useRef(0);
  const wasRunningRef = useRef(running);
  // Identity of the session last mirrored to chrome.storage.local (for the
  // notch), so a mode change (focus → auto-break) writes even though `running`
  // never flipped false in between.
  const notchMirrorRef = useRef(null);
  // Sync the mirror *after* render (never write refs during render: a discarded
  // concurrent render would otherwise leave the deadline based on stale time).
  useEffect(() => { remainingRef.current = remaining; }, [remaining]);

  // Every per-widget save carries the session's origin.
  const persist = useCallback((state) => saveTimer(id, {
    ...state, source: originRef.current.source, host: originRef.current.host,
  }), [id]);

  const done = remaining === 0 && (phase === PHASE.TIMER || phase === PHASE.BREAK);
  const isBreak = sessionType === SESSION_TYPE.BREAK;

  // Sync the `rainSound` setting to actual playback: rain follows the *running*
  // countdown, not just the phase. It starts when a session begins counting down
  // and pauses when the timer is paused, then stops when the session completes
  // (done) or you return to pick.
  const rainActive = rainSound && (phase === PHASE.TIMER || phase === PHASE.BREAK) && running && !done;
  useEffect(() => {
    if (rainActive) playRain();
    else pauseRain();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rainActive]);

  // ── Start a timer (focus or break) ────────────────────────────────────
  const startTimer = useCallback((secs, label, type = SESSION_TYPE.FOCUS, running = true) => {
    // A new focus session started here belongs to the canvas; a break keeps its parent's origin.
    if (type === SESSION_TYPE.FOCUS) originRef.current = { source: SOURCE.CANVAS, host: '' };
    const next = {
      phase: type === SESSION_TYPE.BREAK ? PHASE.BREAK : PHASE.TIMER,
      preset: label,
      duration: secs,
      remaining: secs,
      running,
      sessionType: type,
    };
    persist(next);
    setPreset(label);
    setDuration(secs);
    setRemaining(secs);
    setRunning(running);
    setShowCustom(false);
    setNote('');
    noteRef.current = '';
    setSessionType(type);
    setPhase(next.phase);
    completedRef.current = false;
  }, [persist]);

  // ── Preset click handler ──────────────────────────────────────────────
  const handlePresetClick = useCallback((p) => {
    if (p.secs === null) { setShowCustom((s) => !s); return; }
    startTimer(p.secs, p.label);
  }, [startTimer]);

  // ── Custom timer start ────────────────────────────────────────────────
  const handleCustomStart = useCallback(() => {
    const mins = Number.parseFloat(customInput);
    if (!mins || mins <= 0) return;
    startTimer(Math.round(mins * 60), `${mins}m`);
    setCustomInput('');
  }, [customInput, startTimer]);

  // ── Reset current timer ───────────────────────────────────────────────
  const reset = useCallback(() => {
    setRunning(false);
    setRemaining(duration);
    persist({
      phase, preset, duration, remaining: duration, running: false, sessionType,
    });
  }, [persist, phase, preset, duration, sessionType]);

  // ── Back to pick ──────────────────────────────────────────────────────
  const backToPick = useCallback(() => {
    // Leaving a focus session part-way is kept as "stopped early" so the history
    // shows what was finished and what was not. Tiny false starts are ignored.
    const left = remainingRef.current;
    const elapsed = duration - left;
    if (
      sessionType === SESSION_TYPE.FOCUS && phase === PHASE.TIMER && !completedRef.current
      && left > 0 && elapsed >= MIN_ABANDON_SECS
    ) {
      saveSession({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        preset: preset || 'Custom',
        duration,
        elapsed,
        completedAt: Date.now(),
        type: SESSION_TYPE.FOCUS,
        note: '',
        completed: false,
        startedFrom: originRef.current.source,
        completedFrom: SOURCE.CANVAS,
        host: originRef.current.host,
      });
    }
    setRunning(false);
    setPhase(PHASE.PICK);
    setShowCustom(false);
    setNote('');
    completedRef.current = false;
    localStorage.removeItem(STORAGE_KEYS.pomodoroTimerState(id));
  }, [id, phase, preset, duration, sessionType]);

  // ── Start break (after focus session completes) ───────────────────────
  const startBreak = useCallback(() => {
    // Persist the just-completed focus session before the break replaces it, so
    // an auto-start (or a manual "Start break") never silently drops it from
    // history. Captures the note typed during the "Session Complete" state.
    const pending = pendingSessionRef.current;
    if (pending && pending.type === SESSION_TYPE.FOCUS) {
      saveSession({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...pending,
        note: noteRef.current.trim() || '',
      });
      pendingSessionRef.current = null;
    }
    const breakSecs = (breakDuration || 5) * 60;
    // Run immediately: "auto-start" should actually start the countdown, not
    // stage a paused break the user must manually resume.
    startTimer(breakSecs, TIMER.breakPreset(breakDuration), SESSION_TYPE.BREAK, true);
  }, [breakDuration, startTimer]);

  // ── Timer tick effect ─────────────────────────────────────────────────
  useEffect(() => {
    clearInterval(intervalRef.current);
    if (running && !done) {
      // Capture the wall-clock deadline at the moment the timer starts/resumes.
      // Each tick recomputes `remaining` from Date.now() instead of decrementing
      // a counter, so a background-throttled setInterval (hidden tabs drop to
      // ~1/min) can't stall the countdown: it self-corrects on the next tick.
      endTimeRef.current = Date.now() + remainingRef.current * 1000;
      intervalRef.current = setInterval(() => {
        const secsLeft = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
        setRemaining(secsLeft);
      }, 1000);
    } else {
      endTimeRef.current = null;
    }
    return () => clearInterval(intervalRef.current);
  }, [running, done]);

  // ── Persist timer state + sync to Focus Mode ─────────────────────────
  useEffect(() => {
    const isTimerPhase = phase === PHASE.TIMER || phase === PHASE.BREAK;

    // Persist pause state (discrete event: write immediately)
    if (isTimerPhase && !running && remaining > 0) {
      persist({
        phase, preset, duration, remaining, running: false, sessionType,
      });
    }

    // Sync running state to Focus Mode. Write immediately on start/resume (so a
    // remount right after unpausing restores correctly), then throttle to every
    // 5 s: the persisted wall-clock `endTime` is correct regardless of cadence,
    // and a blocking localStorage flush every second would drop frames.
    // Only the canonical "pomodoro" instance touches the shared `fm_pomodoro`
    // key; duplicates keep to their own per-widget key so they don't clobber
    // Focus Mode's countdown.
    const startedRunning = running && !wasRunningRef.current;
    const isCanonical = id === "pomodoro";
    if (isTimerPhase && running && remaining > 0) {
      const now = Date.now();
      if (startedRunning || now - lastRunningPersistRef.current >= 5000) {
        lastRunningPersistRef.current = now;
        if (isCanonical) {
          const fmState = {
            running: true,
            remaining,
            // Persist the wall-clock end time so Focus Mode can keep the countdown
            // ticking even though this widget is unmounted while FM is active.
            endTime: now + remaining * 1000,
            total: duration,
            preset,
            sessionType,
            // Carry the settings Focus Mode needs to chime/notify + auto-break on completion.
            soundEnabled,
            autoBreak,
            breakDuration,
            source: originRef.current.source,
            host: originRef.current.host,
          };
          localStorage.setItem(STORAGE_KEYS.POMODORO, JSON.stringify(fmState));
          // Mirror to chrome.storage.local for the notch on state transitions
          // only (start/resume/session change): the stored endTime makes tick
          // updates unnecessary and the mirror never stores live `remaining`.
          const notchKey = `${sessionType}|${preset}|${duration}`;
          if (startedRunning || notchMirrorRef.current !== notchKey) {
            notchMirrorRef.current = notchKey;
            writeNotchPomodoro({
              running: true,
              endTime: fmState.endTime,
              duration: fmState.total,
              sessionType: fmState.sessionType,
              preset: fmState.preset,
              source: fmState.source,
              host: fmState.host,
              owner: 'app',
            });
          }
        }
        persist({ phase, preset, duration, remaining, running: true, sessionType });
      }
    } else if (!isTimerPhase || !running || remaining <= 0) {
      if (isCanonical) {
        localStorage.removeItem(STORAGE_KEYS.POMODORO);
        // A tab that never mirrored a session (every new one) has nothing new to say.
        writeNotchPomodoro(null, { soon: notchMirrorRef.current === null });
        notchMirrorRef.current = null;
      }
    }

    wasRunningRef.current = running;
  }, [id, persist, phase, running, remaining, preset, duration, sessionType, soundEnabled, autoBreak, breakDuration]);

  // ── Fire completion side-effects when timer reaches 0 ─────────────────
  useEffect(() => {
    if (!done || completedRef.current) return;
    completedRef.current = true;

    // Stop the countdown + drop the per-widget persist key (moved here from the
    // now-pure tick updater).
    setRunning(false);
    localStorage.removeItem(STORAGE_KEYS.pomodoroTimerState(id));

    const isFocus = sessionType === SESSION_TYPE.FOCUS;
    // Defer the history write to when the user clicks "Done" so the session
    // note (typed *after* completion) is captured instead of always being "".
    pendingSessionRef.current = {
      preset: preset || 'Custom',
      duration,
      completedAt: Date.now(),
      type: sessionType,
      completed: true,
      startedFrom: originRef.current.source,
      completedFrom: SOURCE.CANVAS,
      host: originRef.current.host,
    };

    firePomodoroComplete({ sessionType, preset, soundEnabled });

    // Auto-start the break timer when enabled (focus sessions only).
    if (isFocus && autoBreak) {
      const t = setTimeout(() => startBreak(), 1200);
      return () => clearTimeout(t);
    }
  }, [done, sessionType, preset, duration, soundEnabled, autoBreak, startBreak, id]);

  // ── A session started from the notch on a website was picked up ───────
  // The canonical widget re-reads its persisted state so the live countdown
  // appears without a remount. Duplicated widgets never take over a session.
  useEffect(() => {
    if (id !== 'pomodoro') return undefined;
    const onAdopted = () => {
      const t = loadTimer(id);
      if (!t) return;
      originRef.current = { source: t.source ?? SOURCE.CANVAS, host: t.host ?? '' };
      completedRef.current = false;
      setPreset(t.preset ?? null);
      setDuration(t.duration ?? 0);
      setRemaining(t.remaining ?? 0);
      setSessionType(t.sessionType ?? SESSION_TYPE.FOCUS);
      setRunning(!!t.running);
      setPhase(t.phase);
    };
    window.addEventListener(POMODORO_ADOPTED_EVENT, onAdopted);
    return () => window.removeEventListener(POMODORO_ADOPTED_EVENT, onAdopted);
  }, [id]);

  // ── Cleanup on unmount ────────────────────────────────────────────────
  useEffect(() => {
    return () => clearInterval(intervalRef.current);
  }, []);

  // ── Callbacks for DoneState ───────────────────────────────────────────
  const handleNoteChange = useCallback((val) => { setNote(val); noteRef.current = val; }, []);
  const handleDone = useCallback(() => {
    // Write the completed session to history now, capturing the note the user
    // typed after the timer finished (see completion effect above).
    if (pendingSessionRef.current) {
      saveSession({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...pendingSessionRef.current,
        note: note.trim() || '',
      });
      pendingSessionRef.current = null;
    }
    backToPick();
  }, [backToPick, note]);

  // ═══════════════════════════════════════════════════════════════════════
  // PICK PHASE
  // ═══════════════════════════════════════════════════════════════════════
  if (!isDefault) {
    let face;
    if (phase === PHASE.PICK) {
      const first = PRESETS.find((p) => p.secs) || PRESETS[0];
      const { label, sub, aria } = TILE.ready;
      face = <GlanceTile row={strip} value={strip ? formatTime(first.secs) : first.label} label={label} sub={sub} onClick={() => handlePresetClick(first)} ariaLabel={aria(first.label)} />;
    } else if (done) {
      const { value, sub, aria } = TILE.done;
      face = <GlanceTile row={strip} value={value} label={isBreak ? TILE.done.break : TILE.done.focus} sub={sub} onClick={handleDone} ariaLabel={aria} />;
    } else {
      const { label, sub } = !running ? TILE.paused : isBreak ? TILE.break : TILE.focus;
      face = (
        <GlanceTile
          row={strip}
          value={formatTime(remaining)}
          label={typeof label === 'function' ? label(formatMinutes(duration / 60)) : label}
          sub={sub}
          onClick={() => setRunning((r) => !r)}
          ariaLabel={running ? TIMER.pause : TIMER.start}
        />
      );
    }
    return (
      <>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <audio ref={rainAudioRef} loop preload="none" />
        <BaseWidget preload={SettingsPanel.preload} className="flex flex-col" onRemove={onRemove} settingsContent={settingsContent} settingsTitle={config.title}>
          {face}
        </BaseWidget>
      </>
    );
  }

  if (phase === PHASE.PICK) {
    return (
      <>
        {/* NOSONAR: ambient rain audio has no speech/dialogue content */}
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <audio ref={rainAudioRef} loop preload="none" />
        <PickPhase
          showCustom={showCustom}
          customInput={customInput}
          onCustomInputChange={setCustomInput}
          onCustomStart={handleCustomStart}
          onPresetClick={handlePresetClick}
          onRemove={onRemove}
          settingsContent={settingsContent}
          onOpenStats={() => setStatsOpen(true)}
        />
        {statsOpen && (
          <Suspense fallback={null}>
            <PomodoroExpandedView onClose={() => setStatsOpen(false)} />
          </Suspense>
        )}
      </>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════
  // TIMER / BREAK PHASE
  // ═══════════════════════════════════════════════════════════════════════
  return (
    <BaseWidget preload={SettingsPanel.preload} className="p-3 flex flex-col gap-1" onRemove={onRemove} settingsContent={settingsContent} settingsTitle={config.title}>
      {/* NOSONAR: ambient rain audio has no speech/dialogue content */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={rainAudioRef} loop preload="none" />

      {/* ── Top row: back + preset label ─────────────────────────────── */}
      <div className="flex items-center justify-between w-full shrink-0">
        <ConfirmButton
          onConfirm={backToPick}
          label={TIMER.back}
          className="pom-circle-btn"
          style={{ color: 'var(--w-accent)' }}
        >
          <ArrowLeft size={12} />
        </ConfirmButton>
        <span
          className="pom-preset-pill"
          style={isBreak ? {
            background: 'color-mix(in srgb, var(--w-ink-3) 12%, transparent)',
            color: 'var(--w-ink-3)',
            border: '1px solid color-mix(in srgb, var(--w-ink-3) 22%, transparent)',
          } : undefined}
        >
          {preset}
        </span>
        <ExpandButton label={POMODORO_COPY.history} onClick={() => setStatsOpen(true)} preload={ExpandedPanel.preload} />
      </div>

      {/* ── Center: countdown, or done state ────────────────────────── */}
      {done ? (
        <DoneState
          isBreak={isBreak}
          note={note}
          onNoteChange={handleNoteChange}
          autoBreak={autoBreak}
          breakDuration={breakDuration}
          onStartBreak={startBreak}
          onDone={handleDone}
        />
      ) : (
        <div className="flex-1 flex items-center justify-center min-h-0 overflow-hidden">
          <span
            className="pom-timer-countdown"
            style={{
              fontSize: 'clamp(2.4rem, 5vw, 3.8rem)',
              color: 'var(--w-ink-1)',
            }}
          >
            {formatTime(remaining)}
          </span>
        </div>
      )}

      {/* ── Bottom row: reset + play/pause ──────────────────────────── */}
      {!done && (
        <div className="flex items-center justify-between w-full shrink-0 pt-0.5 pb-0.5">
          <Button variant="bare" onClick={reset} className="pom-circle-btn" aria-label={TIMER.reset}>
            <ArrowCounterclockwise size={13} />
          </Button>
          <Button variant="bare"
            onClick={() => setRunning((r) => !r)}
            className="pom-play-btn"
            aria-label={running ? TIMER.pause : TIMER.start}
          >
            {running ? <PauseFill size={13} /> : <PlayFill size={13} />}
          </Button>
        </div>
      )}
      {statsOpen && (
        <Suspense fallback={null}>
          <PomodoroExpandedView onClose={() => setStatsOpen(false)} />
        </Suspense>
      )}
    </BaseWidget>
  );
};
