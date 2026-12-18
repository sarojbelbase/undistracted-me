/**
 * FlowsTab: the Flows tab of Settings.
 *
 * Lists recorded flows with their last run, the routines that use each one, a
 * running flow's progress and any unsaved recording draft. The list only holds plaintext metadata; step
 * content is decrypted inside FlowEditor. Storage changes refresh the list
 * live, so progress and failures appear while a run is in flight.
 *
 * @since 5.4.0
 */
import { useEffect, useRef, useState } from 'react';
import { CursorFill, LockFill, PlusLg, ExclamationCircleFill, Upload } from '../../../icons';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { snackbar } from '../../ui/Snackbar';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { TintedChip } from '../../ui/TintedChip';
import { humanizeAge } from '../../../utilities';
import { parseFlowShare, shareFileName, typedTextCount, MAX_SHARE_BYTES } from '../../../flows/share';
import { downloadFile } from '../../../widgets/rss/opmlParser';
import { useFlowsStore, initFlowsStorageSync } from '../../../flows/useFlowsStore';
import { FlowRow } from './FlowRow';
import { FlowEditor } from './FlowEditor';
import { RecordDialog } from './RecordDialog';
import { ImportFlowDialog } from './ImportFlowDialog';

const STEPS = [
  { title: 'Record', text: 'Do the steps once in a tab.' },
  { title: 'Add details', text: 'Usernames and passwords are saved encrypted on this device.' },
  { title: 'Use it', text: 'Press Run, or pick it in a routine.', routines: true },
];

export function FlowsTab({ usage = {}, onOpenRoutines }) {
  const loaded = useFlowsStore((s) => s.loaded);
  const error = useFlowsStore((s) => s.error);
  const flows = useFlowsStore((s) => s.flows);
  const runs = useFlowsStore((s) => s.runs);
  const activeRun = useFlowsStore((s) => s.activeRun);
  const draft = useFlowsStore((s) => s.draft);
  const openRequested = useFlowsStore((s) => s.openRequested);
  const load = useFlowsStore((s) => s.load);
  const refresh = useFlowsStore((s) => s.refresh);
  const deleteFlow = useFlowsStore((s) => s.deleteFlow);
  const duplicate = useFlowsStore((s) => s.duplicate);
  const exportFlow = useFlowsStore((s) => s.exportFlow);
  const importFlow = useFlowsStore((s) => s.importFlow);
  const runFlow = useFlowsStore((s) => s.runFlow);
  const stopFlow = useFlowsStore((s) => s.stopFlow);
  const saveDraft = useFlowsStore((s) => s.saveDraft);
  const discardDraft = useFlowsStore((s) => s.discardDraft);
  const clearOpenRequest = useFlowsStore((s) => s.clearOpenRequest);

  const [recording, setRecording] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [shared, setShared] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    initFlowsStorageSync();
    load();
  }, [load]);

  useEffect(() => {
    if (!openRequested) return;
    setEditingId(openRequested);
    clearOpenRequest();
  }, [openRequested, clearOpenRequest]);

  const start = async (flow) => {
    const response = await runFlow(flow.id);
    if (response?.ok === false) {
      snackbar(
        response.reason === 'busy'
          ? 'Another flow is running. Stop it first.'
          : 'Could not start this flow.',
      );
    }
  };

  const onDelete = async (flow) => {
    const used = usage[flow.id]?.length ?? 0;
    await deleteFlow(flow.id);
    if (used > 0) {
      snackbar(`Deleted ${flow.name}. ${used} routine${used === 1 ? ' still points' : 's still point'} at it.`);
    }
  };

  const onDuplicate = async (flow) => {
    try {
      await duplicate(flow.id);
      snackbar(`Duplicated ${flow.name}.`);
    } catch {
      snackbar('Could not duplicate this flow.');
    }
  };

  const onExport = async (flow) => {
    try {
      const doc = await exportFlow(flow.id);
      downloadFile(JSON.stringify(doc, null, 2), shareFileName(flow.name), 'application/json');
      const typed = typedTextCount(doc.steps);
      snackbar(
        typed > 0
          ? `Exported ${flow.name}. Passwords and saved details are left out. ${typed} step${typed === 1 ? '' : 's'} include text you typed.`
          : `Exported ${flow.name}. Passwords and saved details are left out.`,
      );
    } catch {
      snackbar('Could not export this flow.');
    }
  };

  const onFilePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_SHARE_BYTES) {
      snackbar('This file is too big to be a shared flow.');
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch {
      snackbar('Could not read the file. Try again.');
      return;
    }
    const result = parseFlowShare(text);
    if (!result.ok) {
      snackbar(result.message);
      return;
    }
    setShared(result);
  };

  const confirmImport = async (name) => {
    const meta = await importFlow(shared, name);
    const need = shared.inputs.length;
    setShared(null);
    setEditingId(meta.id);
    snackbar(
      need > 0
        ? `Added ${meta.name}. Enter ${need} detail${need === 1 ? '' : 's'} to run it.`
        : `Added ${meta.name}.`,
    );
  };

  const saveDraftNow = async () => {
    try {
      const meta = await saveDraft();
      if (meta) {
        snackbar(`Saved ${meta.name}.`);
        setEditingId(meta.id);
      }
    } catch {
      snackbar('Could not save this recording.');
    }
  };

  return (
    <div className="fl">
      <div className="fl__head">
        <span className="fl__title">Flows</span>
        <div className="fl__actions">
          <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload size={12} />
            Import
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setRecording(true)}
            disabled={Boolean(draft)}
          >
            <PlusLg size={12} />
            Record a flow
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-label="Import a shared flow file"
          onChange={onFilePicked}
        />
      </div>
      <p className="fl__intro">Record something you do in a tab, then run it yourself or from a routine. You can also import a flow someone shared.</p>

      {draft ? (
        <div className="fl-note" role="status">
          <ExclamationCircleFill size={13} aria-hidden="true" />
          <span className="fl-note__text">
            Unsaved recording, {draft.stepCount} step{draft.stepCount === 1 ? '' : 's'}.
          </span>
          <Button variant="primary" size="sm" onClick={saveDraftNow}>
            Save
          </Button>
          <ConfirmButton
            danger
            label="Discard"
            onConfirm={discardDraft}
            className="fl-note__discard"
          >
            Discard
          </ConfirmButton>
        </div>
      ) : null}

      {!loaded ? (
        <div className="fl__loading">Loading flows…</div>
      ) : error ? (
        <div className="fl__error" role="alert">
          <span>Could not load flows.</span>
          <Button variant="secondary" size="sm" onClick={refresh}>
            Try again
          </Button>
        </div>
      ) : flows.length === 0 ? (
        <>
          <EmptyState
            icon={<CursorFill size={22} color="var(--w-ink-3)" />}
            title="No flows yet"
            text="Record the steps you repeat, like opening a report or filling in a form."
            action={
              <Button variant="soft" size="sm" onClick={() => setRecording(true)}>
                Record a flow
              </Button>
            }
          />
          <ol className="fl-how" aria-label="How flows work">
            {STEPS.map((step, i) => (
              <li key={step.title} className="fl-how__item">
                <span className="fl-how__num" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="fl-how__body">
                  <span className="fl-how__title">{step.title}</span>
                  <span className="fl-how__text">{step.text}</span>
                </span>
                {step.routines && onOpenRoutines ? (
                  <TintedChip size="sm" className="fl-how__chip" onClick={onOpenRoutines}>
                    Open Routines
                  </TintedChip>
                ) : null}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <div className="fl-list" role="list">
          {flows.map((flow) => (
            <FlowRow
              key={flow.id}
              flow={flow}
              run={runs[flow.id]}
              activeRun={activeRun}
              ageLabel={runs[flow.id]?.at ? humanizeAge(runs[flow.id].at) : ''}
              usage={usage[flow.id] ?? []}
              onOpen={() => setEditingId(flow.id)}
              onRun={() => start(flow)}
              onStop={stopFlow}
              onDuplicate={() => onDuplicate(flow)}
              onExport={() => onExport(flow)}
              onDelete={() => onDelete(flow)}
            />
          ))}
        </div>
      )}

      <p className="fl__foot">
        <LockFill size={11} aria-hidden="true" />
        Saved on this device and encrypted. Not synced. Hidden details can’t be shown again.
      </p>

      {shared ? (
        <ImportFlowDialog parsed={shared} onImport={confirmImport} onClose={() => setShared(null)} />
      ) : null}
      {recording ? <RecordDialog onClose={() => setRecording(false)} /> : null}
      {editingId ? (
        <FlowEditor
          flowId={editingId}
          lastRun={runs[editingId]}
          routines={usage[editingId] ?? []}
          onClose={() => setEditingId(null)}
          onSaved={refresh}
        />
      ) : null}
    </div>
  );
}
