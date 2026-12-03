import { useEffect, useRef, useState } from "react";
import { CheckCircleFill, PlusCircleFill, PlusLg } from "react-bootstrap-icons";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { WidgetHeader } from "../../components/ui/WidgetHeader";
import { IconButton } from "../../components/ui/IconButton";
import { EmptyState } from "../../components/ui/EmptyState";
import { Divider } from "../../components/ui/Divider";
import { ScrollFade } from "../../components/ui/ScrollFade";
import { snackbar, SnackbarHost } from "../../components/ui/Snackbar";
import { TaskRow } from "../../components/ui/TaskRow";
import { ExpandFillIcon } from "../../assets/svg/ExpandFillIcon";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults";
import { useTasks } from "./useTasks";
import { partitionTasks } from "./utils";
import { ExpandedView } from "./Expanded/ExpandedView";
import { usePinToCountdown } from "../countdown/usePinToCountdown";
import { CountdownPinChooser } from "../countdown/CountdownPinChooser";

/**
 * TaskAddRow: the compact add affordance on the Tasks card face. Collapsed, it
 * is a plain row; open, it becomes an inline input. Enter commits and keeps the
 * row open for the next task, Escape or an empty blur closes it.
 */
const TaskAddRow = ({ open, onOpenChange, onAdd, placeholder = "Add task" }) => {
  const [value, setValue] = useState("");
  const inputRef = useRef(null);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const commit = () => {
    const title = value.trim();
    if (!title) return;
    onAdd(title);
    setValue(""); // stay open for the next task
  };

  if (!open) {
    return (
      <button type="button" className="um-task-addrow" onClick={() => onOpenChange(true)}>
        <PlusCircleFill size={14} aria-hidden="true" />
        <span className="w-row-title">{placeholder}</span>
      </button>
    );
  }
  return (
    <div className="um-task-addrow um-task-addrow--open">
      <PlusCircleFill size={14} aria-hidden="true" />
      <input
        ref={inputRef}
        className="um-task-addrow__input w-row-title"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          if (!value.trim()) onOpenChange(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) commit();
          if (e.key === "Escape") {
            setValue("");
            onOpenChange(false);
          }
        }}
      />
    </div>
  );
};

/**
 * Tasks widget card: header (icon, title, pending count, expand + add), the
 * newest pending tasks as shared TaskRows, then an inline add row. Tapping
 * expand opens the full Google + Local expanded view.
 */
export const Widget = ({ id, onRemove }) => {
  const [settings] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.tasks);
  const widgetItems = settings.widgetItems ?? WIDGET_SETTINGS_DEFAULTS.tasks.widgetItems;
  const { tasks, connected, loading, add, toggle, edit, remove } = useTasks();
  const [expanded, setExpanded] = useState(false);
  const [adding, setAdding] = useState(false);
  // Completion feedback: a map of tasks that were just ticked, held so their
  // row stays visible, filled and struck during the hold + collapse. Each
  // entry is { task, collapsing } and is removed after the collapse finishes.
  const [leaving, setLeaving] = useState({});
  const leavingTimers = useRef({});

  const { pending } = partitionTasks(tasks);
  const total = tasks.length;
  const showEmpty = !loading && total === 0;

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists. Tasks are snapshots
  // ({ type: 'task', id, title, due }), so no task list is needed for labels.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown();

  const handleAdd = (title) => add(title, connected ? "google" : "local");

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Clear any pending hold/collapse timers on unmount.
  useEffect(() => {
    const timers = leavingTimers.current;
    return () => {
      for (const key of Object.keys(timers)) clearTimeout(timers[key]);
    };
  }, []);

  // Stop a leaving row's hold/collapse early and drop it from the map.
  const cancelLeaving = (id) => {
    const holdId = leavingTimers.current[`${id}:hold`];
    const collapseId = leavingTimers.current[id];
    if (holdId) clearTimeout(holdId);
    if (collapseId) clearTimeout(collapseId);
    delete leavingTimers.current[`${id}:hold`];
    delete leavingTimers.current[id];
    setLeaving((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  // Tick a task, then hold its row for 600ms, collapse it over 240ms and
  // offer an Undo snackbar. Reduced motion skips the hold and collapse.
  const handleToggle = (t) => {
    toggle(t); // one toggle; data stays truthful immediately

    const snapshot = { ...t }; // original pending task (completed: false)
    const undo = () => {
      // Restore. For Google tasks `toggle` computes `done = !completed` from
      // the passed object, so pass the post-toggle state (completed: true) to
      // flip it back to false. Local tasks ignore `completed` and flip by id,
      // so the same call is correct for both.
      toggle({ ...snapshot, completed: !snapshot.completed });
      cancelLeaving(snapshot.id);
    };

    if (prefersReducedMotion()) {
      snackbar("Task completed", { action: "Undo", onAction: undo, duration: 4000 });
      return;
    }

    setLeaving((prev) => ({ ...prev, [snapshot.id]: { task: snapshot, collapsing: false } }));

    const holdId = setTimeout(() => {
      setLeaving((prev) =>
        prev[snapshot.id]
          ? { ...prev, [snapshot.id]: { ...prev[snapshot.id], collapsing: true } }
          : prev,
      );
      const collapseId = setTimeout(() => {
        setLeaving((prev) => {
          if (!prev[snapshot.id]) return prev;
          const next = { ...prev };
          delete next[snapshot.id];
          return next;
        });
        delete leavingTimers.current[snapshot.id];
      }, 240);
      leavingTimers.current[snapshot.id] = collapseId;
    }, 600);
    leavingTimers.current[`${snapshot.id}:hold`] = holdId;

    snackbar("Task completed", { action: "Undo", onAction: undo, duration: 4000 });
  };

  const header = (
    <WidgetHeader
      className="px-3 pt-2.5 pb-2"
      icon={<CheckCircleFill size={14} />}
      title="Tasks"
      count={pending.length}
      actions={[
        <IconButton key="expand" label="Open tasks" size="sm" onClick={() => setExpanded(true)}>
          <ExpandFillIcon size={13} />
        </IconButton>,
        <IconButton key="add" label="Add task" size="sm" accent onClick={() => setAdding(true)}>
          <PlusLg size={14} />
        </IconButton>,
      ]}
    />
  );

  const addRow = <TaskAddRow open={adding} onOpenChange={setAdding} onAdd={handleAdd} />;

  const empty = (
    <EmptyState
      size="sm"
      icon={<CheckCircleFill size={18} />}
      title={EMPTY_STATES.tasks.widget.title}
      text={EMPTY_STATES.tasks.widget.text}
    />
  );

  return (
    <BaseWidget className="flex flex-col overflow-hidden" onRemove={onRemove} cardStyle={{ overflow: "hidden" }}>
      <div className="flex flex-col min-h-0 flex-1">
        {header}
        <Divider />
        <div className="flex flex-col min-h-0 flex-1 relative">
          {showEmpty ? (
            <div className="flex flex-col min-h-0 flex-1">
              <div className="flex flex-1 items-center justify-center min-h-0">{empty}</div>
              {addRow}
            </div>
          ) : (
            <ul className="um-task-list flex-1 overflow-y-auto min-h-0" role="list">
              {pending.slice(0, widgetItems).map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  onToggle={() => handleToggle(t)}
                  onEdit={(taskId, title) => edit(t, title)}
                  onDelete={() => remove(t)}
                  onPin={countdownIds.length > 0 && t.due ? (task) => pin({ type: 'task', id: task.id, title: task.title, due: task.due }) : undefined}
                  pinned={isPinned({ type: 'task', id: t.id })}
                  pinnedElsewhere={isPinnedElsewhere({ type: 'task', id: t.id })}
                />
              ))}
              {Object.values(leaving)
                .slice(0, widgetItems)
                .map(({ task, collapsing }) => (
                  <TaskRow
                    key={task.id}
                    task={{ ...task, completed: true }}
                    leaving={collapsing}
                    onToggle={() => {}}
                    onEdit={() => {}}
                    onDelete={() => {}}
                    showDelete={false}
                  />
                ))}
              {pending.length === 0 && Object.keys(leaving).length === 0 && (
                <li className="um-task-all-done">
                  <EmptyState size="sm" icon={<CheckCircleFill size={18} />} title="All tasks done." />
                </li>
              )}
              <li className="um-task-addrow-item">{addRow}</li>
            </ul>
          )}
          <ScrollFade />
        </div>
      </div>

      {expanded && <ExpandedView onClose={() => setExpanded(false)} />}
      {chooser && <CountdownPinChooser chooser={chooser} />}
      <SnackbarHost />
    </BaseWidget>
  );
};
