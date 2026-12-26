import { useEffect, useState } from 'react';
import { LookAway } from '../components/LookAway';
import { clearLookAwayDue, snoozeLookAway } from '../components/LookAway/hooks';
import { BREAK_READY, BREAK_FOG_MS, breakLeft } from '../constants/notch';

/**
 * What a website frames when a break is owed: the Look Away screen itself, on
 * the minute every other tab is counting. Ending it here (finished, skipped or
 * snoozed) clears the shared flag, which takes it off every tab.
 */
export default function BreakPage() {
  const [brk, setBrk] = useState(null);

  useEffect(() => {
    chrome.storage.local.get(['lookaway_due', 'lookaway_shown_at', 'um_notch_theme'], (stored) => {
      if (!stored.lookaway_due) return;
      const now = Date.now();
      const start = Number(stored.lookaway_shown_at) || now + BREAK_FOG_MS;
      setBrk({
        duration: Math.max(1, breakLeft(start, now)),
        arriveIn: Math.max(0, start - now),
        isDark: stored.um_notch_theme?.dark !== false,
      });
      // Lets the frame's owner hand it the page. Never said with nothing to show:
      // the frame is taken away again when this does not come.
      window.parent.postMessage({ type: BREAK_READY }, '*');
    });
  }, []);

  if (!brk) return null;
  return <LookAway {...brk} onDismiss={clearLookAwayDue} onSnooze={snoozeLookAway} />;
}
