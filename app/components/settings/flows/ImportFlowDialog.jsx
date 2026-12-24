/**
 * ImportFlowDialog: look at a shared flow before it is added.
 *
 * Says how long it is, where it starts and which details the person has to fill
 * in. Shared files never carry a password or any saved detail, so that list is
 * the to-do for the editor, which opens right after.
 *
 * @since 5.5.0
 */
import { useState } from 'react';
import { EyeFill, LockFill, Upload } from '../../../icons';
import { Input } from '../../ui/Input';
import { SettingsField } from '../../ui/SettingsSection';
import { hostOf } from '../../../flows/inputs';
import { FieldNote } from '../../ui/FieldNote';
import { StepDialog } from '../../ui/StepDialog';
import { FLOWS_COPY } from './copy';

const COPY = FLOWS_COPY.import;

/** The editor opens next and asks for all of them, so this only gives an idea. */
const SHOWN = 3;

export function ImportFlowDialog({ parsed, onImport, onClose }) {
  const [name, setName] = useState(parsed.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const { inputs } = parsed;
  const start = hostOf(parsed.startUrl);
  const shown = inputs.length > SHOWN + 1 ? inputs.slice(0, SHOWN) : inputs;
  const more = inputs.length - shown.length;

  const add = async () => {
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
    <StepDialog
      icon={<Upload size={15} color="var(--w-accent-fg)" />}
      title={COPY.title}
      subtitle={COPY.subtitle(parsed.stepCount, start)}
      submit={COPY.submit}
      valid={!!name.trim()}
      busy={saving}
      busyLabel={COPY.submitting}
      onSubmit={add}
      error={error}
      onClose={onClose}
    >
      <SettingsField label={COPY.name.label}>
        <Input
          pill
          value={name}
          aria-label={COPY.name.aria}
          onChange={(e) => setName(e.target.value)}
        />
      </SettingsField>
      <SettingsField label={COPY.need.label}>
        {inputs.length > 0 ? (
          <ul className="fl-need" aria-label={COPY.need.aria}>
            {shown.map((input) => {
              const site = input.origin ? hostOf(input.origin) : '';
              const Icon = input.kind === 'secret' ? LockFill : EyeFill;
              return (
                <li key={input.id} className="fl-need__item">
                  <Icon size={12} aria-hidden="true" />
                  <span className="fl-need__text">
                    <span className="w-row-title">{input.label}</span>
                    {input.hint ? <span className="w-row-meta">{input.hint}</span> : null}
                  </span>
                  {site && site !== start ? <span className="w-row-meta fl-need__site">{site}</span> : null}
                </li>
              );
            })}
            {more > 0 ? <li className="w-row-meta fl-need__more">{COPY.need.more(more)}</li> : null}
          </ul>
        ) : null}
        <FieldNote>{inputs.length > 0 ? COPY.need.noteFact : COPY.need.none}</FieldNote>
      </SettingsField>
      <FieldNote tone="warn" role={null}>
        {COPY.warning}
      </FieldNote>
    </StepDialog>
  );
}
