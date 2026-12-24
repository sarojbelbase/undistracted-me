import { useState } from 'react';
import { CheckCircleFill } from '../../icons';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { StepDialog } from '../../components/ui/StepDialog';
import { Textarea } from '../../components/ui/Textarea';
import { isOnline } from '../../utilities/online';
import { TASKS_COPY } from './copy';

const COPY = TASKS_COPY.dialog;
const LISTS = [
  { value: 'local', label: TASKS_COPY.lists.local },
  { value: 'google', label: TASKS_COPY.lists.google },
];

/**
 * AddTask: the "New task" and "Edit task" dialog. The card and the expanded view
 * both open it, so adding never depends on the full list being open.
 *
 * Props:
 *   connected     - bool; Google Tasks is connected (shows which list to use)
 *   defaultSource - "local" | "google"; preselected when connected
 *   initial       - an existing task; switches to edit mode (the list stays)
 *   onAdd         - (title, source, { notes, due }) => Promise of the task or null
 *   onSave        - edit mode: ({ title, notes, due }) => void
 */
export function AddTask({ connected = false, defaultSource = 'local', initial, onAdd, onSave, onClose }) {
  const start = {
    title: initial?.title ?? '',
    notes: initial?.notes ?? '',
    // Google sends midnight in UTC: only the date part means something.
    due: initial?.due ? String(initial.due).slice(0, 10) : '',
  };
  const [title, setTitle] = useState(start.title);
  const [notes, setNotes] = useState(start.notes);
  const [due, setDue] = useState(start.due);
  const [source, setSource] = useState(connected && isOnline() ? defaultSource : 'local');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const words = initial ? COPY.edit : COPY.add;

  const submit = async () => {
    if (initial) {
      onSave({ title, notes, due });
      onClose();
      return;
    }
    setBusy(true);
    setError(null);
    const task = await onAdd(title, source, { notes, due });
    if (task) {
      onClose();
      return;
    }
    // Everything typed stays: only Google said no.
    setBusy(false);
    setError(isOnline() ? TASKS_COPY.failed.add : TASKS_COPY.failed.addOffline);
  };

  return (
    <StepDialog
      icon={<CheckCircleFill size={15} />}
      title={words.title}
      subtitle={words.subtitle}
      submit={initial ? COPY.save : COPY.submit}
      onSubmit={submit}
      valid={title.trim().length > 0}
      dirty={title !== start.title || notes !== start.notes || due !== start.due}
      busy={busy}
      busyLabel={COPY.busy}
      error={error}
      onClose={onClose}
    >
      <label className="step-field">
        <span className="w-label">{COPY.task.label}</span>
        <Input pill value={title} onChange={(e) => setTitle(e.target.value)} placeholder={COPY.task.placeholder} />
      </label>

      <div className="step-fields">
        <div className="step-field">
          <span className="step-field__top">
            <span className="w-label">{COPY.due.label}</span>
            {due ? (
              <Button variant="bare" className="step-field__clear w-caption" aria-label={COPY.due.clear} onClick={() => setDue('')}>
                {COPY.due.clearShort}
              </Button>
            ) : null}
          </span>
          <SegmentedDateTime mode="date" date={due} onDateChange={setDue} ariaLabel={COPY.due.label} />
        </div>
        {connected && !initial ? (
          <div className="step-field">
            <span className="w-label">{COPY.list.label}</span>
            <SegmentedControl options={LISTS} value={source} onChange={setSource} ariaLabel={COPY.list.label} />
          </div>
        ) : null}
      </div>

      <label className="step-field">
        <span className="w-label">{COPY.note.label}</span>
        <Textarea
          className="step-field__area"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={COPY.note.placeholder}
          rows={3}
        />
      </label>
    </StepDialog>
  );
}
