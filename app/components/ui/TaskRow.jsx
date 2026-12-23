/**
 * TaskRow: the shared, theme-aware task list row used by the Tasks widget.
 * TaskCheck circle + title with inline editing (double-click / Enter / F2) and
 * a hover-revealed delete button. Titles wrap (no ellipsis); on the widget face
 * they use a small font so two lines fit the standard row height.
 *
 * In the expanded view (`size="lg"`) the row also shows the task's details:
 * notes (up to three lines), the full due date and, for local tasks, when it
 * was added.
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
 *   size       – "face" (36px, default) | "lg" (40px, expanded view, with details)
 */
import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { Trash3Fill, PencilFill, PinAngleFill, PinFill, CalendarEventFill } from '../../icons';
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
  const chip = lg ? null : dueLabel(task.due);
  const detail = lg ? dueDetail(task.due) : null;
  const notes = lg ? (task.notes ?? "").trim() : "";
  const added = lg && task.createdAt ? dayjs(task.createdAt).format("MMM D") : null;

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
            {task.title}
          </button>
        )}

        {notes || detail || added ? (
          <div className="um-task-row__details">
            {notes ? <p className="um-task-row__notes w-row-meta">{notes}</p> : null}
            {detail || added ? (
              <div className="um-task-row__meta w-micro">
                {detail ? (
                  <span className={`um-task-row__due um-task-row__due--${detail.tone}`}>
                    <CalendarEventFill size={10} aria-hidden="true" />
                    {detail.text}
                  </span>
                ) : null}
                {added ? <span>Added {added}</span> : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {chip ? (
        <span className={`um-task-row__due w-micro um-task-row__due--${chip.tone}`}>{chip.text}</span>
      ) : null}

      {pinned || pinnedElsewhere ? pinBtn : null}

      {/* The buttons shown on hover. On a card face they float over the end of
          the row (styles/_ui.scss), so they take no room from the title. */}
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
