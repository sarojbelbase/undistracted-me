/**
 * RecordDialog: name a flow and say where it starts, then let the service worker
 * open that tab and record.
 *
 * The address goes through the shared `sanitizeUrl` (http and https only) and is
 * checked when the field is left or Enter is pressed, never while typing. What
 * the worker answers (a page that can't be recorded, another recording) shows
 * under the same field.
 *
 * @since 5.4.0
 */
import { useId, useState } from 'react';
import { CursorFill } from '../../../icons';
import { Input } from '../../ui/Input';
import { SettingsField } from '../../ui/SettingsSection';
import { snackbar } from '../../ui/Snackbar';
import { sanitizeUrl } from '../../../utilities/sanitize';
import { FieldNote } from '../routines/FieldNote';
import { FormDialog } from '../routines/FormDialog';
import { FLOWS_COPY } from './copy';
import { sendMessage } from './sendMessage';

const COPY = FLOWS_COPY.record;

export function RecordDialog({ onClose }) {
  const formId = useId();
  const noteId = useId();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const safeUrl = sanitizeUrl(url);
  const problem = error || (checked && url.trim() && !safeUrl ? COPY.url.invalid : '');

  const start = async (e) => {
    e.preventDefault();
    if (!safeUrl || starting) return;
    setStarting(true);
    setError('');
    const response = await sendMessage({ type: 'um_flow_rec_start', name: name.trim(), url: safeUrl });
    setStarting(false);
    if (!response) {
      setError(COPY.errors.noExtension);
      return;
    }
    if (response.ok === false) {
      setError(COPY.errors[response.reason] ?? COPY.errors.other);
      return;
    }
    snackbar(FLOWS_COPY.notices.recordingStarted);
    onClose();
  };

  return (
    <FormDialog
      icon={<CursorFill size={15} color="var(--w-accent-fg)" />}
      title={COPY.title}
      subtitle={COPY.subtitle}
      cancel={COPY.cancel}
      submit={starting ? COPY.submitting : COPY.submit}
      submitDisabled={!safeUrl || starting}
      form={formId}
      onClose={onClose}
    >
      <form id={formId} onSubmit={start}>
        <SettingsField label={COPY.name.label}>
          <Input
            pill
            value={name}
            placeholder={COPY.name.placeholder}
            aria-label={COPY.name.aria}
            onChange={(e) => setName(e.target.value)}
          />
        </SettingsField>
        <SettingsField label={COPY.url.label}>
          <Input
            pill
            value={url}
            inputMode="url"
            placeholder={COPY.url.placeholder}
            aria-label={COPY.url.label}
            aria-invalid={problem ? true : undefined}
            aria-describedby={noteId}
            onChange={(e) => {
              setUrl(e.target.value);
              setChecked(false);
              setError('');
            }}
            onBlur={() => setChecked(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setChecked(true);
            }}
          />
          <FieldNote id={noteId} tone={problem ? 'error' : undefined}>
            {problem || COPY.url.hint}
          </FieldNote>
        </SettingsField>
        <FieldNote>{COPY.noteFact}</FieldNote>
      </form>
    </FormDialog>
  );
}
