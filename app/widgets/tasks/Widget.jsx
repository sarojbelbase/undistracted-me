import { useRef, useState } from "react";
import { ListCheck, ListUl, PlusLg } from "react-bootstrap-icons";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { WidgetHeader } from "../../components/ui/WidgetHeader";
import { IconButton } from "../../components/ui/IconButton";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Divider } from "../../components/ui/Divider";
import { ScrollFade } from "../../components/ui/ScrollFade";
import { TaskRow, TaskAddInput } from "../../components/ui/TaskRow";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults";
import { useTasks } from "./useTasks";
import { partitionTasks } from "./utils";
import { ExpandedView } from "./Expanded/ExpandedView";
import { usePinToCountdown } from "../countdown/usePinToCountdown";
import { CountdownPinChooser } from "../countdown/CountdownPinChooser";

/**
 * Tasks widget card: header (icon, title, pending count, expand + add), the
 * newest pending tasks as shared TaskRows, and a quick-add field. Tapping
 * expand opens the full Google + Local expanded view.
 */
export const Widget = ({ id, onRemove }) => {
  const [settings] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.tasks);
  const widgetItems = settings.widgetItems ?? WIDGET_SETTINGS_DEFAULTS.tasks.widgetItems;
  const { tasks, connected, loading, add, toggle, edit, remove } = useTasks();
  const [expanded, setExpanded] = useState(false);
  const addInputRef = useRef(null);

  const { pending } = partitionTasks(tasks);
  const total = tasks.length;
  const showEmpty = !loading && total === 0;

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists. Tasks are snapshots
  // ({ type: 'task', id, title, due }), so no task list is needed for labels.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown();

  const focusAdd = () => addInputRef.current?.focus();
  const handleAdd = (title) => add(title, connected ? "google" : "local");

  const header = (
    <WidgetHeader
      className="px-3 pt-2.5 pb-2"
      icon={<ListCheck size={14} />}
      title="Tasks"
      count={pending.length}
      actions={[
        <IconButton key="expand" label="Open tasks" size="sm" onClick={() => setExpanded(true)}>
          <ListUl size={13} />
        </IconButton>,
        <IconButton key="add" label="Add task" size="sm" accent onClick={focusAdd}>
          <PlusLg size={14} />
        </IconButton>,
      ]}
    />
  );

  const empty = (
    <EmptyState
      size="sm"
      icon={<ListCheck size={18} />}
      title={EMPTY_STATES.tasks.widget.title}
      text={EMPTY_STATES.tasks.widget.text}
      action={
        <Button variant="soft" size="sm" onClick={focusAdd}>
          Add a task
        </Button>
      }
    />
  );

  return (
    <BaseWidget className="flex flex-col overflow-hidden" onRemove={onRemove} cardStyle={{ overflow: "hidden" }}>
      <div className="flex flex-col min-h-0 flex-1">
        {header}
        <Divider />
        <div className="flex flex-col min-h-0 flex-1 relative">
          {showEmpty ? (
            empty
          ) : (
            <ul className="um-task-list flex-1 overflow-y-auto min-h-0" role="list">
              {pending.slice(0, widgetItems).map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  onToggle={() => toggle(t)}
                  onEdit={(taskId, title) => edit(t, title)}
                  onDelete={() => remove(t)}
                  onPin={countdownIds.length > 0 && t.due ? (task) => pin({ type: 'task', id: task.id, title: task.title, due: task.due }) : undefined}
                  pinned={isPinned({ type: 'task', id: t.id })}
                  pinnedElsewhere={isPinnedElsewhere({ type: 'task', id: t.id })}
                />
              ))}
              {pending.length === 0 && (
                <li className="um-task-all-done w-caption" aria-hidden="true">
                  All tasks done.
                </li>
              )}
            </ul>
          )}
          <ScrollFade />
        </div>
        <TaskAddInput inputRef={addInputRef} onAdd={handleAdd} />
      </div>

      {expanded && <ExpandedView onClose={() => setExpanded(false)} />}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </BaseWidget>
  );
};
