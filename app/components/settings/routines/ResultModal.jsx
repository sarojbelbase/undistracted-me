import { LightningCharge } from 'react-bootstrap-icons';
import { Modal } from '../../ui/Modal';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { sanitizeUrl } from '../../../utilities/sanitize.js';

// ─── Result preview modal ─────────────────────────────────────────────────────

export function ResultModal({ result, onClose }) {
  const preStyle = {
    margin: 0,
    padding: 12,
    background: 'var(--w-surface-2)',
    borderRadius: 10,
    fontSize: 11,
    lineHeight: 1.5,
    overflow: 'auto',
    maxHeight: 280,
    color: 'var(--w-ink-2)',
  };

  return (
    <Modal
      onClose={onClose}
      ariaLabel="Routine result"
      className="routines-result-modal"
      style={{
        width: 520,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'calc(100vh - 40px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <AddDialogHeader
        icon={<LightningCharge size={15} color="var(--w-accent-fg)" />}
        title={result.name}
        subtitle="Result"
        onClose={onClose}
      />
      <div
        style={{
          padding: '14px 16px 16px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {result.previews.map((p, i) => {
          if (p.type === 'embedUrl') {
            const safeUrl = sanitizeUrl(p.url);
            if (!safeUrl) {
              return (
                <pre key={i} style={preStyle}>
                  {`Error: ${p.detail || 'Unsafe URL'}`}
                </pre>
              );
            }
            return (
              <iframe
                key={i}
                src={safeUrl}
                title="Embedded content"
                sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                loading="lazy"
                style={{
                  width: '100%',
                  height: 320,
                  border: '1px solid var(--card-border)',
                  borderRadius: 10,
                  background: '#fff',
                }}
              />
            );
          }
          return (
            <pre key={i} style={preStyle}>
              {p.ok ? JSON.stringify(p.data, null, 2) : `Error: ${p.detail}`}
            </pre>
          );
        })}
      </div>
    </Modal>
  );
}
