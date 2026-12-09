/**
 * FlowEditor: rename a flow, reorder, edit or remove steps, and choose how it
 * runs. Step content is decrypted on open and saved encrypted through
 * `saveFlow`; the editor never touches localStorage.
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
import { getFlow, saveFlow, FlowError } from '../../../flows/flowsStorage';
import {
  DEFAULT_STEP_WAIT_MS,
  MAX_WAIT_MS,
  MIN_WAIT_MS,
  STEP_WAIT_OPTIONS,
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

export function FlowEditor({ flowId, lastRun, onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [startUrl, setStartUrl] = useState('');
  const [steps, setSteps] = useState([]);
  const [flags, setFlags] = useState({ visible: true, allowUnattended: false, waitMs: DEFAULT_STEP_WAIT_MS, testedAt: null });
  const [openIndex, setOpenIndex] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { meta, payload } = await getFlow(flowId);
        if (cancelled) return;
        setName(meta.name);
        setStartUrl(payload.startUrl);
        setSteps(payload.steps);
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

  const failedIndex =
    lastRun?.ok === false && lastRun.flowId === flowId && Number.isInteger(lastRun.failedAt)
      ? lastRun.failedAt
      : -1;

  const updateStep = (id, patch) =>
    setSteps((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const removeStep = (index) => {
    const removed = steps[index];
    setSteps((list) => list.filter((_, i) => i !== index));
    setOpenIndex((cur) => {
      if (cur === index) return null;
      if (cur != null && cur > index) return cur - 1;
      return cur;
    });
    snackbar('Step removed', {
      action: 'Undo',
      onAction: () =>
        setSteps((list) => {
          const next = list.slice();
          next.splice(Math.min(index, next.length), 0, removed);
          return next;
        }),
    });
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
    setOpenIndex(steps.length);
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
        subtitle="Drag steps to reorder."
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
                {steps.length} step{steps.length === 1 ? '' : 's'}
              </span>
            </div>
            {steps.length === 0 ? (
              <p className="fl-editor__hint">No steps yet. Add a wait or re-record.</p>
            ) : (
              <SortableList
                ids={steps.map((s) => s.id)}
                labelFor={(id) => stepLabel(steps.find((s) => s.id === id))}
                onReorder={(ids) =>
                  setSteps((list) =>
                    ids.map((id) => list.find((s) => s.id === id)).filter(Boolean),
                  )
                }
                renderItem={(id, { handle }) => {
                  const i = steps.findIndex((s) => s.id === id);
                  const step = steps[i];
                  if (!step) return null;
                  const Glyph = STEP_ICONS[step.type] ?? CursorFill;
                  const open = openIndex === i;
                  const failed = i === failedIndex;
                  const detail = failed
                    ? RUN_REASON_LABELS[lastRun.reason] ?? 'It stopped here'
                    : stepDetail(step);
                  return (
                    <div
                      className={`fl-step${failed ? ' fl-step--bad' : ''}${
                        open ? ' fl-step--open' : ''
                      }`}
                    >
                      <div className="fl-step__row">
                        {handle}
                        <button
                          type="button"
                          className="fl-step__body"
                          onClick={() => setOpenIndex((cur) => (cur === i ? null : i))}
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
                          label="Remove step"
                          size="sm"
                          onClick={() => removeStep(i)}
                        >
                          <XLg size={11} />
                        </IconButton>
                      </div>

                      {open && (
                        <div className="fl-step__params">
                          {(step.type === 'type' || step.type === 'select') && (
                            <Input
                              pill
                              value={step.value ?? ''}
                              placeholder="Text to type"
                              aria-label="Text to type"
                              onChange={(e) => updateStep(step.id, { value: e.target.value })}
                            />
                          )}
                          {step.type === 'wait' && (
                            <Select
                              ariaLabel="Wait duration"
                              options={waitOptions(step.ms ?? 2_000)}
                              value={step.ms ?? 2_000}
                              onChange={(v) =>
                                updateStep(step.id, {
                                  ms: Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, Number(v))),
                                  label: `Wait ${Math.round(Number(v) / 1000)} seconds`,
                                })
                              }
                            />
                          )}
                          {step.type !== 'goto' &&
                            step.type !== 'wait' &&
                            step.type !== 'handoff' && (
                              <div className="fl-step__toggle">
                                <span className="fl-step__toggle-label">
                                  Skip if it isn&apos;t there
                                </span>
                                <Toggle
                                  checked={step.optional === true}
                                  ariaLabel="Skip if it isn't there"
                                  onChange={(next) => updateStep(step.id, { optional: next })}
                                />
                              </div>
                            )}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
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
            <Button variant="secondary" size="sm" onClick={testRun} disabled={saving || steps.length === 0}>
              <PlayFill size={12} />
              Test run
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => save()}
              disabled={saving || !name.trim() || steps.length === 0}
            >
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
