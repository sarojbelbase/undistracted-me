/**
 * FieldNote: the one short line under a field.
 *
 * Quiet by default. `tone="warn"` is something to know that still saves,
 * `tone="error"` is something to correct, `tone="ok"` confirms it is fine. A tone
 * is read out when it appears; pass `role={null}` for a line that is always there.
 * `action` is a ghost button at the end of the line.
 */
import { CheckCircleFill, ExclamationCircleFill, ExclamationTriangleFill } from '../../icons';
import '../../styles/_form-parts.scss';

const ICONS = {
  ok: CheckCircleFill,
  warn: ExclamationTriangleFill,
  error: ExclamationCircleFill,
};

const ROLES = { ok: 'status', warn: 'status', error: 'alert' };

export function FieldNote({ id, tone, role = ROLES[tone], action, children }) {
  const Icon = ICONS[tone];
  return (
    <div id={id} role={role} className="w-caption um-note" data-tone={tone}>
      {Icon ? <Icon size={12} aria-hidden="true" /> : null}
      <span className="um-note__text">{children}</span>
      {action ? <span className="settings-section__action">{action}</span> : null}
    </div>
  );
}
