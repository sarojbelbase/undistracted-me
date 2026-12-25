import { useState } from 'react';
import { CheckCircleFill } from '../../icons';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { StepDialog } from '../../components/ui/StepDialog';
import { Textarea } from '../../components/ui/Textarea';
import { KeepAsText, TitleInput, useTitleDate } from '../../components/ui/TitleWithDate';
import { withoutSpans } from '../../utilities/typedDate';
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

  // "Pay rent Friday" sets the due date. A time stays in the name: a task has none.
  const read = useTitleDate(title, { want: 'date', initial: initial ? start.title : '' });
  const name = read.found ? withoutSpans(title, read.found.spans) : title;
  const when = read.found ? read.found.date : due;
  // Picked by hand it wins, and the words leave the name.
  const pickDue = (next) => {
    const found = read.of(title);
    if (found) setTitle(withoutSpans(title, found.spans));
    setDue(next);
  };

  const submit = async () => {
    if (initial) {
      onSave({ title: name, notes, due: when });
      onClose();
      return;
    }
    setBusy(true);
    setError(null);
    const task = await onAdd(name, source, { notes, due: when });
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
      <div className="step-field">
        <span className="um-title-read__top">
          <span className="w-label">{COPY.task.label}</span>
          <KeepAsText read={read} />
        </span>
        <TitleInput pill read={read} value={title} onChange={setTitle} placeholder={COPY.task.placeholder} aria-label={COPY.task.label} />
      </div>

      <div className="step-fields">
        <div className="step-field">
          <span className="step-field__top">
            <span className="w-label">{COPY.due.label}</span>
            {when ? (
              <Button variant="bare" className="step-field__clear w-caption" aria-label={COPY.due.clear} onClick={() => { read.keep(); setDue(''); }}>
                {COPY.due.clearShort}
              </Button>
            ) : null}
          </span>
          <SegmentedDateTime mode="date" date={when} onDateChange={pickDue} ariaLabel={COPY.due.label} />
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
