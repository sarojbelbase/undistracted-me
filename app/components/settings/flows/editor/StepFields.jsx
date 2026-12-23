/**
 * StepFields: the fields of an open step in the flow editor.
 *
 * What it asks depends on the step: the text a typing step enters (typed here,
 * or taken from a saved detail), how long to wait, what to tell you in a pause,
 * the check of an If or what a For each repeats over. A step that works on
 * something on the page can also be skipped when that thing is missing.
 *
 * @since 5.4.0
 */
import { Button } from '../../../ui/Button';
import { Input } from '../../../ui/Input';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { Select } from '../../../ui/Select';
import { SettingsField, SettingsToggleRow } from '../../../ui/SettingsSection';
import { canAddInput, hasShareableCandidate, targetKey } from '../../../../flows/flowTree';
import { hostOf } from '../../../../flows/inputs';
import { CONDITION_OPS, MAX_WAIT_MS, MIN_WAIT_MS } from '../../../../flows/schema';
import { FieldNote } from '../../routines/FieldNote';
import { FLOWS_COPY } from '../copy';
import { targetLabel } from '../stepLabels';
import { useEditor } from './editorContext';

const COPY = FLOWS_COPY.fields;

const WAITS = [1_000, 2_000, 5_000, 10_000, 30_000];
const KINDS = ['exists', 'absent', 'text', 'value', 'checked'];

const FROM_TEXT = '__text';
const FROM_NEW = '__new';

const seconds = (ms) => Math.round(ms / 1000);

/** Where a typing or choosing step gets its text: typed here, or a saved detail. */
function ValueField({ step }) {
  const ed = useEditor();
  const bound = step.input ? ed.inputs.find((i) => i.id === step.input) : null;
  const label = step.type === 'select' ? COPY.option : COPY.text;
  const options = [
    { value: FROM_TEXT, label: COPY.from.typed },
    ...ed.inputs.map((i) => ({ value: i.id, label: i.label || COPY.from.untitled })),
    ...(canAddInput(ed.inputs) ? [{ value: FROM_NEW, label: COPY.from.saveNew }] : []),
  ];

  const choose = (next) => {
    if (next === (step.input ?? FROM_TEXT)) return; // picked again: keep what is there
    if (next === FROM_TEXT) ed.unbindInput(step.id);
    else if (next === FROM_NEW) ed.bindNewInput(step.id);
    else ed.bindInput(step.id, next);
  };

  const about = bound ? COPY.detail[bound.kind === 'secret' ? 'hidden' : 'visible'](hostOf(bound.origin)) : COPY.detail.gone;

  return (
    <>
      <SettingsField label={COPY.from.label}>
        <Select
          ariaLabel={COPY.from.label}
          options={options}
          value={step.input ?? FROM_TEXT}
          placeholder={COPY.from.gone}
          onChange={choose}
        />
        {step.input ? (
          <FieldNote
            tone={bound ? undefined : 'warn'}
            action={
              <Button variant="ghost" size="sm" onClick={ed.goToDetails}>
                {COPY.detail.edit}
              </Button>
            }
          >
            {about}
          </FieldNote>
        ) : null}
      </SettingsField>
      {step.input ? null : (
        <SettingsField label={label}>
          <Input
            pill
            value={step.value ?? ''}
            aria-label={label}
            onChange={(e) => ed.updateStep(step.id, { value: e.target.value })}
          />
        </SettingsField>
      )}
    </>
  );
}

function WaitField({ step }) {
  const ed = useEditor();
  const ms = step.ms ?? 2_000;
  const choices = WAITS.includes(ms) ? WAITS : [...WAITS, ms].sort((a, b) => a - b);
  return (
    <SettingsField label={COPY.ms.label}>
      <Select
        ariaLabel={COPY.ms.label}
        options={choices.map((value) => ({ value, label: COPY.ms.seconds(seconds(value)) }))}
        value={ms}
        onChange={(next) =>
          ed.updateStep(step.id, {
            ms: Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, next)),
            label: FLOWS_COPY.steps.wait(seconds(next)),
          })
        }
      />
    </SettingsField>
  );
}

/** Picks something on the page: anything the steps use, plus what it points at now. */
function TargetField({ label, aria = label, target, onChange, children }) {
  const ed = useEditor();
  const key = targetKey(target);
  const listed = !key || ed.targetOptions.some((o) => o.value === key);
  const own = { value: key, label: targetLabel(target) || COPY.onPage.unnamed };
  return (
    <SettingsField label={label}>
      <Select
        ariaLabel={aria}
        options={listed ? ed.targetOptions : [own, ...ed.targetOptions]}
        value={key}
        placeholder={COPY.onPage.placeholder}
        onChange={(next) => onChange(ed.targetByKey(next) ?? target)}
      />
      {children}
    </SettingsField>
  );
}

function ConditionFields({ step }) {
  const ed = useEditor();
  const { condition } = step;
  const kind = condition?.kind ?? 'exists';
  const set = (patch) => {
    const next = { ...(condition ?? { kind: 'exists' }), ...patch };
    if (next.kind === 'checked' && typeof next.checked !== 'boolean') next.checked = true;
    if ((next.kind === 'text' || next.kind === 'value') && !next.op) next.op = 'equals';
    ed.updateStep(step.id, { condition: next });
  };
  return (
    <>
      <TargetField
        label={COPY.target.label}
        aria={COPY.target.aria}
        target={condition?.target}
        onChange={(target) => set({ target })}
      />
      <SettingsField label={COPY.kind.label}>
        <Select
          ariaLabel={COPY.kind.label}
          options={KINDS.map((value) => ({ value, label: COPY.kind[value] }))}
          value={kind}
          onChange={(next) => set({ kind: next })}
        />
      </SettingsField>
      {kind === 'text' || kind === 'value' ? (
        <div className="auto-columns">
          <SettingsField label={COPY.op.label}>
            <Select
              ariaLabel={COPY.op.label}
              options={CONDITION_OPS.map((value) => ({ value, label: COPY.op[value] }))}
              value={condition?.op ?? 'equals'}
              onChange={(op) => set({ op })}
            />
          </SettingsField>
          <SettingsField label={COPY.value.label}>
            <Input
              pill
              value={condition?.value ?? ''}
              placeholder={COPY.value.placeholder}
              aria-label={COPY.value.label}
              onChange={(e) => set({ value: e.target.value })}
            />
          </SettingsField>
        </div>
      ) : null}
      {kind === 'checked' ? (
        <SettingsField label={COPY.checked.label}>
          <SegmentedControl
            size="md"
            ariaLabel={COPY.checked.label}
            options={['on', 'off'].map((value) => ({ value, label: COPY.checked[value] }))}
            value={condition?.checked === true ? 'on' : 'off'}
            onChange={(value) => set({ checked: value === 'on' })}
          />
        </SettingsField>
      ) : null}
    </>
  );
}

function LoopField({ step }) {
  const ed = useEditor();
  return (
    <TargetField
      label={COPY.anchor.label}
      target={step.target}
      onChange={(target) => ed.updateStep(step.id, { target })}
    >
      {hasShareableCandidate(step.target) ? null : <FieldNote tone="warn">{COPY.anchor.once}</FieldNote>}
    </TargetField>
  );
}

/** What each type of step asks. A type that is not here only has the skip switch. */
const FIELDS = {
  type: ValueField,
  select: ValueField,
  wait: WaitField,
  if: ConditionFields,
  each: LoopField,
};

export function StepFields({ step }) {
  const ed = useEditor();
  const Fields = FIELDS[step.type];
  const isBlock = step.type === 'if' || step.type === 'each';
  const skippable = !isBlock && !['goto', 'wait', 'handoff'].includes(step.type);

  return (
    <div className="auto-item__fields auto-fields">
      {Fields ? <Fields step={step} /> : null}
      {step.type === 'goto' ? (
        <SettingsField label={COPY.url.label}>
          <p className="w-caption fg-address">{step.url}</p>
        </SettingsField>
      ) : null}
      {step.type === 'handoff' ? (
        <SettingsField label={COPY.pause.label}>
          <Input
            pill
            value={step.label ?? ''}
            placeholder={COPY.pause.placeholder}
            aria-label={COPY.pause.label}
            maxLength={120}
            onChange={(e) => ed.updateStep(step.id, { label: e.target.value })}
          />
        </SettingsField>
      ) : null}
      {skippable ? (
        <SettingsToggleRow
          label={COPY.optional}
          ariaLabel={COPY.optional}
          checked={step.optional === true}
          onChange={(next) => ed.updateStep(step.id, { optional: next })}
        />
      ) : null}
      {isBlock ? (
        <Button variant="secondary" size="sm" style={{ alignSelf: 'flex-start' }} onClick={() => ed.unwrapStep(step.id)}>
          {COPY.unwrap}
        </Button>
      ) : null}
    </div>
  );
}
