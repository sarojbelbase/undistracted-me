/**
 * FlowsTab: the Flows tab of Settings.
 *
 * Lists recorded flows with their last run, the routines that use each one, a
 * running flow's progress and any recording that was not saved yet. The list
 * only holds names and counts; step content is decrypted inside FlowEditor.
 * Storage changes refresh the list live, so progress and failures appear while a
 * flow runs.
 *
 * @since 5.4.0
 */
import { useEffect, useRef, useState } from 'react';
import { CursorFill, PlusLg, Upload } from '../../../icons';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { SettingsSection } from '../../ui/SettingsSection';
import { snackbar } from '../../ui/Snackbar';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { parseFlowShare, shareFileName, MAX_SHARE_BYTES } from '../../../flows/share';
import { downloadFile } from '../../../widgets/rss/opmlParser';
import { useFlowsStore, initFlowsStorageSync } from '../../../flows/useFlowsStore';
import { FieldNote } from '../routines/FieldNote';
import { Notice } from '../../ui/Notice';
import { FLOWS_COPY as COPY } from './copy';
import { FlowRow } from './FlowRow';
import { FlowEditor } from './FlowEditor';
import { RecordDialog } from './RecordDialog';
import { ImportFlowDialog } from './ImportFlowDialog';

const { notices: NOTICES } = COPY;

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
      snackbar(response.reason === 'busy' ? NOTICES.busy : NOTICES.notStarted);
    }
  };

  const onDelete = async (flow) => {
    const used = usage[flow.id]?.length ?? 0;
    await deleteFlow(flow.id);
    if (used > 0) snackbar(NOTICES.deleted(flow.name, used));
  };

  const onDuplicate = async (flow) => {
    try {
      await duplicate(flow.id);
      snackbar(NOTICES.duplicated(flow.name));
    } catch {
      snackbar(NOTICES.notDuplicated);
    }
  };

  const onExport = async (flow) => {
    try {
      const doc = await exportFlow(flow.id);
      downloadFile(JSON.stringify(doc, null, 2), shareFileName(flow.name), 'application/json');
      snackbar(NOTICES.exportedFact(flow.name));
    } catch {
      snackbar(NOTICES.notExported);
    }
  };

  const onFilePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_SHARE_BYTES) {
      snackbar(NOTICES.fileTooBig);
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch {
      snackbar(NOTICES.fileUnread);
      return;
    }
    const result = parseFlowShare(text);
    if (!result.ok) {
      snackbar(COPY.share[result.error]);
      return;
    }
    setShared(result);
  };

  const confirmImport = async (name) => {
    const meta = await importFlow(shared, name);
    const need = shared.inputs.length;
    setShared(null);
    setEditingId(meta.id);
    snackbar(NOTICES.imported(meta.name, need));
  };

  const saveDraftNow = async () => {
    try {
      const meta = await saveDraft();
      if (meta) {
        snackbar(NOTICES.recordingSaved(meta.name));
        setEditingId(meta.id);
      }
    } catch {
      snackbar(NOTICES.recordingNotSaved);
    }
  };

  const empty = loaded && !error && flows.length === 0;

  return (
    <div className="settings-stack">
      {draft ? (
        <Notice
          tone="warn"
          role="status"
          action={
            <>
              <ConfirmButton variant="ghost" danger label={COPY.draft.discard} onConfirm={discardDraft}>
                {COPY.draft.discard}
              </ConfirmButton>
              <Button variant="primary" size="sm" onClick={saveDraftNow}>
                {COPY.draft.save}
              </Button>
            </>
          }
        >
          {COPY.draft.text(draft.stepCount)}
        </Notice>
      ) : null}

      <SettingsSection
        title={COPY.list.title}
        action={
          <>
            <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload size={11} />
              {COPY.list.import}
            </Button>
            {empty ? null : (
              <Button variant="ghost" size="sm" onClick={() => setRecording(true)} disabled={Boolean(draft)}>
                <PlusLg size={10} />
                {COPY.list.record}
              </Button>
            )}
          </>
        }
      >
        {!loaded ? (
          <p className="settings-intro" role="status">
            {COPY.list.loading}
          </p>
        ) : error ? (
          <Notice
            tone="danger"
            role="alert"
            action={
              <Button variant="secondary" size="sm" onClick={refresh}>
                {COPY.list.retry}
              </Button>
            }
          >
            {COPY.list.error}
          </Notice>
        ) : empty ? (
          <EmptyState
            size="sm"
            icon={<CursorFill size={18} />}
            title={COPY.empty.title}
            text={COPY.empty.text}
            action={
              <Button variant="soft" size="sm" onClick={() => setRecording(true)} disabled={Boolean(draft)}>
                {COPY.list.record}
              </Button>
            }
          />
        ) : (
          <div className="settings-rows" role="list">
            {flows.map((flow) => (
              <FlowRow
                key={flow.id}
                flow={flow}
                run={runs[flow.id]}
                activeRun={activeRun}
                usage={usage[flow.id]}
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
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-label={COPY.list.importAria}
          onChange={onFilePicked}
        />
      </SettingsSection>

      <FieldNote>{COPY.list.noteFact}</FieldNote>

      {shared ? (
        <ImportFlowDialog parsed={shared} onImport={confirmImport} onClose={() => setShared(null)} />
      ) : null}
      {recording ? <RecordDialog onClose={() => setRecording(false)} /> : null}
      {editingId ? (
        <FlowEditor
          flowId={editingId}
          lastRun={runs[editingId]}
          routines={usage[editingId]}
          onClose={() => setEditingId(null)}
          onSaved={refresh}
          onOpenRoutines={onOpenRoutines}
        />
      ) : null}
    </div>
  );
}
