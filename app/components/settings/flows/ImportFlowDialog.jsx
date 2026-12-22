/**
 * ImportFlowDialog: review a shared flow before it is added.
 *
 * Shows what the file holds (steps, start site) and, before anything is saved,
 * which details the person must enter themselves. Shared files never carry a
 * password or any saved detail, so the list is the to-do for the next screen.
 * Mirrors RecordDialog: Modal, AddDialogHeader, pill Input, footer buttons.
 *
 * @since 5.5.0
 */
import { useState } from 'react';
import { Upload, InfoCircle, LockFill } from '../../../icons';
import { Modal } from '../../ui/Modal';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { hostOf } from '../../../flows/inputs';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function ImportFlowDialog({ parsed, onImport, onClose }) {
  const [name, setName] = useState(parsed.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const needed = parsed.inputs;
  const host = hostOf(parsed.startUrl ? new URL(parsed.startUrl).origin : '');

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await onImport(name.trim() || parsed.name);
    } catch (err) {
      setSaving(false);
      setError(
        err?.code === 'limit'
          ? 'You have reached the limit of 50 flows. Delete one first.'
          : 'Could not add this flow. Try again.',
      );
    }
  };

  return (
    <Modal
      onClose={onClose}
      ariaLabel="Import a flow"
      style={{
        width: 400,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'calc(100vh - 40px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <AddDialogHeader
        icon={<Upload size={15} color="var(--w-accent-fg)" />}
        title="Import a flow"
        subtitle={`${plural(parsed.stepCount, 'step')}${host ? `, starts at ${host}` : ''}`}
        onClose={onClose}
      />

      <form className="fl-dialog" onSubmit={submit}>
        <Input
          pill
          autoFocus
          value={name}
          aria-label="Flow name"
          onChange={(e) => setName(e.target.value)}
        />

        {needed.length > 0 ? (
          <div className="fl-dialog__field">
            <span className="w-label">You will need to enter</span>
            <ul className="fl-need" aria-label="Details you need to enter">
              {needed.map((input) => (
                <li key={input.id} className="fl-need__item">
                  <LockFill size={11} aria-hidden="true" />
                  <span className="fl-need__label">{input.label}</span>
                  {input.origin ? <span className="fl-need__site">{hostOf(input.origin)}</span> : null}
                </li>
              ))}
            </ul>
            <div className="um-dt__callout">
              <InfoCircle size={13} className="um-dt__callout-icon" />
              <p className="um-dt__callout-text">
                Passwords, details and typed text are never shared. After you add this flow, open it and fill these in. It can not run until you do.
              </p>
            </div>
          </div>
        ) : (
          <p className="fl-dialog__note">This flow needs no details. You can run it right after adding it.</p>
        )}

        {error ? (
          <span className="fl-dialog__error" role="alert">
            {error}
          </span>
        ) : null}

        <div className="fl-dialog__footer">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" disabled={saving || !name.trim()}>
            {saving ? 'Adding…' : 'Add flow'}
          </Button>
        </div>
        <p className="fl-dialog__note">
          Check the steps before you run a flow someone else made. It will click and type on the sites it visits.
        </p>
      </form>
    </Modal>
  );
}
