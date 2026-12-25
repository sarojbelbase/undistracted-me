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
  formatTime, saveSession, firePomodoroComplete, claimEnd, sessionId, setSessionNote,
  POMODORO_ADOPTED_EVENT,
} from './utils';
import { onClockTick } from '../../utilities/sharedClock';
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
const IDLE = Object.freeze({
  phase: PHASE.PICK, preset: null, duration: 0, remaining: 0, running: false, sessionType: SESSION_TYPE.FOCUS,
});

/**
 * A deadline on a whole second, which is when the shared clock ticks: what is
 * left then counts down by one each tick. Rounded up, so the picked time stays a
 * full second and a session is never short.
 */
const deadlineIn = (secs) => Math.ceil(Date.now() / 1000 + secs) * 1000;

/** Whole seconds to the deadline, never more than were left before. */
const secondsLeft = (endTime, before) =>
  Math.max(0, Math.min(before, Math.ceil((endTime - Date.now()) / 1000)));

const readTimer = (id) => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.pomodoroTimerState(id)));
    return raw?.phase && raw.phase !== PHASE.PICK ? raw : null;
  } catch {
    return null;
  }
};

/**
 * A stored session as it stands now. Null once it has run out: restoring a
 * "done" state would end it again.
 */
const asOfNow = (raw) => {
  if (!raw.running || !raw.endTime) return raw;
  const remaining = secondsLeft(raw.endTime, raw.remaining ?? Infinity);
  return remaining > 0 ? { ...raw, remaining } : null;
};

const loadTimer = (id) => {
  // Per-instance state first: the per-widget key is scoped by id so duplicated
  // pomodoros restore their own timer, not each other's.
  const own = readTimer(id);
  if (own) return asOfNow(own);

  // Focus Mode sync fallback: only the canonical "pomodoro" instance reads (and
  // writes) the shared `fm_pomodoro` key; duplicates must not clobber it.
  if (id === "pomodoro") {
    try {
      const fmRaw = localStorage.getItem(STORAGE_KEYS.POMODORO);
      if (fmRaw) {
        const fm = JSON.parse(fmRaw);
        if (fm.running && fm.endTime) {
          const remaining = Math.ceil((fm.endTime - Date.now()) / 1000);
          if (remaining > 0) {
            return {
              phase: fm.sessionType === SESSION_TYPE.BREAK ? PHASE.BREAK : PHASE.TIMER,
              preset: fm.preset,
              duration: fm.total,
              remaining,
              running: true,
              endTime: fm.endTime,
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
    // Kept as given: it is how other tabs know this is the same session.
    endTime: state.running ? state.endTime : undefined,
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
  const completedRef = useRef(false);
  // The history record of the session that just ended, for its note.
  const finishedRef = useRef(null);
  // Stable ref mirroring `note` so startBreak can read the latest note without
  // changing its own dependency list (which would cancel the auto-break timer).
  const noteRef = useRef('');
  // Wall-clock deadline + mirror of `remaining` so the countdown survives
  // background-tab throttling.
  const remainingRef = useRef(remaining);
  const endTimeRef = useRef(init?.running ? init.endTime : null);
  // What the stored records say. Null until this tab has written or read them.
  const storedRef = useRef(null);
  // A session started in another tab keeps its rain there.
  const rainElsewhereRef = useRef(false);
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
    if (rainActive && !rainElsewhereRef.current) playRain();
    else pauseRain();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rainActive]);

  // ── Start a timer (focus or break) ────────────────────────────────────
  const startTimer = useCallback((secs, label, type = SESSION_TYPE.FOCUS, running = true) => {
    // A new focus session started here belongs to the canvas; a break keeps its parent's origin.
    if (type === SESSION_TYPE.FOCUS) {
      originRef.current = { source: SOURCE.CANVAS, host: '' };
      rainElsewhereRef.current = false;
    }
    endTimeRef.current = running ? deadlineIn(secs) : null;
    const next = {
      phase: type === SESSION_TYPE.BREAK ? PHASE.BREAK : PHASE.TIMER,
      preset: label,
      duration: secs,
      remaining: secs,
      running,
      sessionType: type,
      endTime: endTimeRef.current,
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

  const toggleRunning = useCallback(() => {
    rainElsewhereRef.current = false;
    setRunning((r) => !r);
  }, []);

  const saveNote = useCallback(() => {
    const text = noteRef.current.trim();
    if (finishedRef.current && text) setSessionNote(finishedRef.current, text);
  }, []);

  // ── Back to pick ──────────────────────────────────────────────────────
  const backToPick = useCallback(() => {
    saveNote();
    finishedRef.current = null;
    noteRef.current = '';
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
  }, [id, phase, preset, duration, sessionType, saveNote]);

  // ── Start break (after focus session completes) ───────────────────────
  const startBreak = useCallback(() => {
    // The break replaces the done state, so keep the note typed there.
    saveNote();
    finishedRef.current = null;
    const breakSecs = (breakDuration || 5) * 60;
    // Run immediately: "auto-start" should actually start the countdown, not
    // stage a paused break the user must manually resume.
    startTimer(breakSecs, TIMER.breakPreset(breakDuration), SESSION_TYPE.BREAK, true);
  }, [breakDuration, startTimer, saveNote]);

  // ── Timer tick effect ─────────────────────────────────────────────────
  useEffect(() => {
    if (!running) {
      endTimeRef.current = null;
      return undefined;
    }
    if (done) return undefined;
    endTimeRef.current ??= deadlineIn(remainingRef.current);
    // Read from the deadline, so a throttled hidden tab corrects itself. A
    // session has to end there too.
    return onClockTick(
      () => setRemaining((left) => secondsLeft(endTimeRef.current, left)),
      { background: true },
    );
  }, [running, done]);

  // ── Persist timer state + sync to Focus Mode ─────────────────────────
  // What a write would change. Time passing is not in it: the deadline says it.
  const signatureOf = useCallback((s) => (s.phase === PHASE.PICK ? PHASE.PICK : JSON.stringify([
    s.phase, s.running, s.running ? s.endTime : s.remaining, s.preset, s.duration, s.sessionType,
    soundEnabled, autoBreak, breakDuration,
  ])), [soundEnabled, autoBreak, breakDuration]);

  // Written only when something changes. A repeated write could undo a pause
  // that another tab made a moment before.
  useEffect(() => {
    // The completion effect ends it, once for all tabs.
    if (done) return;
    const state = {
      phase, preset, duration, remaining, running, sessionType, endTime: endTimeRef.current,
    };
    const signature = signatureOf(state);
    if (signature === storedRef.current) return;
    const first = storedRef.current === null;
    storedRef.current = signature;

    // Only the canonical "pomodoro" instance touches the shared `fm_pomodoro`
    // key; duplicates keep to their own per-widget key so they don't clobber
    // Focus Mode's countdown.
    const isCanonical = id === "pomodoro";
    if (phase !== PHASE.PICK && running) {
      if (isCanonical) {
        const fmState = {
          running: true,
          remaining,
          // Persist the wall-clock end time so Focus Mode can keep the countdown
          // ticking even though this widget is unmounted while FM is active.
          endTime: state.endTime,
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
        writeNotchPomodoro({
          running: true,
          endTime: fmState.endTime,
          duration: fmState.total,
          sessionType,
          preset,
          source: fmState.source,
          host: fmState.host,
          owner: 'app',
        });
      }
      persist(state);
      return;
    }
    if (phase !== PHASE.PICK && remaining > 0) persist(state);
    if (isCanonical) {
      // A tab that just opened clears nothing: a session that has run out may
      // still be waiting for the tab that counts it.
      if (!(first && phase === PHASE.PICK)) localStorage.removeItem(STORAGE_KEYS.POMODORO);
      writeNotchPomodoro(null, { soon: first });
    }
  }, [id, persist, signatureOf, done, phase, running, remaining, preset, duration, sessionType, soundEnabled, autoBreak, breakDuration]);

  // ── Take over what is stored ──────────────────────────────────────────
  const apply = useCallback((next) => {
    saveNote();
    finishedRef.current = null;
    completedRef.current = false;
    noteRef.current = '';
    originRef.current = { source: next.source ?? SOURCE.CANVAS, host: next.host ?? '' };
    endTimeRef.current = next.running ? next.endTime : null;
    storedRef.current = signatureOf(next);
    setNote('');
    setShowCustom(false);
    setPreset(next.preset ?? null);
    setDuration(next.duration ?? 0);
    setRemaining(next.remaining ?? 0);
    setSessionType(next.sessionType ?? SESSION_TYPE.FOCUS);
    setRunning(!!next.running);
    setPhase(next.phase);
  }, [saveNote, signatureOf]);

  // ── Fire completion side-effects when timer reaches 0 ─────────────────
  useEffect(() => {
    if (!done || completedRef.current) return undefined;
    const endTime = endTimeRef.current;
    const isFocus = sessionType === SESSION_TYPE.FOCUS;
    const key = STORAGE_KEYS.pomodoroTimerState(id);
    const claim = claimEnd(key, endTime, {
      preset: preset || 'Custom',
      duration,
      completedAt: Date.now(),
      type: sessionType,
      note: '',
      completed: true,
      startedFrom: originRef.current.source,
      completedFrom: SOURCE.CANVAS,
      host: originRef.current.host,
    });
    if (claim === 'gone') {
      const raw = readTimer(id);
      apply((raw && asOfNow(raw)) || IDLE);
      return undefined;
    }

    completedRef.current = true;
    finishedRef.current = sessionId(endTime);
    setRunning(false);
    // Another tab chimed and looks after what comes next.
    if (claim === 'done') return undefined;

    localStorage.removeItem(key);
    if (id === 'pomodoro') {
      localStorage.removeItem(STORAGE_KEYS.POMODORO);
      writeNotchPomodoro(null);
    }
    firePomodoroComplete({ sessionType, preset, soundEnabled });

    // Auto-start the break timer when enabled (focus sessions only).
    if (isFocus && autoBreak) {
      const t = setTimeout(() => startBreak(), 1200);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [done, sessionType, preset, duration, soundEnabled, autoBreak, startBreak, apply, id]);

  // ── Another tab shares this timer ─────────────────────────────────────
  // The tab where someone acts writes it. The others follow and write nothing.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== STORAGE_KEYS.pomodoroTimerState(id)) return;
      const raw = readTimer(id);
      // Cleared because it ran out: this tab shows that by itself.
      const ranOut = completedRef.current || (endTimeRef.current && Date.now() >= endTimeRef.current);
      const next = raw ? asOfNow(raw) : !ranOut && IDLE;
      if (!next || signatureOf(next) === storedRef.current) return;
      if (!next.running || next.sessionType === SESSION_TYPE.FOCUS) rainElsewhereRef.current = true;
      apply(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [id, apply, signatureOf]);

  // ── A session started from the notch on a website was picked up ───────
  // The canonical widget re-reads its persisted state so the live countdown
  // appears without a remount. Duplicated widgets never take over a session.
  useEffect(() => {
    if (id !== 'pomodoro') return undefined;
    const onAdopted = () => {
      const t = loadTimer(id);
      if (t) apply(t);
    };
    window.addEventListener(POMODORO_ADOPTED_EVENT, onAdopted);
    return () => window.removeEventListener(POMODORO_ADOPTED_EVENT, onAdopted);
  }, [id, apply]);

  // ── Callbacks for DoneState ───────────────────────────────────────────
  const handleNoteChange = useCallback((val) => { setNote(val); noteRef.current = val; }, []);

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
      face = <GlanceTile row={strip} value={value} label={isBreak ? TILE.done.break : TILE.done.focus} sub={sub} onClick={backToPick} ariaLabel={aria} />;
    } else {
      const { label, sub } = !running ? TILE.paused : isBreak ? TILE.break : TILE.focus;
      face = (
        <GlanceTile
          row={strip}
          value={formatTime(remaining)}
          label={typeof label === 'function' ? label(formatMinutes(duration / 60)) : label}
          sub={sub}
          onClick={toggleRunning}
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
          onDone={backToPick}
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
            onClick={toggleRunning}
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
