/**
 * ResultModal: what a routine brought back when it was run by hand, one step per
 * web data or web page action.
 *
 * Web pages load in a sandboxed frame, and only after their address passed
 * `sanitizeUrl`.
 */
import { LightningCharge } from '../../../icons';
import { NoInternet } from '../../ui/NoInternet';
import { Notice } from '../../ui/Notice';
import { DialogPages, DialogShell } from '../../ui/StepDialog';
import { useOnline } from '../../../hooks/useOnline';
import { sanitizeUrl } from '../../../utilities/sanitize.js';
import { ROUTINES_COPY } from './copy';
import { siteName } from './labels';

const COPY = ROUTINES_COPY.result;

/** Why web data did not load, in words. The routine reports it as a short code. */
function failure({ detail, status }) {
  if (detail === 'unsafe') return COPY.unsafe;
  return COPY.error(detail === 'status' ? COPY.reasons.status(status) : COPY.reasons[detail]);
}

const Problem = ({ children }) => <Notice tone="warn">{children}</Notice>;

function Preview({ preview }) {
  const online = useOnline();
  if (preview.type !== 'embedUrl') {
    if (preview.detail === 'offline') return <NoInternet fill text={COPY.offline} />;
    if (!preview.ok) return <Problem>{failure(preview)}</Problem>;
    return <pre className="rt-result__text">{JSON.stringify(preview.data, null, 2)}</pre>;
  }
  const url = sanitizeUrl(preview.url);
  if (!url) return <Problem>{COPY.unsafe}</Problem>;
  if (!online) return <NoInternet fill />; // the page loads by itself when it is back
  return (
    <iframe
      src={url}
      title={COPY.frame}
      sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      loading="lazy"
      className="rt-result__frame"
    />
  );
}

export function ResultModal({ result, onClose }) {
  const steps = result.previews.map((preview, i) => ({
    id: String(i),
    label: siteName(preview.url) || COPY.subtitle,
    hint: siteName(preview.url) || COPY.subtitle,
    content: <Preview preview={preview} />,
  }));
  return (
    <DialogShell
      ariaLabel={COPY.aria}
      icon={<LightningCharge size={15} color="var(--w-accent-fg)" />}
      title={result.name}
      subtitle={COPY.subtitle}
      onClose={onClose}
    >
      <DialogPages steps={steps} steady />
    </DialogShell>
  );
}
