/**
 * ResultModal: what a routine brought back when it was run by hand, one block per
 * web data or web page action.
 *
 * Web pages load in a sandboxed frame, and only after their address passed
 * `sanitizeUrl`.
 */
import { LightningCharge } from '../../../icons';
import { sanitizeUrl } from '../../../utilities/sanitize.js';
import { ROUTINES_COPY } from './copy';
import { FormDialog } from './FormDialog';

const COPY = ROUTINES_COPY.result;

/** Why web data did not load, in words. The routine reports it as a short code. */
function failure({ detail, status }) {
  if (detail === 'unsafe') return COPY.unsafe;
  return COPY.error(detail === 'status' ? COPY.reasons.status(status) : COPY.reasons[detail]);
}

function Preview({ preview }) {
  if (preview.type !== 'embedUrl') {
    return (
      <pre className="rt-result__text">
        {preview.ok ? JSON.stringify(preview.data, null, 2) : failure(preview)}
      </pre>
    );
  }
  const url = sanitizeUrl(preview.url);
  if (!url) return <pre className="rt-result__text">{COPY.unsafe}</pre>;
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
  return (
    <FormDialog
      width={520}
      ariaLabel={COPY.aria}
      icon={<LightningCharge size={15} color="var(--w-accent-fg)" />}
      title={result.name}
      subtitle={COPY.subtitle}
      onClose={onClose}
    >
      {result.previews.map((preview, i) => (
        <Preview key={i} preview={preview} />
      ))}
    </FormDialog>
  );
}
