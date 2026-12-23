/**
 * InputsPanel: the Details view of the flow editor.
 *
 * A detail is a named value a flow types for you: a username, a password, an
 * account number. Each has a name, a value, the site it is for and an optional
 * note. A hidden one is shown once, while you type it. After saving it can be
 * replaced but never read back.
 *
 * Details are encrypted with the rest of the flow, on this device. They are not
 * synced, and a detail is only ever typed into the site it is for.
 *
 * @since 5.4.0
 */
import { LockFill, PlusLg } from '../../../../icons';
import { Button } from '../../../ui/Button';
import { ConfirmButton } from '../../../ui/ConfirmButton';
import { EmptyState } from '../../../ui/EmptyState';
import { Input } from '../../../ui/Input';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { Select } from '../../../ui/Select';
import { SettingsField, SettingsSection, SettingsToggleRow } from '../../../ui/SettingsSection';
import { blankInput, canAddInput, flowOrigins, stepsUsing } from '../../../../flows/flowTree';
import { hostOf } from '../../../../flows/inputs';
import { FieldNote } from '../../routines/FieldNote';
import { FLOWS_COPY } from '../copy';
import { stepLabel } from '../stepLabels';
import { useEditor } from './editorContext';

const COPY = FLOWS_COPY.details;

function ValueField({ input, onChange }) {
  const secret = input.kind === 'secret';
  // A saved hidden value never reaches the editor: `value` is undefined until
  // the person chooses to replace it.
  const stored = secret && input.hasValue === true;

  if (input.ask) {
    return (
      <div className="fe-saved">
        <FieldNote>{COPY.value.ask}</FieldNote>
      </div>
    );
  }
  if (stored && input.value === undefined) {
    return (
      <div className="fe-saved">
        <FieldNote
          tone="ok"
          role={null}
          action={
            <Button variant="ghost" size="sm" onClick={() => onChange({ value: '' })}>
              {COPY.value.replace}
            </Button>
          }
        >
          {COPY.value.saved}
        </FieldNote>
      </div>
    );
  }
  return (
    <Input
      pill
      type={secret ? 'password' : 'text'}
      autoComplete={secret ? 'new-password' : 'off'}
      spellCheck={false}
      value={input.value ?? ''}
      placeholder={COPY.value.placeholder}
      aria-label={COPY.value.aria(input.label)}
      suffix={
        stored ? (
          <Button variant="ghost" size="sm" onClick={() => onChange({ value: undefined })}>
            {COPY.value.keep}
          </Button>
        ) : null
      }
      onChange={(e) => onChange({ value: e.target.value })}
    />
  );
}

function Detail({ input, origins, steps, onChange, onRemove }) {
  const using = stepsUsing(steps, input.id);
  const names = using.slice(0, 2).map(stepLabel).join(', ') + (using.length > 2 ? '…' : '');
  const sites = [...new Set([...origins, ...(input.origin ? [input.origin] : [])])];

  const setKind = (kind) => {
    if (kind === input.kind) return;
    // A hidden value must stay hidden. Turning it visible clears it, so the
    // saved value can never be revealed by flipping this switch.
    if (kind === 'text' && input.hasValue === true && input.value === undefined) {
      onChange({ kind, value: '', hasValue: false });
    } else {
      onChange({ kind });
    }
  };

  // "Ask me every time" means nothing is saved.
  const setAsk = (ask) => onChange(ask ? { ask, value: '', hasValue: false } : { ask });

  return (
    <section
      className="settings-inline-form auto-fields"
      aria-label={input.label || COPY.card}
      data-detail-id={input.id}
    >
      <div className="auto-columns">
        <SettingsField label={COPY.name.label}>
          <Input
            pill
            value={input.label}
            maxLength={40}
            placeholder={COPY.name.placeholder}
            aria-label={COPY.name.aria}
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </SettingsField>
        <SettingsField label={COPY.kind.label}>
          <SegmentedControl
            size="md"
            ariaLabel={COPY.kind.aria}
            options={['text', 'secret'].map((value) => ({ value, label: COPY.kind[value] }))}
            value={input.kind}
            onChange={setKind}
          />
        </SettingsField>
        <SettingsField label={COPY.value.label}>
          <ValueField input={input} onChange={onChange} />
        </SettingsField>
        <SettingsField label={COPY.origin.label}>
          <Select
            ariaLabel={COPY.origin.label}
            options={[
              { value: '', label: COPY.origin.any },
              ...sites.map((origin) => ({ value: origin, label: hostOf(origin) || origin })),
            ]}
            value={input.origin ?? ''}
            onChange={(origin) => onChange({ origin })}
          />
        </SettingsField>
      </div>
      <SettingsField label={COPY.hint.label}>
        <Input
          pill
          value={input.hint}
          maxLength={120}
          placeholder={COPY.hint.placeholder}
          aria-label={COPY.hint.aria}
          onChange={(e) => onChange({ hint: e.target.value })}
        />
      </SettingsField>
      <SettingsToggleRow
        label={COPY.ask.label}
        ariaLabel={COPY.ask.aria(input.label)}
        checked={input.ask === true}
        onChange={setAsk}
      />
      <FieldNote
        action={
          using.length > 0 ? null : (
            <ConfirmButton variant="ghost" danger label={COPY.remove} onConfirm={onRemove}>
              {COPY.remove}
            </ConfirmButton>
          )
        }
      >
        {using.length > 0 ? COPY.used(using.length, names) : COPY.unused}
      </FieldNote>
    </section>
  );
}

export function InputsPanel() {
  const ed = useEditor();
  const origins = flowOrigins(ed.steps);
  const empty = ed.inputs.length === 0;
  const add = () => ed.addInput(blankInput(origins[0] ?? ''));

  return (
    <SettingsSection
      title={COPY.title}
      action={
        empty ? null : (
          <Button variant="ghost" size="sm" disabled={!canAddInput(ed.inputs)} onClick={add}>
            <PlusLg size={10} />
            {COPY.add}
          </Button>
        )
      }
    >
      {empty ? (
        <EmptyState
          size="sm"
          icon={<LockFill size={18} />}
          title={COPY.empty.title}
          text={COPY.empty.text}
          action={
            <Button variant="soft" size="sm" onClick={add}>
              {COPY.add}
            </Button>
          }
        />
      ) : (
        <>
          <p className="settings-intro">{COPY.introFact}</p>
          {ed.inputs.map((input) => (
            <Detail
              key={input.id}
              input={input}
              origins={origins}
              steps={ed.steps}
              onChange={(patch) => ed.updateInput(input.id, patch)}
              onRemove={() => ed.removeInput(input.id)}
            />
          ))}
        </>
      )}
    </SettingsSection>
  );
}
