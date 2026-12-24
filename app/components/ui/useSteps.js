import { useCallback, useEffect, useRef, useState } from 'react';

const LEAVE_MS = 150;
const ENTER_MS = 200;

/**
 * useSteps: which step is showing and how it travels there. The old step fades
 * out the way you are going, then the next one settles in.
 *
 * Shared by the Quick Tour and StepDialog, so every step in the app moves alike.
 * The CSS reads `motion` as classes: is-leaving, is-entering and is-back.
 */
export function useSteps(count, start = 0) {
  const [index, setIndex] = useState(start);
  const [phase, setPhase] = useState('idle'); // 'idle' | 'leaving' | 'entering'
  const [back, setBack] = useState(false); // which way the last move went
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const goTo = useCallback((next) => {
    if (next < 0 || next >= count || next === index || phase === 'leaving') return;
    clearTimeout(timer.current);
    setBack(next < index);
    setPhase('leaving');
    timer.current = setTimeout(() => {
      setIndex(next);
      setPhase('entering');
      timer.current = setTimeout(() => setPhase('idle'), ENTER_MS);
    }, LEAVE_MS);
  }, [count, index, phase]);

  const motion = [phase === 'leaving' && 'is-leaving', phase === 'entering' && 'is-entering', back && 'is-back']
    .filter(Boolean)
    .join(' ');
  // A step that stops existing (a choice took it away) must not leave a gap.
  return { index: Math.max(0, Math.min(index, count - 1)), phase, motion, goTo };
}
