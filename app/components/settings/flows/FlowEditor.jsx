/**
 * FlowEditor: an expanded dialog for one flow, with three views.
 *
 *  - Steps: the flow drawn as a connected graph (Start, nodes, Done). Drag to
 *    reorder, add waits or pauses between nodes, wrap steps in an If or For
 *    each, open a node to edit it.
 *  - Details: the usernames, passwords and numbers the flow types for you.
 *  - Run: how it runs, and whether it can run on its own.
 *
 * Content is decrypted on open (`getFlowForEdit` strips saved hidden values, so
 * they never reach this component) and saved encrypted through `saveFlow`,
 * which keeps a hidden value the editor did not touch. A test run saves first,
 * then asks the service worker to run the flow in a visible tab. The runner
 * marks a passing manual run as tested, which unlocks "Run on its own".
 *
 * Ctrl/Cmd+S saves without closing. Closing with unsaved changes asks first.
 *
 * @since 5.4.0
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CursorFill, ExclamationTriangleFill, PlayFill, XLg } from '../../../icons';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { IconTile } from '../../ui/IconTile';
import { IconButton } from '../../ui/IconButton';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { snackbar } from '../../ui/Snackbar';
import { humanizeAge } from '../../../utilities';
import { getFlowForEdit, saveFlow, FlowError } from '../../../flows/flowsStorage';
import { DEFAULT_STEP_WAIT_MS, flattenSteps } from '../../../flows/schema';
import { eachStep, inputsReady } from '../../../flows/inputs';
import {
  flowProblems,
  inputFromStep,
  insertStep,
  numberSteps,
  removeStepById,
  targetKey,
  unwrapStepById,
  updateStepById,
  wrapSteps,
} from '../../../flows/flowTree';
import { stepLabel } from './stepLabels';
import { EditorContext } from './editor/editorContext';
import { FlowCanvas } from './editor/FlowCanvas';
import { InputsPanel } from './editor/InputsPanel';
import { RunPanel } from './editor/RunPanel';

const VIEWS = [
  { value: 'steps', label: 'Steps' },
  { value: 'details', label: 'Details' },
  { value: 'run', label: 'Run' },
];

const SAVE_ERRORS = {
  too_large: 'This flow is too large to save. Remove some steps.',
  limit: 'You reached the 50 flow limit. Delete one first.',
  no_storage: 'Storage is unavailable. Try again.',
  invalid: 'This flow has no steps left. Add a step first.',
};

const DEFAULT_FLAGS = { visible: true, allowUnattended: false, waitMs: DEFAULT_STEP_WAIT_MS, testedAt: null };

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

/** What the editor compares to decide there is something to save. */
function snapshotOf(name, startUrl, steps, inputs, flags) {
  return JSON.stringify([name, startUrl, steps, inputs, flags.visible, flags.waitMs, flags.allowUnattended]);
}

function Problems({ problems, onFix }) {
  const [all, setAll] = useState(false);
  const shown = problems.filter((p) => p.level !== 'info');
  if (shown.length === 0) return null;
  const list = all ? shown : shown.slice(0, 3);
  return (
    <ul className="fe-problems" aria-label="Things to fix">
      {list.map((p) => (
        <li key={p.id} className={`fe-problem fe-problem--${p.level}`}>
          <ExclamationTriangleFill size={12} aria-hidden="true" />
          <span className="fe-problem__text">{p.text}</span>
          <Button variant="bare" type="button" className="fg-textbtn" onClick={() => onFix(p)}>
            Fix
          </Button>
        </li>
      ))}
      {shown.length > 3 && (
        <li className="fe-problem__more">
          <Button variant="bare" type="button" className="fg-textbtn" onClick={() => setAll((v) => !v)}>
            {all ? 'Show fewer' : `Show ${shown.length - 3} more`}
          </Button>
        </li>
      )}
    </ul>
  );
}

export function FlowEditor({ flowId, lastRun, routines = [], onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [startUrl, setStartUrl] = useState('');
  const [steps, setSteps] = useState([]);
  // Details the steps use. A saved hidden value never reaches this state.
  const [inputs, setInputs] = useState([]);
  const [flags, setFlags] = useState(DEFAULT_FLAGS);
  const [view, setView] = useState('steps');
  const [openId, setOpenId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const baseline = useRef('');
  const stepsBaseline = useRef('');
  const scroller = useRef(null);

  const load = useCallback(async () => {
    const { meta, payload } = await getFlowForEdit(flowId);
    const nextFlags = { ...DEFAULT_FLAGS, ...(meta.flags ?? {}) };
    setName(meta.name);
    setStartUrl(payload.startUrl);
    setSteps(payload.steps);
    setInputs(payload.inputs ?? []);
    setFlags(nextFlags);
    baseline.current = snapshotOf(meta.name, payload.startUrl, payload.steps, payload.inputs ?? [], nextFlags);
    stepsBaseline.current = JSON.stringify([payload.startUrl, payload.steps]);
  }, [flowId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
        if (!cancelled) setLoading(false);
      } catch {
        if (cancelled) return;
        setLoadError("This flow can't be opened on this device.");
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // ─── Derived state ────────────────────────────────────────────────────────

  const flat = flattenSteps(steps);
  const stepCount = flat.length;
  const numbers = numberSteps(steps);
  const leafList = flat.filter((s) => s.type !== 'if' && s.type !== 'each');
  const leafWithTarget = leafList.filter((s) => s.target);
  const leafOptions = leafWithTarget.map((s) => ({ value: targetKey(s.target), label: stepLabel(s) }));
  const targetByKey = (key) => leafWithTarget.find((s) => targetKey(s.target) === key)?.target;

  const failedId =
    lastRun?.ok === false &&
    lastRun.flowId === flowId &&
    Number.isInteger(lastRun.failedAt) &&
    lastRun.failedAt >= 1
      ? leafList[lastRun.failedAt - 1]?.id ?? null
      : null;

  const problems = flowProblems({ steps, inputs });
  const hasErrors = problems.some((p) => p.level === 'error');
  const problemsByStep = new Map();
  for (const p of problems) {
    if (!p.stepId) continue;
    problemsByStep.set(p.stepId, [...(problemsByStep.get(p.stepId) ?? []), p]);
  }

  const dirty = !loading && !loadError && snapshotOf(name, startUrl, steps, inputs, flags) !== baseline.current;
  const dirtySteps = JSON.stringify([startUrl, steps]) !== stepsBaseline.current;

  let needsYouWhy = '';
  const asking = inputs.find((i) => i.ask === true);
  if (asking) needsYouWhy = `"${asking.label}" is set to ask every time.`;
  eachStep(steps, (step) => {
    if (!needsYouWhy && step.type === 'handoff') {
      needsYouWhy = `Step ${numbers.get(step.id)} pauses for you.`;
    }
  });
  const tested = Boolean(flags.testedAt) && !dirtySteps;
  const detailsReady = inputsReady(inputs);
  const needsYou = needsYouWhy !== '';
  const readiness = {
    tested,
    detailsReady,
    needsYou,
    needsYouWhy,
    canRunOnItsOwn: tested && detailsReady && !needsYou,
  };

  const selectedIndices = selectedIds
    .map((id) => steps.findIndex((s) => s.id === id))
    .filter((i) => i >= 0);
  const canWrap = selectedIndices.length > 0 && wrapSteps(steps, selectedIndices, 'if') !== null;

  // ─── Edits ────────────────────────────────────────────────────────────────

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

  const addStep = (lane, index, step) => {
    setSteps((list) => insertStep(list, lane, index, step));
    setOpenId(step.id);
  };

  const setLane = (lane, list) => {
    if (!lane.parentId) setSteps(list);
    else setSteps((cur) => updateStepById(cur, lane.parentId, { [lane.lane]: list }));
  };

  const toggleSelect = (id) =>
    setSelectedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const wrapSelected = (type) => {
    const wrapped = wrapSteps(steps, selectedIndices, type);
    if (!wrapped) return;
    setSteps(wrapped.steps);
    setSelectedIds([]);
    setOpenId(wrapped.blockId);
  };

  const addInput = (input) => setInputs((list) => [...list, input]);
  const updateInput = (id, patch) =>
    setInputs((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const removeInput = (id) => setInputs((list) => list.filter((i) => i.id !== id));

  const bindInput = (stepId, inputId) => updateStep(stepId, { input: inputId, value: undefined });
  const unbindInput = (stepId) => updateStep(stepId, { input: undefined, value: '' });
  const bindNewInput = (stepId) => {
    const step = flat.find((s) => s.id === stepId);
    if (!step) return;
    const input = inputFromStep(step);
    addInput(input);
    bindInput(stepId, input.id);
  };

  // ─── Save, test, close ────────────────────────────────────────────────────

  const save = async ({ close = true } = {}) => {
    if (!name.trim() || saving || hasErrors) return null;
    setSaving(true);
    setError('');
    try {
      const meta = await saveFlow({ id: flowId, name: name.trim(), startUrl, steps, inputs, flags });
      onSaved?.(meta);
      if (close) {
        setSaving(false);
        onClose();
        return meta;
      }
      // Reload so typed hidden values leave this component and the server's
      // decision on Run on its own (tested, ready, nobody to ask) shows.
      await load();
      setSaving(false);
      return meta;
    } catch (err) {
      setSaving(false);
      setError(
        err instanceof FlowError ? SAVE_ERRORS[err.code] ?? 'Could not save this flow.' : 'Could not save this flow.',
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
        response.reason === 'busy' ? 'Another flow is running. Stop it first.' : 'Could not start a test run.',
      );
      return;
    }
    onClose();
  };

  const requestClose = () => {
    if (dirty && !saving) setConfirmDiscard(true);
    else onClose();
  };

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current({ close: false });
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const fixProblem = (p) => {
    setView(p.view);
    if (p.stepId && p.view === 'steps') {
      setOpenId(p.stepId);
      requestAnimationFrame(() => {
        scroller.current
          ?.querySelector(`[data-step-id="${p.stepId}"]`)
          ?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      });
    }
  };

  const canTest = !saving && stepCount > 0 && !hasErrors && Boolean(name.trim());

  const ctx = {
    steps,
    inputs,
    flags,
    setFlags,
    view,
    openId,
    setOpenId,
    failedId,
    failReason: lastRun?.reason,
    numbers,
    problemsByStep,
    selectedIds,
    toggleSelect,
    clearSelection: () => setSelectedIds([]),
    canWrap,
    wrapSelected,
    leafOptions,
    targetByKey,
    updateStep,
    removeStep,
    unwrapStep,
    addStep,
    setLane,
    addInput,
    updateInput,
    removeInput,
    bindInput,
    unbindInput,
    bindNewInput,
    goToDetails: () => setView('details'),
    readiness,
    routines,
    lastRun: lastRun?.flowId === flowId ? lastRun : null,
    dirtySteps,
    canTest,
    testRun,
  };

  let status = 'Not tested yet';
  if (saving) status = 'Saving…';
  else if (dirty) status = 'Unsaved changes';
  else if (tested) status = `Tested ${humanizeAge(flags.testedAt)}`;

  return (
    <Modal
      onClose={requestClose}
      ariaLabel="Edit flow"
      zIndex={120}
      className="fe"
      style={{
        width: 1080,
        maxWidth: 'calc(100vw - 32px)',
        height: 'min(820px, calc(100vh - 40px))',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {loading ? (
        <div className="fe-state">Loading flow…</div>
      ) : loadError ? (
        <div className="fe-state fe-state--error">
          <span>{loadError}</span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      ) : (
        <EditorContext.Provider value={ctx}>
          <header className="fe-head">
            <IconTile size="lg" tone="accent">
              <CursorFill size={15} />
            </IconTile>
            <div className="fe-head__title">
              <Input
                value={name}
                placeholder="Flow name"
                aria-label="Flow name"
                maxLength={60}
                style={{ fontSize: 15, fontWeight: 600 }}
                onChange={(e) => setName(e.target.value)}
              />
              <span className={`fe-head__status${dirty ? ' fe-head__status--dirty' : ''}`} role="status">
                {status}
              </span>
            </div>
            <SegmentedControl ariaLabel="Editor view" inline size="sm" options={VIEWS} value={view} onChange={setView} />
            <div className="fe-head__actions">
              <Button variant="secondary" size="sm" onClick={testRun} disabled={!canTest}>
                <PlayFill size={12} />
                Test run
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => save()}
                disabled={saving || !name.trim() || stepCount === 0 || hasErrors}
              >
                {saving ? 'Saving…' : 'Save'}
              </Button>
              <IconButton label="Close" size="sm" onClick={requestClose}>
                <XLg size={11} />
              </IconButton>
            </div>
          </header>

          {confirmDiscard ? (
            <div className="fe-discard" role="alertdialog" aria-label="Discard changes?">
              <span>Discard your changes to this flow?</span>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDiscard(false)}>
                Keep editing
              </Button>
              <Button variant="danger" size="sm" onClick={onClose}>
                Discard
              </Button>
            </div>
          ) : null}

          <Problems problems={problems} onFix={fixProblem} />

          {error ? (
            <p className="fe-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="fe-body" ref={scroller}>
            <div className={`fe-view fe-view--${view}`}>
              {view === 'steps' && <FlowCanvas steps={steps} startUrl={startUrl} />}
              {view === 'details' && <InputsPanel />}
              {view === 'run' && <RunPanel />}
            </div>
          </div>
        </EditorContext.Provider>
      )}
    </Modal>
  );
}
