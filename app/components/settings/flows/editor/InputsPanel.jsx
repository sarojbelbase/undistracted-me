/**
 * InputsPanel: the Details view of the flow editor.
 *
 * A detail is a named value a flow types for you: a username, a password, a
 * DP number. Each has a label, a hint (what it is and who it is for), the site
 * it belongs to, and a value. Hidden details are shown once, when typed. After
 * saving they can be replaced but never read back.
 *
 * Details are encrypted with the rest of the flow, on this device. They are
 * not synced, and a detail is only ever typed into the site it is for.
 *
 * @since 5.4.0
 */
import { LockFill, PlusLg } from '../../../../icons';
import { Input } from '../../../ui/Input';
import { Select } from '../../../ui/Select';
import { Toggle } from '../../../ui/Toggle';
import { Button } from '../../../ui/Button';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { ConfirmButton } from '../../../ui/ConfirmButton';
import { blankInput, canAddInput, flowOrigins, stepsUsing } from '../../../../flows/flowTree';
import { hostOf } from '../../../../flows/inputs';
import { stepLabel } from '../stepLabels';
import { useEditor } from './editorContext';

const KIND_OPTIONS = [
  { value: 'text', label: 'Visible' },
  { value: 'secret', label: 'Hidden' },
];

function ValueField({ input, onChange }) {
  if (input.ask) {
    return <p className="fi-note">You will type this each time it runs. Nothing is saved.</p>;
  }
  const secret = input.kind === 'secret';
  // A saved hidden value never reaches the editor: `value` is undefined until
  // the user chooses to replace it.
  const saved = secret && input.hasValue === true && input.value === undefined;
  if (saved) {
    return (
      <div className="fi-saved">
        <span className="fi-saved__text">
          <LockFill size={11} aria-hidden="true" />
          Saved. It can&apos;t be shown again.
        </span>
        <Button variant="ghost" size="sm" onClick={() => onChange({ value: '' })}>
          Replace
        </Button>
      </div>
    );
  }
  return (
    <div className="fi-value">
      <Input
        pill
        type={secret ? 'password' : 'text'}
        autoComplete={secret ? 'new-password' : 'off'}
        spellCheck={false}
        value={input.value ?? ''}
        placeholder={secret ? 'Type it once' : 'Value'}
        aria-label={`Value for ${input.label}`}
        onChange={(e) => onChange({ value: e.target.value })}
      />
      {secret && input.hasValue === true ? (
        <Button variant="ghost" size="sm" onClick={() => onChange({ value: undefined })}>
          Keep saved
        </Button>
      ) : null}
    </div>
  );
}

function DetailCard({ input, origins, steps, onChange, onRemove }) {
  const using = stepsUsing(steps, input.id);
  const siteOptions = [
    { value: '', label: 'Any site' },
    ...[...new Set([...origins, ...(input.origin ? [input.origin] : [])])].map((o) => ({
      value: o,
      label: hostOf(o) || o,
    })),
  ];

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

  const setAsk = (ask) => {
    // "Ask every time" means nothing is saved.
    if (ask) onChange({ ask, value: '', hasValue: false });
    else onChange({ ask });
  };

  return (
    <section className="fi-card" aria-label={input.label || 'Detail'}>
      <div className="fi-card__top">
        <div className="fi-card__field fi-card__field--grow">
          <span className="fi-card__label">Name</span>
          <Input
            pill
            value={input.label}
            maxLength={40}
            placeholder="Password"
            aria-label="Detail name"
            onChange={(e) => onChange({ label: e.target.value })}
          />
        </div>
        <SegmentedControl
          ariaLabel="Visible or hidden"
          inline
          size="sm"
          options={KIND_OPTIONS}
          value={input.kind}
          onChange={setKind}
        />
      </div>

      <div className="fi-card__field">
        <span className="fi-card__label">What it is and who it is for</span>
        <Input
          pill
          value={input.hint}
          maxLength={120}
          placeholder="Your MeroShare password. Only for the DP login."
          aria-label="Hint"
          onChange={(e) => onChange({ hint: e.target.value })}
        />
      </div>

      <div className="fi-card__grid">
        <div className="fi-card__field">
          <span className="fi-card__label">Only on this site</span>
          <Select
            ariaLabel="Site"
            options={siteOptions}
            value={input.origin ?? ''}
            onChange={(origin) => onChange({ origin })}
          />
        </div>
        <div className="fi-card__field">
          <span className="fi-card__label">Value</span>
          <ValueField input={input} onChange={onChange} />
        </div>
      </div>

      <div className="fi-card__foot">
        <div className="fi-ask">
          <Toggle checked={input.ask === true} ariaLabel={`Ask me every time for ${input.label}`} onChange={setAsk} />
          <span className="fi-ask__text">Ask me every time</span>
        </div>
        <span className="fi-card__use">
          {using.length === 0
            ? 'Not used by any step yet.'
            : `Used in ${using.length} step${using.length === 1 ? '' : 's'}: ${using
                .slice(0, 2)
                .map(stepLabel)
                .join(', ')}${using.length > 2 ? '…' : ''}`}
        </span>
        {using.length > 0 ? (
          <span className="fi-card__lock">Pick another detail for those steps to remove this one.</span>
        ) : (
          <ConfirmButton danger label="Remove" onConfirm={onRemove} className="fi-card__remove">
            Remove
          </ConfirmButton>
        )}
      </div>
    </section>
  );
}

export function InputsPanel() {
  const ed = useEditor();
  const origins = flowOrigins(ed.steps);

  return (
    <div className="fi">
      <div className="fi__head">
        <div className="fi__intro">
          <h3 className="fi__title">Details</h3>
          <p className="fi__text">
            Things this flow types for you, like a username or a password. They are encrypted on this
            device and never synced. Each one is only typed into the site it is for.
          </p>
        </div>
        <Button
          variant="soft"
          size="sm"
          disabled={!canAddInput(ed.inputs)}
          onClick={() => ed.addInput(blankInput(origins[0] ?? ''))}
        >
          <PlusLg size={11} />
          Add a detail
        </Button>
      </div>

      {ed.inputs.length === 0 ? (
        <div className="fi-empty">
          <p className="fi-empty__title">No details yet</p>
          <p className="fi-empty__text">
            Open a step that types text and choose &ldquo;Save as a new detail&rdquo;, or add one here
            and pick it in a step. A password you type while recording shows up here on its own.
          </p>
        </div>
      ) : (
        <div className="fi-list">
          {ed.inputs.map((input) => (
            <DetailCard
              key={input.id}
              input={input}
              origins={origins}
              steps={ed.steps}
              onChange={(patch) => ed.updateInput(input.id, patch)}
              onRemove={() => ed.removeInput(input.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
