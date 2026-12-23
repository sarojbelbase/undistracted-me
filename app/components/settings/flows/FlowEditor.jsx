/**
 * FlowEditor: the dialog for one flow, with three views.
 *
 *  - Steps: the flow drawn as a connected graph (Start, steps, Done). Drag to
 *    reorder, add waits or pauses in between, wrap steps in an If or a For each,
 *    open a step to change it.
 *  - Details: the usernames, passwords and numbers the flow types for you.
 *  - Run: how it runs and whether it can run on its own.
 *
 * Content is decrypted on open (`getFlowForEdit` strips saved hidden values, so
 * they never reach this component) and saved encrypted through `saveFlow`,
 * which keeps a hidden value the editor did not touch. A test run saves first,
 * then asks the service worker to run the flow in a visible tab. The runner
 * marks a passing manual run as tested, which unlocks "Run on its own".
 *
 * Whatever needs an answer sits right above the buttons: "Discard your
 * changes?", a save that failed and the things to fix before it can be saved.
 * Ctrl/Cmd+S saves without closing.
 *
 * @since 5.4.0
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CursorFill, LockFill, Pencil, PlayFill } from '../../../icons';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Input } from '../../ui/Input';
import { Modal } from '../../ui/Modal';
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
  placeOfStep,
  targetKey,
  unwrapStepById,
  updateStepById,
  wrapSteps,
} from '../../../flows/flowTree';
import { FieldNote } from '../routines/FieldNote';
import { Notice } from '../../ui/Notice';
import { FLOWS_COPY } from './copy';
import { sendMessage } from './sendMessage';
import { stepLabel, targetLabel } from './stepLabels';
import { EditorContext } from './editor/editorContext';
import { FlowCanvas } from './editor/FlowCanvas';
import { InputsPanel } from './editor/InputsPanel';
import { RunPanel } from './editor/RunPanel';

const COPY = FLOWS_COPY.editor;

const VIEWS = ['steps', 'details', 'run'].map((value) => ({ value, label: COPY.views[value] }));

const DEFAULT_FLAGS = { visible: true, allowUnattended: false, waitMs: DEFAULT_STEP_WAIT_MS, testedAt: null };

const NO_ROUTINES = Object.freeze([]);

// How many things to fix show before "Show more".
const PROBLEMS_SHOWN = 3;

/** What the editor compares to decide there is something to save. */
function snapshotOf(name, startUrl, steps, inputs, flags) {
  return JSON.stringify([name, startUrl, steps, inputs, flags.visible, flags.waitMs, flags.allowUnattended]);
}

/** What to fix, errors first: those keep Save off. */
function Problems({ problems, onFix }) {
  const [all, setAll] = useState(false);
  const list = ['error', 'warn'].flatMap((level) => problems.filter((p) => p.level === level));
  if (list.length === 0) return null;
  const more = list.length - PROBLEMS_SHOWN;
  return (
    <ul className="fe-problems" aria-label={COPY.problems.aria}>
      {(all ? list : list.slice(0, PROBLEMS_SHOWN)).map((p) => (
        <li key={p.id}>
          <FieldNote
            tone={p.level}
            role={null}
            action={
              <Button variant="ghost" size="sm" onClick={() => onFix(p)}>
                {COPY.problems.fix}
              </Button>
            }
          >
            {p.text}
          </FieldNote>
        </li>
      ))}
      {more > 0 ? (
        <li>
          <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll((v) => !v)}>
            {all ? COPY.problems.fewer : COPY.problems.more(more)}
          </Button>
        </li>
      ) : null}
    </ul>
  );
}

export function FlowEditor({ flowId, lastRun, routines = NO_ROUTINES, onClose, onSaved, onOpenRoutines }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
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
  // Where to go once the changes may be dropped. While it is set, the footer asks.
  const [leaving, setLeaving] = useState(null);
  const baseline = useRef('');
  const stepsBaseline = useRef('');
  const scroller = useRef(null);
  const keepRef = useRef(null);
  const cameFrom = useRef(null);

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
        setLoadError(true);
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
  // What the steps work on, once each: an If or a For each picks from these.
  const onPage = new Map();
  for (const s of leafList) {
    if (s.target && !onPage.has(targetKey(s.target))) onPage.set(targetKey(s.target), s);
  }
  const targetOptions = [...onPage].map(([value, s]) => ({ value, label: targetLabel(s.target, s.type) || stepLabel(s) }));
  const targetByKey = (key) => onPage.get(key)?.target;

  const failedId =
    lastRun?.ok === false &&
    lastRun.flowId === flowId &&
    Number.isInteger(lastRun.failedAt) &&
    lastRun.failedAt >= 1
      ? leafList[lastRun.failedAt - 1]?.id ?? null
      : null;

  const problems = flowProblems({ steps, inputs }).map((p) => ({ ...p, text: FLOWS_COPY.issues[p.code](...p.args) }));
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
  if (asking) needsYouWhy = FLOWS_COPY.run.checks.asks(asking.label);
  eachStep(steps, (step) => {
    if (!needsYouWhy && step.type === 'handoff') {
      needsYouWhy = FLOWS_COPY.run.checks.pauses(numbers.get(step.id));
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
    const at = placeOfStep(steps, id);
    setSteps((list) => removeStepById(list, id));
    setOpenId((cur) => (cur === id ? null : cur));
    setSelectedIds((cur) => cur.filter((x) => x !== id));
    // Put back just this step: edits made since stay.
    snackbar(FLOWS_COPY.steps.removed, {
      action: FLOWS_COPY.steps.undo,
      onAction: () => setSteps((list) => insertStep(list, at.lane, at.index, at.step)),
    });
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
    if (leaving) stay(); // saving answers "Discard your changes?"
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
      setError((err instanceof FlowError && COPY.errors[err.code]) || COPY.errors.other);
      return null;
    }
  };

  const testRun = async () => {
    const meta = await save({ close: false });
    if (!meta) return;
    const response = await sendMessage({ type: 'um_flow_run', flowId, source: 'manual' });
    if (!response) {
      setError(COPY.errors.noExtension);
      return;
    }
    if (response.ok === false) {
      setError(response.reason === 'busy' ? COPY.errors.busy : COPY.errors.notStarted);
      return;
    }
    onClose();
  };

  /** Every way out goes through here, so unsaved changes are never dropped silently. */
  const leave = (then) => {
    if (!dirty || saving) {
      then();
      return;
    }
    if (!leaving) cameFrom.current = document.activeElement;
    setLeaving(() => then);
  };

  const stay = () => {
    setLeaving(null);
    cameFrom.current?.focus?.();
  };

  useLayoutEffect(() => {
    if (leaving) keepRef.current?.focus();
  }, [leaving]);

  const openRoutines = () =>
    leave(() => {
      onClose();
      onOpenRoutines();
    });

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

  /** Opens the step or the detail a problem is about and moves there. */
  const fixProblem = (p) => {
    const onSteps = p.view === 'steps';
    const unfilled = inputs.find((i) => p.id === `value:${i.id}`);
    const detailId = unfilled?.id ?? flat.find((s) => s.id === p.stepId)?.input;
    setView(p.view);
    if (onSteps) setOpenId(p.stepId);
    requestAnimationFrame(() => {
      const place = scroller.current?.querySelector(
        onSteps ? `[data-step-id="${p.stepId}"]` : `[data-detail-id="${detailId}"]`,
      );
      if (!place) return;
      place.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      const field = unfilled
        ? [...place.querySelectorAll('input')].find((el) => !el.value)
        : place.querySelector('[aria-expanded]');
      field?.focus({ preventScroll: true });
    });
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
    targetOptions,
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
    openRoutines: onOpenRoutines ? openRoutines : null,
    lastRun: lastRun?.flowId === flowId ? lastRun : null,
    dirtySteps,
    canTest,
    testRun,
  };

  let status = COPY.status.untested;
  if (saving) status = COPY.status.saving;
  else if (dirty) status = COPY.status.dirty;
  else if (tested) status = COPY.status.tested(humanizeAge(flags.testedAt));

  const ready = !loading && !loadError;
  const icon = <CursorFill size={15} color="var(--w-accent-fg)" />;

  return (
    <Modal onClose={leaving ? stay : () => leave(onClose)} ariaLabel={COPY.title} className="auto-dialog fe">
      {ready ? (
        <AddDialogHeader
          icon={icon}
          title={
            <label className="fe-name">
              <Input
                value={name}
                size={Math.max(8, name.length)}
                maxLength={60}
                placeholder={COPY.name.placeholder}
                aria-label={COPY.name.aria}
                style={{ flex: '0 1 auto', font: 'inherit' }}
                onChange={(e) => setName(e.target.value)}
              />
              <Pencil size={11} aria-hidden="true" />
            </label>
          }
          subtitle={
            <span role="status" className="fe-status" data-dirty={dirty}>
              {status}
            </span>
          }
          onClose={() => leave(onClose)}
        >
          <SegmentedControl ariaLabel={COPY.views.aria} inline size="sm" options={VIEWS} value={view} onChange={setView} />
        </AddDialogHeader>
      ) : (
        <AddDialogHeader icon={icon} title={COPY.title} onClose={onClose} />
      )}

      {ready ? (
        <EditorContext.Provider value={ctx}>
          <div className="fe-body" ref={scroller}>
            {view === 'steps' ? (
              <FlowCanvas steps={steps} startUrl={startUrl} />
            ) : (
              <div className="fe-panel">{view === 'details' ? <InputsPanel /> : <RunPanel />}</div>
            )}
          </div>
        </EditorContext.Provider>
      ) : (
        <div className="fe-body fe-blank">
          {loading ? (
            <p className="settings-intro" role="status">
              {COPY.loading}
            </p>
          ) : (
            <EmptyState
              size="sm"
              icon={<LockFill size={18} />}
              title={COPY.unreadable.title}
              text={COPY.unreadable.text}
            />
          )}
        </div>
      )}

      {ready ? (
        <div className="auto-dialog__footer fe-foot">
          {leaving ? (
            <Notice
              tone="warn"
              role="alertdialog"
              aria-label={COPY.discard.text}
              action={
                <>
                  <Button ref={keepRef} variant="ghost" size="sm" onClick={stay}>
                    {COPY.discard.keep}
                  </Button>
                  <Button variant="danger" size="sm" onClick={leaving}>
                    {COPY.discard.confirm}
                  </Button>
                </>
              }
            >
              {COPY.discard.text}
            </Notice>
          ) : (
            <>
              {error ? (
                <Notice tone="danger" role="alert">
                  {error}
                </Notice>
              ) : null}
              <Problems problems={problems} onFix={fixProblem} />
            </>
          )}
          <div className="fe-foot__row">
            <Button variant="secondary" onClick={testRun} disabled={!canTest}>
              <PlayFill size={12} />
              {COPY.test}
            </Button>
            <Button variant="ghost" onClick={() => leave(onClose)}>
              {COPY.cancel}
            </Button>
            <Button variant="primary" onClick={() => save()} disabled={!canTest}>
              {saving ? COPY.saving : COPY.save}
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
