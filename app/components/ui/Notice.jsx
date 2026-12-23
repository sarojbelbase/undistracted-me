/**
 * Notice: a boxed message with its buttons on the right.
 *
 * For something that needs an answer: an unsaved recording, a save that failed,
 * "Discard your changes?". A line that only explains a field is a FieldNote.
 *
 * Props:
 *   tone     - "info" (default) | "warn" | "danger"
 *   action   - ReactNode; the button, or several in a fragment
 *   children - the message
 *   ...rest  - role, aria-label and other attributes for the box
 */
import { ExclamationCircleFill, ExclamationTriangleFill, InfoCircleFill } from '../../icons';
import '../../styles/_notice.scss';

const ICONS = {
  info: InfoCircleFill,
  warn: ExclamationTriangleFill,
  danger: ExclamationCircleFill,
};

export function Notice({ tone = 'info', action, children, ...rest }) {
  const Icon = ICONS[tone];
  return (
    <div {...rest} className="um-dt__callout auto-notice" data-tone={tone}>
      <Icon size={13} className="um-dt__callout-icon" aria-hidden="true" />
      <p className="w-caption auto-notice__text">{children}</p>
      {action ? <span className="auto-notice__actions">{action}</span> : null}
    </div>
  );
}
