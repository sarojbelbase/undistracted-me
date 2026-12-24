/**
 * TaskRow: one task in the Tasks widget, on the card and in the expanded view.
 * The circle, the title (edited in place by double-click, Enter or F2) and the
 * due date share the first line. A long title wraps under itself. The buttons
 * float over the end of the row on hover, so they take no room from the title.
 *
 * The expanded view (`size="lg"`) adds the note under the title and spells the
 * date out.
 *
 * Props (TaskRow):
 *   task       – { id, title, completed, listId, due?, notes?, createdAt?, ... }
 *   onToggle   – (taskId) => void
 *   onEdit     – (taskId, newTitle) => void
 *   onDelete   – (taskId) => void
 *   onEditDetails – optional () => void; shows a hover "Edit task" button that
 *                opens the full edit dialog (title, notes, due date)
 *   showDelete – bool (default true); hide the delete affordance when false
 *   onPin      – optional (task) => void; exposes a pin-to-countdown action.
 *                Rendered only for tasks with a `due` date.
 *   pinned     – whether the task is pinned to the target countdown (default false)
 *   pinnedElsewhere – whether the task is pinned to a *different* countdown
 *                (default false); renders a muted "pinned elsewhere" state
 *   size       – "face" (30px, default) | "lg" (34px, expanded view)
 */
import { useEffect, useRef, useState } from "react";
import { Trash3Fill, PencilFill, PinAngleFill, PinFill } from '../../icons';
import { Input } from "./Input";
import { IconButton } from "./IconButton";
import { TaskCheck } from "./TaskCheck";
import { dueLabel, dueDetail } from "../../widgets/tasks/utils";

export function TaskRow({
  task,
  onToggle,
  onEdit,
  onDelete,
  onEditDetails,
  showDelete = true,
  onPin,
  pinned = false,
  pinnedElsewhere = false,
  size = "face",
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const inputRef = useRef(null);

  useEffect(() => {
    setDraft(task.title);
  }, [task.title]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commitEdit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== task.title) onEdit(task.id, trimmed);
    else setDraft(task.title);
  };

  const lg = size === "lg";
  const done = !!task.completed;
  const due = done ? null : (lg ? dueDetail : dueLabel)(task.due);
  const notes = lg ? (task.notes ?? "").trim() : "";

  // Pin to countdown: only for tasks with a due date. The pin snapshot carries
  // the task's title and due date, so the countdown face can render it without
  // the Tasks source data.
  const pinBtn = onPin && task.due ? (
    <IconButton
      label={pinned
        ? "Unpin from countdown"
        : pinnedElsewhere
          ? "Pinned to another countdown"
          : "Count down to this"}
      size="sm"
      className={`um-task-row__pin${pinned || pinnedElsewhere ? " um-task-row__pin--active" : ""}`}
      onClick={() => onPin(task)}
    >
      {pinned ? (
        <PinFill size={12} style={{ color: 'var(--w-accent)' }} />
      ) : (
        <PinAngleFill size={12} style={{ color: pinnedElsewhere ? 'var(--w-ink-5)' : 'var(--w-ink-6)' }} />
      )}
    </IconButton>
  ) : null;

  return (
    <li className={`um-task-row${lg ? " um-task-row--lg" : ""}${done ? " um-task-row--done" : ""}`}>
      <TaskCheck checked={done} onChange={() => onToggle(task.id)} />

      <div className="um-task-row__body">
        {editing ? (
          <div className="um-task-row__edit">
            <Input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) commitEdit();
                if (e.key === "Escape") {
                  setEditing(false);
                  setDraft(task.title);
                }
              }}
              aria-label="Edit task"
            />
          </div>
        ) : (
          <button
            type="button"
            tabIndex={done ? -1 : 0}
            onDoubleClick={() => !done && setEditing(true)}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === "F2") && !done) setEditing(true);
            }}
            title={done ? undefined : "Double-click or press Enter to edit"}
            className={`um-task-row__title w-row-title${done ? " um-task-row__title--done" : ""}`}
          >
            <span>{task.title}</span>
          </button>
        )}

        {notes ? <p className="um-task-row__notes w-row-meta">{notes}</p> : null}
      </div>

      {due ? (
        <span className={`um-task-row__due w-row-meta um-task-row__due--${due.tone}`}>
          {due.tone === "overdue" && !lg ? <span className="um-sr-only">Overdue, </span> : null}
          {due.text}
        </span>
      ) : null}

      {pinned || pinnedElsewhere ? pinBtn : null}

      <span className="um-task-row__actions">
        {pinned || pinnedElsewhere ? null : pinBtn}
        {onEditDetails && (
          <IconButton
            label="Edit task"
            size="sm"
            className="um-task-row__delete"
            onClick={onEditDetails}
          >
            <PencilFill size={12} />
          </IconButton>
        )}
        {showDelete && (
          <IconButton
            label="Delete task"
            size="sm"
            className="um-task-row__delete"
            onClick={() => onDelete(task.id)}
          >
            <Trash3Fill size={12} />
          </IconButton>
        )}
      </span>
    </li>
  );
}
