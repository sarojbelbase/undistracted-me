/**
 * RecordDialog: name a flow and pick the start URL, then let the service
 * worker open that tab and start recording.
 *
 * URL validation uses the shared `sanitizeUrl` (http/https only). Enter in the
 * URL field submits; focus returns to the page on close via Modal. Errors from
 * the worker (unsupported page, another recording) show inline.
 *
 * @since 5.4.0
 */
import { useState } from 'react';
import { CursorFill } from '../../../icons';
import { Modal } from '../../ui/Modal';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { snackbar } from '../../ui/Snackbar';
import { sanitizeUrl } from '../../../utilities/sanitize';

function sendMessage(payload) {
  return new Promise((resolve) => {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
        resolve(null);
        return;
      }
      chrome.runtime.sendMessage(payload, (response) => {
        void chrome.runtime.lastError;
        resolve(response ?? null);
      });
    } catch {
      resolve(null);
    }
  });
}

const START_ERRORS = {
  unsupported: "This page can't be recorded. Open a normal website and try again.",
  busy: 'Another recording is already running. Stop it first.',
  no_tab: 'Could not open that page. Try again.',
};

export function RecordDialog({ onClose }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const safeUrl = sanitizeUrl(url);

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!safeUrl || starting) return;
    setStarting(true);
    setError('');
    const response = await sendMessage({
      type: 'um_flow_rec_start',
      name: name.trim(),
      url: safeUrl,
    });
    setStarting(false);
    if (!response) {
      // Web build / dev server: there is no service worker to drive the tab.
      setError('Recording needs the browser extension.');
      return;
    }
    if (response.ok === false) {
      setError(START_ERRORS[response.reason] ?? 'Could not start recording. Try again.');
      return;
    }
    snackbar('Recording started. Do your steps in the tab, then stop and save.');
    onClose();
  };

  const urlError = touched && !safeUrl;

  return (
    <Modal
      onClose={onClose}
      ariaLabel="Record a flow"
      style={{
        width: 400,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'calc(100vh - 40px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <AddDialogHeader
        icon={<CursorFill size={15} color="var(--w-accent-fg)" />}
        title="Record a flow"
        subtitle="Steps are captured in one tab."
        onClose={onClose}
      />

      <form className="fl-dialog" onSubmit={submit}>
        <Input
          pill
          autoFocus
          value={name}
          placeholder="Morning report"
          aria-label="Flow name"
          onChange={(e) => setName(e.target.value)}
        />
        <div className="fl-dialog__field">
          <Input
            pill
            value={url}
            placeholder="https://example.com"
            aria-label="Start at"
            aria-invalid={urlError ? 'true' : undefined}
            onChange={(e) => {
              setUrl(e.target.value);
              setError('');
            }}
            onBlur={() => setTouched(true)}
          />
          <span className="fl-dialog__hint">The tab opens here and recording starts.</span>
          {urlError ? (
            <span className="fl-dialog__error" role="alert">
              Enter a full address, like https://example.com
            </span>
          ) : null}
          {error ? (
            <span className="fl-dialog__error" role="alert">
              {error}
            </span>
          ) : null}
        </div>

        <div className="fl-dialog__footer">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={starting}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" disabled={!safeUrl || starting}>
            {starting ? 'Starting…' : 'Start recording'}
          </Button>
        </div>
        <p className="fl-dialog__note">
          A bar shows while recording. A password you type becomes a hidden detail, encrypted on this device. Card and one-time code fields are skipped.
        </p>
      </form>
    </Modal>
  );
}
