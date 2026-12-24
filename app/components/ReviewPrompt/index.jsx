/**
 * ReviewPrompt: asks once for a rating, after ten focus sessions. The link goes to
 * the store of this browser. ✕ only puts it off, the two buttons end it for good.
 */
import { StarFill } from '../../icons';
import { REVIEW } from '../../constants/asks';
import { CHROME_STORE_URL, FIREFOX_ADDONS_URL } from '../../constants/urls';
import { AskDialog } from '../ui/AskDialog';
import { FOCUS_SESSIONS_THRESHOLD, useReviewPromptStore } from './reviewPromptStore';

const isFirefox = typeof navigator !== 'undefined' && /Firefox\//i.test(navigator.userAgent);
const STORE = isFirefox
  ? { url: FIREFOX_ADDONS_URL, name: 'Firefox Add-ons' }
  : { url: CHROME_STORE_URL, name: 'Chrome Web Store' };

export function ReviewPrompt() {
  const open = useReviewPromptStore((s) => s.open);
  const sessions = useReviewPromptStore((s) => s.focusSessionCount);
  const dismiss = useReviewPromptStore((s) => s.dismiss);
  const close = useReviewPromptStore((s) => s.close);
  if (!open) return null;

  return (
    <AskDialog
      icon={<StarFill size={15} color="var(--w-accent-fg)" />}
      title={REVIEW.title}
      subtitle={REVIEW.subtitle(Math.max(sessions, FOCUS_SESSIONS_THRESHOLD))}
      link={{ label: REVIEW.link(STORE.name), href: STORE.url, onOpen: dismiss }}
      no={{ label: REVIEW.no, onClick: dismiss }}
      onClose={close}
    >
      <div className="um-ask">
        <p>{REVIEW.text(STORE.name)}</p>
      </div>
    </AskDialog>
  );
}
