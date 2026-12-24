/**
 * The unread mail count next to a profile. Both draw nothing while the count is
 * off or not known (mail/useMailStore.js), so they can stand anywhere.
 */
import { EnvelopeFill } from '../../icons';
import { inboxUrl } from '../../mail/gmail';
import { useUnread } from '../../mail/useMailStore';
import { profiles as words } from '../settings/copy/profiles';
import { TooltipBtn } from './TooltipBtn';
import { openExternal } from './eventActions';

const { mail } = words.text;
const MOST = 999;
/** Long numbers would push the name away. */
const short = (count) => (count > MOST ? `${MOST}+` : `${count}`);

/** "2 unread" on an island, which opens the inbox. The envelope alone when all is read. */
export function UnreadButton({ profile, className = '' }) {
  const count = useUnread(profile.id);
  if (count === null) return null;
  return (
    <TooltipBtn
      tooltip={count > 0 ? mail.open : mail.none}
      aria-label={`${count > 0 ? mail.unread(count) : mail.none}. ${mail.open}`}
      className={`um-unread ${className}`.trim()}
      onClick={() => openExternal(inboxUrl(profile.account?.email))}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <EnvelopeFill size={13} aria-hidden="true" />
      {count > 0 && (
        <span className="um-unread__count">
          {short(count)}<span className="um-unread__word"> {mail.word}</span>
        </span>
      )}
    </TooltipBtn>
  );
}

/** The number in a list of profiles. Nothing when all is read. */
export function UnreadCount({ profileId }) {
  const count = useUnread(profileId);
  if (!count) return null;
  return (
    <span className="um-unread">
      <EnvelopeFill size={12} aria-hidden="true" />
      <span className="um-unread__count" aria-hidden="true">{short(count)}</span>
      <span className="um-sr-only">{mail.unread(count)}</span>
    </span>
  );
}
