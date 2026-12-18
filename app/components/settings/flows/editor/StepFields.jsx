/**
 * StepFields: the form that opens under a node in the flow canvas.
 *
 * What it shows depends on the step: the text a `type`/`select` step enters
 * (typed here, or taken from a saved detail), a wait length, the message for a
 * "you do this part" pause, the condition of an `if`, or the anchor of a
 * `for each`. Element steps can also be skipped when the element is missing.
 *
 * @since 5.4.0
 */
import { Input } from '../../../ui/Input';
import { Select } from '../../../ui/Select';
import { Toggle } from '../../../ui/Toggle';
import { Button } from '../../../ui/Button';
import { CONDITION_OPS, MAX_WAIT_MS, MIN_WAIT_MS } from '../../../../flows/schema';
import { hasShareableCandidate, targetKey, canAddInput } from '../../../../flows/flowTree';
import { hostOf } from '../../../../flows/inputs';
import { useEditor } from './editorContext';

const WAIT_CHOICES = [
  { value: 1_000, label: '1 second' },
  { value: 2_000, label: '2 seconds' },
  { value: 5_000, label: '5 seconds' },
  { value: 10_000, label: '10 seconds' },
  { value: 30_000, label: '30 seconds' },
];

const CONDITION_KIND_OPTIONS = [
  { value: 'exists', label: 'is present' },
  { value: 'absent', label: 'is absent' },
  { value: 'text', label: 'text is' },
  { value: 'value', label: 'value is' },
  { value: 'checked', label: 'is checked' },
];

const OP_OPTIONS = CONDITION_OPS.map((op) => ({ value: op, label: op.replace('_', ' ') }));

const CHECKED_OPTIONS = [
  { value: true, label: 'checked' },
  { value: false, label: 'not checked' },
];

const FROM_TEXT = '__text';
const FROM_NEW = '__new';

function waitOptions(ms) {
  if (WAIT_CHOICES.some((c) => c.value === ms)) return WAIT_CHOICES;
  return [...WAIT_CHOICES, { value: ms, label: `${Math.round(ms / 1000)} seconds` }];
}

function Field({ label, children }) {
  return (
    <div className="fg-field">
      <span className="fg-field__label">{label}</span>
      {children}
    </div>
  );
}

/** Where a `type`/`select` step gets its text: typed here, or a saved detail. */
function ValueField({ step }) {
  const ed = useEditor();
  const bound = step.input ? ed.inputs.find((i) => i.id === step.input) : null;
  const options = [
    { value: FROM_TEXT, label: 'Type it here' },
    ...ed.inputs.map((i) => ({ value: i.id, label: i.label || 'Untitled detail' })),
    ...(canAddInput(ed.inputs) ? [{ value: FROM_NEW, label: 'Save as a new detail' }] : []),
  ];
  const noun = step.type === 'select' ? 'Option to choose' : 'Text to type';

  const choose = (next) => {
    if (next === FROM_TEXT) ed.unbindInput(step.id);
    else if (next === FROM_NEW) ed.bindNewInput(step.id);
    else ed.bindInput(step.id, next);
  };

  return (
    <>
      <Field label="Text comes from">
        <Select
          ariaLabel="Where the text comes from"
          options={options}
          value={step.input ?? FROM_TEXT}
          placeholder="Removed detail"
          onChange={choose}
        />
      </Field>
      {step.input ? (
        <p className="fg-field__note">
          {bound
            ? `${bound.kind === 'secret' ? 'Hidden' : 'Visible'} detail${bound.origin ? ` for ${hostOf(bound.origin)}` : ''}. `
            : 'This detail was removed. '}
          <Button variant="bare" type="button" className="fg-textbtn" onClick={ed.goToDetails}>
            Edit details
          </Button>
        </p>
      ) : (
        <Field label={noun}>
          <Input
            pill
            value={step.value ?? ''}
            placeholder={noun}
            aria-label={noun}
            onChange={(e) => ed.updateStep(step.id, { value: e.target.value })}
          />
        </Field>
      )}
    </>
  );
}

function ConditionForm({ step }) {
  const ed = useEditor();
  const condition = step.condition;
  const kind = condition?.kind ?? 'exists';
  const set = (patch) => {
    const next = { ...(condition ?? { kind: 'exists' }), ...patch };
    if (next.kind === 'checked' && typeof next.checked !== 'boolean') next.checked = true;
    if ((next.kind === 'text' || next.kind === 'value') && !next.op) next.op = 'equals';
    ed.updateStep(step.id, { condition: next });
  };
  return (
    <>
      <Field label="If this element">
        <Select
          ariaLabel="Condition target"
          options={ed.leafOptions}
          value={targetKey(condition?.target)}
          placeholder="Choose an element"
          onChange={(key) => set({ target: ed.targetByKey(key) ?? condition?.target })}
        />
      </Field>
      <Field label="Check that it">
        <Select
          ariaLabel="Condition kind"
          options={CONDITION_KIND_OPTIONS}
          value={kind}
          onChange={(nextKind) => set({ kind: nextKind })}
        />
      </Field>
      {(kind === 'text' || kind === 'value') && (
        <>
          <Field label="Comparison">
            <Select
              ariaLabel="Comparison"
              options={OP_OPTIONS}
              value={condition?.op ?? 'equals'}
              onChange={(op) => set({ op })}
            />
          </Field>
          <Field label="Compare with">
            <Input
              pill
              value={condition?.value ?? ''}
              placeholder="Value"
              aria-label="Compare with"
              onChange={(e) => set({ value: e.target.value })}
            />
          </Field>
        </>
      )}
      {kind === 'checked' && (
        <Field label="Checked state">
          <Select
            ariaLabel="Checked state"
            options={CHECKED_OPTIONS}
            value={condition?.checked === true}
            onChange={(checked) => set({ checked })}
          />
        </Field>
      )}
    </>
  );
}

function AnchorForm({ step }) {
  const ed = useEditor();
  return (
    <>
      <Field label="Repeat for each">
        <Select
          ariaLabel="Loop anchor"
          options={ed.leafOptions}
          value={targetKey(step.target)}
          placeholder="Choose an element"
          onChange={(key) => ed.updateStep(step.id, { target: ed.targetByKey(key) ?? step.target })}
        />
      </Field>
      {!hasShareableCandidate(step.target) && (
        <p className="fg-field__note">
          This element has no reusable selector, so the loop runs once.
        </p>
      )}
    </>
  );
}

export function StepFields({ step }) {
  const ed = useEditor();
  const isBlock = step.type === 'if' || step.type === 'each';
  const skippable = !isBlock && !['goto', 'wait', 'handoff'].includes(step.type);

  return (
    <div className="fg-fields">
      {step.type === 'if' && <ConditionForm step={step} />}
      {step.type === 'each' && <AnchorForm step={step} />}
      {(step.type === 'type' || step.type === 'select') && <ValueField step={step} />}
      {step.type === 'wait' && (
        <Field label="Wait for">
          <Select
            ariaLabel="Wait duration"
            options={waitOptions(step.ms ?? 2_000)}
            value={step.ms ?? 2_000}
            onChange={(v) =>
              ed.updateStep(step.id, {
                ms: Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, Number(v))),
                label: `Wait ${Math.round(Number(v) / 1000)} seconds`,
              })
            }
          />
        </Field>
      )}
      {step.type === 'handoff' && (
        <Field label="What to tell you">
          <Input
            pill
            value={step.label ?? ''}
            placeholder="Do this step yourself"
            aria-label="What to tell you"
            maxLength={120}
            onChange={(e) => ed.updateStep(step.id, { label: e.target.value })}
          />
        </Field>
      )}
      {skippable && (
        <div className="fg-field fg-field--row">
          <span className="fg-field__label">Skip if it isn&apos;t there</span>
          <Toggle
            checked={step.optional === true}
            ariaLabel="Skip if it isn't there"
            onChange={(next) => ed.updateStep(step.id, { optional: next })}
          />
        </div>
      )}
      {isBlock && (
        <Button variant="ghost" size="sm" className="fg-fields__unwrap" onClick={() => ed.unwrapStep(step.id)}>
          Unwrap
        </Button>
      )}
    </div>
  );
}
