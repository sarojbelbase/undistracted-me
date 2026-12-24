/**
 * SupportDialog: asks to help keep the app going. Only the look: `SupportNudge`
 * reads the store and decides when it shows and what finished something calls
 * `triggerSupportNudge(...)`.
 */
import { StarFill } from '../icons';
import { MomoMark } from '../assets/svg/MomoMark';
import { SUPPORT } from '../constants/asks';
import { GITHUB_URL, MOMO_URL } from '../constants/urls';
import { AskDialog, AskLink } from './ui/AskDialog';

export function SupportDialog({ open = true, onClose = () => {} }) {
  if (!open) return null;
  return (
    <AskDialog
      icon={<MomoMark size={20} />}
      title={SUPPORT.title}
      subtitle={SUPPORT.subtitle}
      link={{ label: SUPPORT.link, href: MOMO_URL }}
      no={{ label: SUPPORT.no, onClick: onClose }}
      onClose={onClose}
    >
      <div className="um-ask">
        <p>{SUPPORT.text}</p>
        <p>{SUPPORT.plan}</p>
      </div>
      <AskLink icon={<StarFill size={14} />} title={SUPPORT.star.title} text={SUPPORT.star.text} href={GITHUB_URL} />
    </AskDialog>
  );
}
