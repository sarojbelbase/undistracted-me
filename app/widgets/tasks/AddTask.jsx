import { useState } from 'react';
import { CheckCircleFill } from '../../icons';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AddDialogHeader } from '../../components/ui/AddDialogHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { OptionalField } from '../../components/ui/OptionalField';
import { SegmentedDateTime } from '../../components/ui/SegmentedDateTime';
import { Textarea } from '../../components/ui/Textarea';

const SOURCES = [
  { label: 'Local', value: 'local' },
  { label: 'Google', value: 'google' },
];

/**
 * AddTask: the "New task" / "Edit task" dialog (title, notes, optional due
 * date, and where to save it). Owned by the Tasks widget face and its expanded
 * view, so adding a task never depends on the expanded list being open. Shares
 * the Pocket add dialog shell and the shared date picker.
 *
 * Props:
 *   connected     – bool; Google Tasks is connected (shows the Local / Google switch)
 *   defaultSource – "local" | "google"; preselected when connected
 *   initial       – optional existing task; switches to edit mode (no source switch)
 *   onAdd         – (title, source, { notes, due }) => void; `due` is YYYY-MM-DD or ""
 *   onSave        – edit mode: ({ title, notes, due }) => void
 *   onClose       – () => void
 */
export function AddTask({ connected = false, defaultSource = 'local', initial, onAdd, onSave, onClose }) {
  const isEdit = !!initial;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  // Google returns `due` as UTC midnight; only the date part is meaningful.
  const [due, setDue] = useState(initial?.due ? String(initial.due).slice(0, 10) : '');
  const [source, setSource] = useState(connected ? defaultSource : 'local');

  const valid = title.trim().length > 0;

  const submit = () => {
    if (!valid) return;
    if (isEdit) onSave({ title, notes, due });
    else onAdd(title, source, { notes, due });
    onClose();
  };

  return (
    <Modal onClose={onClose} className="pocket-add-modal" ariaLabel={isEdit ? 'Edit task' : 'New task'}>
      <AddDialogHeader
        icon={<CheckCircleFill size={15} color="var(--w-accent-fg)" />}
        title={isEdit ? 'Edit task' : 'New task'}
        subtitle={isEdit ? 'Update the details.' : 'Add to your list.'}
        onClose={onClose}
      />

      <div className="pocket-add__body">
        <Input
          pill
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) submit();
          }}
          placeholder="What needs doing?"
          aria-label="Task title"
          wrapperStyle={{ height: 44 }}
          style={{ fontSize: '14px', fontWeight: 500 }}
        />

        <OptionalField label="Add note" hasValue={!!notes}>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Note"
            aria-label="Notes"
            className="pocket-add__textarea"
            rows={3}
          />
        </OptionalField>

        <OptionalField label="Add due date" hasValue={!!due}>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="w-label" style={{ color: 'var(--w-ink-3)' }}>Due date</span>
              {due && (
                <Button variant="bare"
                  type="button"
                  className="w-caption"
                  style={{ cursor: 'pointer', background: 'none', border: 'none', padding: 0 }}
                  onClick={() => setDue('')}
                >
                  Clear
                </Button>
              )}
            </div>
            <SegmentedDateTime mode="date" date={due} onDateChange={setDue} />
          </div>
        </OptionalField>

        {connected && !isEdit ? (
          <div className="flex flex-col gap-1.5">
            <span className="w-label" style={{ color: 'var(--w-ink-3)' }}>Save to</span>
            <SegmentedControl options={SOURCES} value={source} onChange={setSource} ariaLabel="Save to" />
          </div>
        ) : null}
      </div>

      <div className="pocket-add__footer">
        <Button variant="ghost" size="md" onClick={onClose} style={{ flex: 1 }}>
          Cancel
        </Button>
        <Button variant="primary" size="md" disabled={!valid} onClick={submit} style={{ flex: 2 }}>
          {isEdit ? 'Save changes' : 'Add task'}
        </Button>
      </div>
    </Modal>
  );
}
