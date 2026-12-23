/**
 * ImportFlowDialog: look at a shared flow before it is added.
 *
 * Says how long it is, where it starts and which details the person has to fill
 * in. Shared files never carry a password or any saved detail, so that list is
 * the to-do for the editor, which opens right after.
 *
 * @since 5.5.0
 */
import { useId, useState } from 'react';
import { EyeFill, LockFill, Upload } from '../../../icons';
import { Input } from '../../ui/Input';
import { SettingsField } from '../../ui/SettingsSection';
import { hostOf } from '../../../flows/inputs';
import { FieldNote } from '../routines/FieldNote';
import { FormDialog } from '../routines/FormDialog';
import { FLOWS_COPY } from './copy';

const COPY = FLOWS_COPY.import;

export function ImportFlowDialog({ parsed, onImport, onClose }) {
  const formId = useId();
  const [name, setName] = useState(parsed.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const add = async (e) => {
    e.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    setError('');
    try {
      await onImport(name.trim());
    } catch (err) {
      setSaving(false);
      setError(COPY.errors[err?.code] ?? COPY.errors.other);
    }
  };

  return (
    <FormDialog
      icon={<Upload size={15} color="var(--w-accent-fg)" />}
      title={COPY.title}
      subtitle={COPY.subtitle(parsed.stepCount, hostOf(parsed.startUrl))}
      cancel={COPY.cancel}
      submit={saving ? COPY.submitting : COPY.submit}
      submitDisabled={saving || !name.trim()}
      form={formId}
      onClose={onClose}
    >
      <form id={formId} onSubmit={add}>
        <SettingsField label={COPY.name.label}>
          <Input
            pill
            value={name}
            aria-label={COPY.name.aria}
            onChange={(e) => setName(e.target.value)}
          />
        </SettingsField>
        <SettingsField label={COPY.need.label}>
          {parsed.inputs.length > 0 ? (
            <ul className="fl-need" aria-label={COPY.need.aria}>
              {parsed.inputs.map((input) => {
                const Icon = input.kind === 'secret' ? LockFill : EyeFill;
                return (
                  <li key={input.id} className="fl-need__item">
                    <Icon size={12} aria-hidden="true" />
                    <span className="fl-need__text">
                      <span className="w-row-title">{input.label}</span>
                      {input.hint ? <span className="w-row-meta">{input.hint}</span> : null}
                    </span>
                    {input.origin ? <span className="w-row-meta fl-need__site">{hostOf(input.origin)}</span> : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          <FieldNote>{parsed.inputs.length > 0 ? COPY.need.noteFact : COPY.need.none}</FieldNote>
        </SettingsField>
        <FieldNote tone="warn" role={null}>
          {COPY.warning}
        </FieldNote>
        {error ? <FieldNote tone="error">{error}</FieldNote> : null}
      </form>
    </FormDialog>
  );
}
