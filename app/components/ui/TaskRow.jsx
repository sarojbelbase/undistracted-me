/**
 * TaskRow: the shared, theme-aware task list row used by the Tasks widget.
 * TaskCheck circle + title with inline editing (double-click / Enter / F2) and
 * a hover-revealed delete button. Extracted from Focus Mode's dark-glass task
 * row and re-tokenized on the `--w-*` design system so it reads correctly on
 * the themed canvas in light, dark and across accents.
 *
 * Also exports `TaskAddInput`, a compact quick-add field built on the shared
 * `Input` + `IconButton` primitives.
 *
 * Props (TaskRow):
 *   task       – { id, title, completed, listId, due?, ... }
 *   onToggle   – (taskId) => void
 *   onEdit     – (taskId, newTitle) => void
 *   onDelete   – (taskId) => void
 *   showDelete – bool (default true); hide the delete affordance when false
 *   onPin      – optional (task) => void; exposes a pin-to-countdown action.
 *                Rendered only for tasks with a `due` date.
 *   pinned     – whether the task is pinned to the target countdown (default false)
 *   pinnedElsewhere – whether the task is pinned to a *different* countdown
 *                (default false); renders a muted "pinned elsewhere" state
 *   size       – "face" (36px, default) | "lg" (40px, expanded view)
 *   leaving    – bool (default false); renders the row as done and appends the
 *                collapse class during the completion hold + collapse.
 *
 * Props (TaskAddInput):
 *   onAdd       – (title) => void
 *   placeholder – string
 *   inputRef    – ref forwarded to the inner <input> (for focus-from-elsewhere)
 *   className   – extra classes on the wrapper
 */
import { useEffect, useRef, useState } from "react";
import { PlusLg, Trash3Fill, PinAngleFill, PinFill } from "react-bootstrap-icons";
import { Input } from "./Input";
import { IconButton } from "./IconButton";
import { TaskCheck } from "./TaskCheck";
import { dueLabel } from "../../widgets/tasks/utils";

export function TaskRow({
  task,
  onToggle,
  onEdit,
  onDelete,
  showDelete = true,
  onPin,
  pinned = false,
  pinnedElsewhere = false,
  size = "face",
  leaving = false,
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

  const due = dueLabel(task.due);

  // A leaving row (completion hold + collapse) always reads as done so the
  // snapshot renders struck and filled even though the real task is complete.
  const done = task.completed || leaving;

  return (
    <li
      className={`um-task-row${size === "lg" ? " um-task-row--lg" : ""}${
        leaving ? " um-task-row--leaving" : ""
      }`}
    >
      <TaskCheck checked={done} onChange={() => onToggle(task.id)} />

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

      {due ? (
        <span className={`um-task-row__due w-micro um-task-row__due--${due.tone}`}>{due.text}</span>
      ) : null}

      {/* Pin to countdown: only for tasks with a due date. The pin snapshot
          carries the task's title + due date so the countdown face can render
          it without the Tasks source data. */}
      {onPin && task.due && (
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
    </li>
  );
}

export function TaskAddInput({ onAdd, placeholder = "Add a task", inputRef, className = "" }) {
  const [value, setValue] = useState("");

  const commit = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setValue("");
  };

  return (
    <div className={`um-task-add ${className}`}>
      <Input
        pill
        ref={inputRef}
        wrapperStyle={{ flex: 1, minWidth: 0 }}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) commit();
        }}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <IconButton label="Add task" size="sm" accent onClick={commit}>
        <PlusLg size={14} />
      </IconButton>
    </div>
  );
}
