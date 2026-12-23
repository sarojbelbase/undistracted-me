import { useEffect, useState } from 'react';
import { accounts } from '../components/settings/copy/accounts';
import { onClockTick } from '../utilities/sharedClock';
import { useSyncStore } from './useSyncStore';

const { sync, age } = accounts.text;

function ago(at) {
  const minutes = Math.floor((Date.now() - at) / 60_000);
  if (minutes < 1) return age.justNow;
  if (minutes < 60) return age.minutes(minutes);
  if (minutes < 24 * 60) return age.hours(Math.floor(minutes / 60));
  return age.days(Math.floor(minutes / (24 * 60)));
}

/** States where nothing syncs until the user does something. */
const PROBLEMS = new Set(['signed_out', 'no_access', 'full', 'newer']);
export const isSyncProblem = (state) => PROBLEMS.has(state);

/** A round that follows another keeps the old line: it runs every half minute. */
function wordsFor({ state, lastAt }) {
  if (state === 'idle' || state === 'syncing') return lastAt ? sync.synced(ago(lastAt)) : sync.syncing;
  return sync[state] ?? sync.failed;
}

/**
 * How sync is doing, in words.
 * @returns {{ text: string, state: string, problem: boolean }}
 */
export function useSyncLine() {
  const state = useSyncStore((s) => s.state);
  const lastAt = useSyncStore((s) => s.lastAt);
  const [text, setText] = useState(() => wordsFor({ state, lastAt }));
  useEffect(() => {
    const update = () => setText(wordsFor({ state, lastAt }));
    update();
    return onClockTick(update);
  }, [state, lastAt]);
  return { text, state, problem: isSyncProblem(state) };
}
