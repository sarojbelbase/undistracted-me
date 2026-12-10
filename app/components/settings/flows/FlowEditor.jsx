/**
 * FlowEditor: rename a flow, reorder, edit or remove steps, and choose how it
 * runs. Steps form a tree: leaf steps plus `if`/`each` blocks, authored by
 * wrapping selected steps and edited through condition and anchor forms. Step
 * content is decrypted on open and saved encrypted through `saveFlow`; the
 * editor never touches localStorage.
 *
 * A test run saves first, then asks the service worker to run the flow in a
 * visible tab. The runner marks a successful manual run as tested, which is
 * what unlocks "Run on its own" on the next open.
 *
 * @since 5.4.0
 */
import { useEffect, useState } from 'react';
import {
  CursorFill,
  PlayFill,
  PlusLg,
  XLg,
  SlashCircleFill,
} from '../../../icons';
import { Modal } from '../../ui/Modal';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { Select } from '../../ui/Select';
import { Toggle } from '../../ui/Toggle';
import { IconTile } from '../../ui/IconTile';
import { IconButton } from '../../ui/IconButton';
import { SortableList } from '../../ui/SortableList';
import { SectionLabel } from '../profileVisuals';
import { snackbar } from '../../ui/Snackbar';
import { getFlowForEdit, saveFlow, FlowError } from '../../../flows/flowsStorage';
import {
  CONDITION_OPS,
  DEFAULT_STEP_WAIT_MS,
  MAX_WAIT_MS,
  MIN_WAIT_MS,
  STEP_WAIT_OPTIONS,
  flattenSteps,
  newStepId,
} from '../../../flows/schema';
import { STEP_ICONS, RUN_REASON_LABELS, stepDetail, stepLabel } from './stepLabels';

const WAIT_CHOICES = [
  { value: 1_000, label: '1 second' },
  { value: 2_000, label: '2 seconds' },
  { value: 5_000, label: '5 seconds' },
  { value: 10_000, label: '10 seconds' },
  { value: 30_000, label: '30 seconds' },
];

const SAVE_ERRORS = {
  too_large: 'This flow is too large to save. Remove some steps.',
  limit: 'You reached the 50 flow limit. Delete one first.',
  no_storage: 'Storage is unavailable. Try again.',
  invalid: 'This flow has no steps left. Add a step first.',
};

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

/** Selector kinds a target can share across sibling elements. */
const SHAREABLE_KINDS = new Set(['text', 'role', 'aria', 'name', 'ph']);

function hasShareableCandidate(target) {
  return Array.isArray(target?.sel) && target.sel.some((s) => SHAREABLE_KINDS.has(s.k));
}

/** A stable key for a target, from its first selector candidate. */
function targetKey(target) {
  if (!target?.sel?.length) return '';
  const first = target.sel[0];
  return `${first.k}:${first.v}`;
}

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

function waitOptions(ms) {
  const values = WAIT_CHOICES.map((c) => c.value);
  if (values.includes(ms)) return WAIT_CHOICES;
  return [...WAIT_CHOICES, { value: ms, label: `${Math.round(ms / 1000)} seconds` }];
}

// ─── Tree helpers ─────────────────────────────────────────────────────────────

/** Recursively map a step tree, preserving object identity when unchanged. */
function mapTree(list, fn) {
  let changed = false;
  const out = list.map((step) => {
    const next = fn(step);
    let result = next;
    if (step.type === 'if' && next.type === 'if') {
      const then = mapTree(step.then, fn);
      const elseSteps = mapTree(step.else, fn);
      result = then === step.then && elseSteps === step.else ? next : { ...next, then, else: elseSteps };
    } else if (step.type === 'each' && next.type === 'each') {
      const body = mapTree(step.body, fn);
      result = body === step.body ? next : { ...next, body };
    }
    if (result !== step) changed = true;
    return result;
  });
  return changed ? out : list;
}

function updateStepById(list, id, patch) {
  return mapTree(list, (s) => (s.id === id ? { ...s, ...patch } : s));
}

function removeStepById(list, id) {
  const out = [];
  for (const step of list) {
    if (step.id === id) continue;
    if (step.type === 'if') {
      out.push({ ...step, then: removeStepById(step.then, id), else: removeStepById(step.else, id) });
    } else if (step.type === 'each') {
      out.push({ ...step, body: removeStepById(step.body, id) });
    } else {
      out.push(step);
    }
  }
  return out;
}

function unwrapStepById(list, id) {
  const out = [];
  for (const step of list) {
    if (step.id === id) {
      if (step.type === 'if') out.push(...step.then, ...step.else);
      else if (step.type === 'each') out.push(...step.body);
      else out.push(step);
    } else if (step.type === 'if') {
      out.push({ ...step, then: unwrapStepById(step.then, id), else: unwrapStepById(step.else, id) });
    } else if (step.type === 'each') {
      out.push({ ...step, body: unwrapStepById(step.body, id) });
    } else {
      out.push(step);
    }
  }
  return out;
}

// ─── Condition and anchor forms ───────────────────────────────────────────────

function ConditionForm({ condition, leafOptions, targetByKey, onChange }) {
  const kind = condition?.kind ?? 'exists';
  const set = (patch) => {
    const next = { ...(condition ?? { kind: 'exists' }), ...patch };
    if (next.kind === 'checked' && typeof next.checked !== 'boolean') next.checked = true;
    if ((next.kind === 'text' || next.kind === 'value') && !next.op) next.op = 'equals';
    onChange(next);
  };
  return (
    <div className="fl-step__cond">
      <span className="fl-step__cond-label">If</span>
      <Select
        ariaLabel="Condition target"
        options={leafOptions}
        value={targetKey(condition?.target)}
        placeholder="Choose an element"
        onChange={(key) => set({ target: targetByKey(key) ?? condition?.target })}
      />
      <Select
        ariaLabel="Condition kind"
        options={CONDITION_KIND_OPTIONS}
        value={kind}
        onChange={(nextKind) => set({ kind: nextKind })}
      />
      {(kind === 'text' || kind === 'value') && (
        <>
          <Select
            ariaLabel="Comparison"
            options={OP_OPTIONS}
            value={condition?.op ?? 'equals'}
            onChange={(op) => set({ op })}
          />
          <Input
            pill
            value={condition?.value ?? ''}
            placeholder="Value"
            aria-label="Compare with"
            onChange={(e) => set({ value: e.target.value })}
          />
        </>
      )}
      {kind === 'checked' && (
        <Select
          ariaLabel="Checked state"
          options={CHECKED_OPTIONS}
          value={condition?.checked === true}
          onChange={(checked) => set({ checked })}
        />
      )}
    </div>
  );
}

function AnchorForm({ target, leafOptions, targetByKey, shareable, onChange }) {
  return (
    <div className="fl-step__cond">
      <span className="fl-step__cond-label">Repeat for each</span>
      <Select
        ariaLabel="Loop anchor"
        options={leafOptions}
        value={targetKey(target)}
        placeholder="Choose an element"
        onChange={(key) => onChange(targetByKey(key) ?? target)}
      />
      {!shareable && (
        <p className="fl-step__warn">
          This element has no reusable selector, so the loop runs once.
        </p>
      )}
    </div>
  );
}

// ─── Recursive step list ──────────────────────────────────────────────────────

function StepList({
  steps,
  onChange,
  onOpen,
  openId,
  failedId,
  failReason,
  onRemove,
  onUnwrap,
  onUpdateStep,
  selectable,
  selectedIds,
  onToggleSelect,
  leafOptions,
  targetByKey,
}) {
  const find = (id) => steps.find((s) => s.id === id);

  const childProps = {
    onOpen,
    openId,
    failedId,
    failReason,
    onRemove,
    onUnwrap,
    onUpdateStep,
    selectable: false,
    selectedIds: [],
    onToggleSelect,
    leafOptions,
    targetByKey,
  };

  return (
    <SortableList
      ids={steps.map((s) => s.id)}
      labelFor={(id) => stepLabel(find(id))}
      onReorder={(ids) => onChange(ids.map((id) => find(id)).filter(Boolean))}
      renderItem={(id, { handle }) => {
        const step = find(id);
        if (!step) return null;
        const Glyph = STEP_ICONS[step.type] ?? CursorFill;
        const open = openId === step.id;
        const failed = failedId === step.id;
        const detail = failed
          ? RUN_REASON_LABELS[failReason] ?? 'It stopped here'
          : stepDetail(step);
        const isBlock = step.type === 'if' || step.type === 'each';
        return (
          <div
            className={`fl-step${failed ? ' fl-step--bad' : ''}${
              open ? ' fl-step--open' : ''
            }${isBlock ? ' fl-step--block' : ''}`}
          >
            <div className="fl-step__row">
              {selectable && (
                <input
                  type="checkbox"
                  className="fl-step__check"
                  checked={selectedIds.includes(step.id)}
                  aria-label={`Select ${stepLabel(step)}`}
                  onChange={() => onToggleSelect(step.id)}
                />
              )}
              {handle}
              <button
                type="button"
                className="fl-step__body"
                onClick={() => onOpen(open ? null : step.id)}
                aria-expanded={open}
              >
                <IconTile size="sm" tone="accent">
                  <Glyph size={11} />
                </IconTile>
                <span className="fl-step__main">
                  <span className="fl-step__label">
                    {stepLabel(step)}
                    {step.optional ? (
                      <SlashCircleFill
                        size={11}
                        className="fl-step__optional"
                        title="Skipped if missing"
                      />
                    ) : null}
                  </span>
                  <span className="fl-step__detail">{detail}</span>
                </span>
              </button>
              <IconButton
                label={isBlock ? 'Remove block' : 'Remove step'}
                size="sm"
                onClick={() => onRemove(step.id)}
              >
                <XLg size={11} />
              </IconButton>
            </div>

            {open && (
              <div className="fl-step__params">
                {step.type === 'if' && (
                  <>
                    <ConditionForm
                      condition={step.condition}
                      leafOptions={leafOptions}
                      targetByKey={targetByKey}
                      onChange={(condition) => onUpdateStep(step.id, { condition })}
                    />
                    <div className="fl-step__children">
                      <span className="fl-step__branch-label">Then</span>
                      <StepList
                        steps={step.then}
                        onChange={(then) => onUpdateStep(step.id, { then })}
                        {...childProps}
                      />
                    </div>
                    {step.else.length > 0 && (
                      <div className="fl-step__children">
                        <span className="fl-step__branch-label">Else</span>
                        <StepList
                          steps={step.else}
                          onChange={(elseSteps) => onUpdateStep(step.id, { else: elseSteps })}
                          {...childProps}
                        />
                      </div>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => onUnwrap(step.id)}>
                      Unwrap
                    </Button>
                  </>
                )}
                {step.type === 'each' && (
                  <>
                    <AnchorForm
                      target={step.target}
                      leafOptions={leafOptions}
                      targetByKey={targetByKey}
                      shareable={hasShareableCandidate(step.target)}
                      onChange={(target) => onUpdateStep(step.id, { target })}
                    />
                    <div className="fl-step__children">
                      <StepList
                        steps={step.body}
                        onChange={(body) => onUpdateStep(step.id, { body })}
                        {...childProps}
                      />
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => onUnwrap(step.id)}>
                      Unwrap
                    </Button>
                  </>
                )}
                {(step.type === 'type' || step.type === 'select') && (
                  <Input
                    pill
                    value={step.value ?? ''}
                    placeholder="Text to type"
                    aria-label="Text to type"
                    onChange={(e) => onUpdateStep(step.id, { value: e.target.value })}
                  />
                )}
                {step.type === 'wait' && (
                  <Select
                    ariaLabel="Wait duration"
                    options={waitOptions(step.ms ?? 2_000)}
                    value={step.ms ?? 2_000}
                    onChange={(v) =>
                      onUpdateStep(step.id, {
                        ms: Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, Number(v))),
                        label: `Wait ${Math.round(Number(v) / 1000)} seconds`,
                      })
                    }
                  />
                )}
                {step.type !== 'goto' &&
                  step.type !== 'wait' &&
                  step.type !== 'handoff' &&
                  step.type !== 'if' &&
                  step.type !== 'each' && (
                    <div className="fl-step__toggle">
                      <span className="fl-step__toggle-label">
                        Skip if it isn&apos;t there
                      </span>
                      <Toggle
                        checked={step.optional === true}
                        ariaLabel="Skip if it isn't there"
                        onChange={(next) => onUpdateStep(step.id, { optional: next })}
                      />
                    </div>
                  )}
              </div>
            )}
          </div>
        );
      }}
    />
  );
}

export function FlowEditor({ flowId, lastRun, onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [startUrl, setStartUrl] = useState('');
  const [steps, setSteps] = useState([]);
  // Details (inputs) the steps use. Hidden values never reach this state.
  const [inputs, setInputs] = useState([]);
  const [flags, setFlags] = useState({ visible: true, allowUnattended: false, waitMs: DEFAULT_STEP_WAIT_MS, testedAt: null });
  const [openId, setOpenId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { meta, payload } = await getFlowForEdit(flowId);
        if (cancelled) return;
        setName(meta.name);
        setStartUrl(payload.startUrl);
        setSteps(payload.steps);
        setInputs(payload.inputs ?? []);
        setFlags(meta.flags ?? {});
        setLoading(false);
      } catch {
        if (cancelled) return;
        setLoadError("This flow can't be opened on this device.");
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [flowId]);

  const flatSteps = flattenSteps(steps);
  const leafList = flatSteps.filter((s) => s.type !== 'if' && s.type !== 'each');
  const stepCount = flatSteps.length;

  const failedId =
    lastRun?.ok === false &&
    lastRun.flowId === flowId &&
    Number.isInteger(lastRun.failedAt) &&
    lastRun.failedAt >= 1
      ? leafList[lastRun.failedAt - 1]?.id ?? null
      : null;

  const leafSteps = flatSteps.filter((s) => s.type !== 'if' && s.type !== 'each' && s.target);
  const leafOptions = leafSteps.map((s) => ({ value: targetKey(s.target), label: stepLabel(s) }));
  const targetByKey = (key) => leafSteps.find((s) => targetKey(s.target) === key)?.target;

  const selectedIndices = selectedIds
    .map((id) => steps.findIndex((s) => s.id === id))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b);
  const contiguous =
    selectedIndices.length > 0 &&
    selectedIndices.every((v, i) => i === 0 || v === selectedIndices[i - 1] + 1);
  const firstSelected = selectedIndices.length ? steps[selectedIndices[0]] : null;
  const canWrap = contiguous && Boolean(firstSelected?.target);
  const anchorNoShareable = canWrap && !hasShareableCandidate(firstSelected.target);

  const updateStep = (id, patch) => setSteps((list) => updateStepById(list, id, patch));

  const removeStep = (id) => {
    const prev = steps;
    setSteps((list) => removeStepById(list, id));
    setOpenId((cur) => (cur === id ? null : cur));
    setSelectedIds((cur) => cur.filter((x) => x !== id));
    snackbar('Step removed', { action: 'Undo', onAction: () => setSteps(prev) });
  };

  const unwrapStep = (id) => {
    setSteps((list) => unwrapStepById(list, id));
    setOpenId((cur) => (cur === id ? null : cur));
  };

  const toggleSelect = (id) =>
    setSelectedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const wrapSelected = (type) => {
    const first = steps[selectedIndices[0]];
    if (!first?.target) return;
    const children = selectedIndices.map((i) => steps[i]);
    const id = newStepId();
    const block =
      type === 'if'
        ? {
            id,
            type: 'if',
            origin: first.origin ?? '',
            label: '',
            condition: { kind: 'exists', target: first.target },
            then: children,
            else: [],
          }
        : {
            id,
            type: 'each',
            origin: first.origin ?? '',
            label: '',
            target: first.target,
            body: children,
          };
    setSteps((list) => {
      const keep = list.filter((_, i) => !selectedIndices.includes(i));
      keep.splice(selectedIndices[0], 0, block);
      return keep;
    });
    setSelectedIds([]);
    setOpenId(id);
  };

  const addWait = () => {
    const step = {
      id: newStepId(),
      type: 'wait',
      origin: '',
      label: 'Wait 2 seconds',
      ms: 2_000,
    };
    setSteps((list) => [...list, step]);
    setOpenId(step.id);
  };

  const save = async ({ close = true } = {}) => {
    if (!name.trim() || saving) return null;
    setSaving(true);
    setError('');
    try {
      const meta = await saveFlow({
        id: flowId,
        name: name.trim(),
        startUrl,
        steps,
        inputs,
        flags,
      });
      setSaving(false);
      onSaved?.(meta);
      if (close) onClose();
      return meta;
    } catch (err) {
      setSaving(false);
      setError(
        err instanceof FlowError
          ? SAVE_ERRORS[err.code] ?? 'Could not save this flow.'
          : 'Could not save this flow.',
      );
      return null;
    }
  };

  const testRun = async () => {
    const meta = await save({ close: false });
    if (!meta) return;
    const response = await sendMessage({ type: 'um_flow_run', flowId, source: 'manual' });
    if (!response) {
      setError('Test runs need the browser extension.');
      return;
    }
    if (response.ok === false) {
      setError(
        response.reason === 'busy'
          ? 'Another flow is running. Stop it first.'
          : 'Could not start a test run.',
      );
      return;
    }
    onClose();
  };

  return (
    <Modal
      onClose={onClose}
      ariaLabel="Edit flow"
      style={{
        width: 480,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'calc(100vh - 40px)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <AddDialogHeader
        icon={<CursorFill size={15} color="var(--w-accent-fg)" />}
        title="Edit flow"
        subtitle="Drag steps to reorder. Select steps to wrap them."
        onClose={onClose}
      />

      {loading ? (
        <div className="fl-editor__loading">Loading flow…</div>
      ) : loadError ? (
        <div className="fl-editor__loading fl-editor__loading--error">{loadError}</div>
      ) : (
        <div className="fl-editor">
          <Input
            pill
            value={name}
            placeholder="Flow name"
            aria-label="Flow name"
            onChange={(e) => setName(e.target.value)}
          />

          <section className="fl-editor__section">
            <div className="fl-editor__section-head">
              <SectionLabel>Steps</SectionLabel>
              <span className="fl-editor__count">
                {stepCount} step{stepCount === 1 ? '' : 's'}
              </span>
            </div>
            {steps.length === 0 ? (
              <p className="fl-editor__hint">No steps yet. Add a wait or re-record.</p>
            ) : (
              <>
                {selectedIds.length > 0 && (
                  <div className="fl-step__wrapbar">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!canWrap}
                      onClick={() => wrapSelected('if')}
                    >
                      Wrap in If
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!canWrap}
                      onClick={() => wrapSelected('each')}
                    >
                      Wrap in For each
                    </Button>
                    {!canWrap && (
                      <span className="fl-step__wrap-hint">
                        The first selected step has no element to anchor on.
                      </span>
                    )}
                    {canWrap && anchorNoShareable && (
                      <span className="fl-step__wrap-hint">
                        This element has no reusable selector, so the loop may run once.
                      </span>
                    )}
                  </div>
                )}
                <StepList
                  steps={steps}
                  onChange={setSteps}
                  onOpen={setOpenId}
                  openId={openId}
                  failedId={failedId}
                  failReason={lastRun?.reason}
                  onRemove={removeStep}
                  onUnwrap={unwrapStep}
                  onUpdateStep={updateStep}
                  selectable
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelect}
                  leafOptions={leafOptions}
                  targetByKey={targetByKey}
                />
              </>
            )}
            <Button variant="ghost" size="sm" className="fl-editor__add" onClick={addWait}>
              <PlusLg size={12} />
              Add a wait
            </Button>
          </section>

          <section className="fl-editor__section">
            <SectionLabel>When it runs</SectionLabel>
            <div className="fl-editor__stack">
              <div className="fl-editor__card">
                <div className="fl-editor__card-text">
                  <span className="fl-editor__card-label">Show the tab while it runs</span>
                  <span className="fl-editor__card-hint">
                    Some sites pause in background tabs.
                  </span>
                </div>
                <Toggle
                  checked={flags.visible !== false}
                  ariaLabel="Show the tab while it runs"
                  onChange={(next) => setFlags((f) => ({ ...f, visible: next }))}
                />
              </div>

              <div className="fl-editor__field">
                <span className="fl-editor__field-label">Wait up to</span>
                <Select
                  ariaLabel="Wait up to"
                  options={STEP_WAIT_OPTIONS.map((ms) => ({
                    value: ms,
                    label: ms === 30_000 ? '30 seconds per step' : `${ms / 1000} seconds per step`,
                  }))}
                  value={flags.waitMs ?? DEFAULT_STEP_WAIT_MS}
                  onChange={(v) => setFlags((f) => ({ ...f, waitMs: Number(v) }))}
                />
              </div>

              <div className="fl-editor__card">
                <div className="fl-editor__card-text">
                  <span className="fl-editor__card-label">Run on its own</span>
                  <span className="fl-editor__card-hint">
                    {flags.testedAt
                      ? 'Lets schedules and website triggers run this without you.'
                      : 'Test it once first.'}
                  </span>
                </div>
                <Toggle
                  checked={flags.allowUnattended === true}
                  ariaLabel="Run on its own"
                  disabled={!flags.testedAt}
                  onChange={(next) => setFlags((f) => ({ ...f, allowUnattended: next }))}
                />
              </div>
            </div>
          </section>

          {error ? (
            <p className="fl-editor__error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="fl-editor__footer">
            <Button
              variant="secondary"
              size="sm"
              onClick={testRun}
              disabled={saving || stepCount === 0}
            >
              <PlayFill size={12} />
              Test run
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => save()}
              disabled={saving || !name.trim() || stepCount === 0}
            >
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
