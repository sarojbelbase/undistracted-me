/**
 * QuickTour (revamp): a short, personal first run that makes real choices.
 *
 * Replaced the old tour and its .qt-* classes. Its .qt2-* styles live in
 * app/styles/_quick-tour.scss, imported below so they load with this chunk.
 *
 * Steps (see tourModel.TOUR_STEPS):
 *   full      Look · Date · Widgets · Profiles · Moving around · More
 *   whatsnew  Profiles · More            (upgraders from before TOUR_MAJOR)
 *
 * What the person decides, and when it takes effect:
 *   Look      accent, surface, mode      live (it is the preview)
 *   Date      calendar (CE or BS), clock live too
 *   Widgets   a starter set              on Finish (untouched: no change)
 *   Profiles  which presets to add       on Finish (never auto-activated)
 *   Skip      commits nothing; the live look stays
 *
 * State machine (one line each so it can be tested without a DOM):
 *   hidden    --600ms delay-->  open(step 0)
 *   open(n)   --Next/Back/dot--> leaving --150ms--> entering --200ms--> open(m)
 *   open(n)   --Finish or "Open" row--> commit --> closing --240ms--> hidden
 *   open(n)   --Skip or Esc-->          (no commit) closing --> hidden
 *   hidden    markQuickTourSeen(APP_VERSION) so it never shows again
 *
 * Behaviour changes worth knowing:
 *   - Backdrop click no longer dismisses. People are mid-choice; a stray click
 *     must not throw it away (H5). Esc and the Skip button still do.
 *   - Arrow keys no longer change steps globally. They belong to the swatch
 *     radiogroup. Next and Back are buttons.
 *   - It is a real modal dialog: role="dialog", aria-modal, labelled by the step
 *     title, focus trapped inside, focus returned to where it came from.
 *   - The dialog keeps one size on every step (see .qt2-body): Next stays under
 *     the cursor. A new step has to fit it; one that cannot is doing too much.
 *
 * Telemetry: QUICK_TOUR_COMPLETED and QUICK_TOUR_SKIPPED carry counts and the id
 * of the picked starter set (tourModel.tourOutcome), never names or content.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from '../../icons';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useUIStore } from '../../store/useUIStore';
import { Button } from '../ui/Button';
import { APP_VERSION } from '../../constants/version';
import { track, TELEMETRY_EVENTS } from '../../utilities/telemetry';
import { saveTourOutcome } from '../../utilities/telemetry/usageSnapshot';
import {
  TOUR_STEPS,
  commitTour,
  initTourState,
  tourOutcome,
  tourReducer,
  tourVariantFor,
} from './tourModel';
import { LookStep } from './steps/LookStep';
import { DateStep } from './steps/DateStep';
import { WidgetsStep } from './steps/WidgetsStep';
import { ProfilesStep } from './steps/ProfilesStep';
import { MovesStep } from './steps/MovesStep';
import { MoreStep } from './steps/MoreStep';
import "../../styles/_quick-tour.scss";

const SHOW_DELAY_MS = 600;
const LEAVE_MS = 150;
const ENTER_MS = 200;
const CLOSE_MS = 240;

/** Keep Tab inside the dialog, and give focus back when it closes. */
function useFocusTrap(ref, active) {
  useEffect(() => {
    if (!active) return undefined;
    const node = ref.current;
    const previous = document.activeElement;
    node?.focus();

    const onKey = (e) => {
      if (e.key !== 'Tab' || !node) return;
      const focusable = [
        ...node.querySelectorAll('button:not([disabled]), a[href], input, select, summary'),
      ].filter((el) => el.tabIndex >= 0 && el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [ref, active]);
}

export function QuickTour() {
  const seen = useSettingsStore((s) => s.quickTourSeenVersion);
  const markSeen = useSettingsStore((s) => s.markQuickTourSeen);

  const variant = tourVariantFor(seen);
  const steps = variant ? TOUR_STEPS[variant] : [];

  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState('idle'); // 'idle' | 'leaving' | 'entering'
  const [back, setBack] = useState(false); // which way the last move went
  const [selection, dispatch] = useReducer(tourReducer, undefined, initTourState);

  const cardRef = useRef(null);
  const timers = useRef([]);
  const later = useCallback((fn, ms) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const step = steps[index];
  const lastIndex = steps.length - 1;

  // Mount after a beat so the canvas paints first.
  useEffect(() => {
    if (!variant) return undefined;
    track(TELEMETRY_EVENTS.QUICK_TOUR_SHOWN, { variant });
    const t = setTimeout(() => setOpen(true), SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [variant]);

  // One event each time a step becomes current (including the first).
  useEffect(() => {
    if (!open || !variant || !step) return;
    track(TELEMETRY_EVENTS.QUICK_TOUR_STEP_VIEWED, { variant, step: step.id, index });
  }, [open, variant, step, index]);

  useFocusTrap(cardRef, open);

  const goTo = useCallback(
    (next) => {
      if (next < 0 || next > lastIndex || next === index || phase !== 'idle') return;
      setBack(next < index);
      setPhase('leaving');
      later(() => {
        setIndex(next);
        setPhase('entering');
        later(() => setPhase('idle'), ENTER_MS);
      }, LEAVE_MS);
    },
    [index, lastIndex, phase, later],
  );

  const close = useCallback(
    ({ commit = false, tab = null } = {}) => {
      if (closing) return;
      if (commit) commitTour(selection, variant);
      saveTourOutcome(commit ? 'done' : 'skip');
      track(commit ? TELEMETRY_EVENTS.QUICK_TOUR_COMPLETED : TELEMETRY_EVENTS.QUICK_TOUR_SKIPPED, {
        variant,
        step: step?.id,
        ...tourOutcome(selection, variant),
      });
      setClosing(true);
      later(() => {
        markSeen(APP_VERSION);
        setOpen(false);
        if (tab) useUIStore.getState().openSettingsDialog(tab);
      }, CLOSE_MS);
    },
    [closing, selection, variant, step, later, markSeen],
  );

  // Escape skips. (Arrow keys belong to the swatch radiogroup, not the tour.)
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close({ commit: false });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!variant || !open || !step) return null;

  const isLast = index === lastIndex;
  const bodyClass = ['qt2-body', phase === 'leaving' && 'is-leaving', phase === 'entering' && 'is-entering', back && 'is-back']
    .filter(Boolean)
    .join(' ');

  return createPortal(
    <div className="qt2-overlay">
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="qt2-title"
        tabIndex={-1}
        className={`qt2-card ${closing ? 'is-closing' : ''}`}
      >
        <div className={bodyClass}>
          {step.id === 'look' && <LookStep />}
          {step.id === 'date' && <DateStep />}
          {step.id === 'widgets' && <WidgetsStep selection={selection} dispatch={dispatch} />}
          {step.id === 'profiles' && <ProfilesStep selected={selection.profiles} dispatch={dispatch} />}
          {step.id === 'moves' && <MovesStep />}
          {step.id === 'more' && (
            <MoreStep variant={variant} onOpenSettings={(tab) => close({ commit: true, tab })} />
          )}
        </div>

        <div className="qt2-foot">
          <div className="qt2-foot__side">
            {index > 0 && (
              <Button variant="ghost" size="sm" onClick={() => goTo(index - 1)}>
                <ArrowLeft size={12} aria-hidden="true" />
                Back
              </Button>
            )}
            {!isLast && (
              <Button variant="ghost" size="sm" onClick={() => close({ commit: false })}>
                Skip tour
              </Button>
            )}
          </div>

          <nav className="qt2-dots" aria-label="Tour progress">
            {steps.map((s, i) => (
              <Button variant="bare"
                key={s.id}
                type="button"
                className="qt2-dotbtn"
                aria-label={`Step ${i + 1} of ${steps.length}: ${s.label}`}
                aria-current={i === index ? 'step' : undefined}
                onClick={() => goTo(i)}
              >
                <span className={`qt2-dot ${i === index ? 'is-active' : ''}`} />
              </Button>
            ))}
          </nav>

          <div className="qt2-foot__side qt2-foot__side--end">
            {isLast ? (
              <Button variant="primary" onClick={() => close({ commit: true })}>
                Finish
              </Button>
            ) : (
              <Button variant="primary" onClick={() => goTo(index + 1)}>
                Next: {step.next}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
