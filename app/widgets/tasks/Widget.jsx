import { useState } from "react";
import { CheckCircleFill, PlusLg } from '../../icons';
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { WidgetHeader } from "../../components/ui/WidgetHeader";
import { IconButton } from "../../components/ui/IconButton";
import { ExpandButton } from "../../components/ui/ExpandButton";
import { EmptyState } from "../../components/ui/EmptyState";
import { Divider } from "../../components/ui/Divider";
import { ScrollFade } from "../../components/ui/ScrollFade";
import { TaskRow } from "../../components/ui/TaskRow";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { useTasks } from "./useTasks";
import { partitionTasks } from "./utils";
import { AddTask } from "./AddTask";
import { ExpandedView } from "./Expanded/ExpandedView";
import { usePinToCountdown } from "../countdown/usePinToCountdown";
import { CountdownPinChooser } from "../countdown/CountdownPinChooser";

// Completed tasks stay on the face under their own label; cap the tail so a
// long history never bloats the list.
const MAX_DONE_ON_FACE = 10;

/**
 * Tasks widget card: header (icon, title, hover-only expand and add), then
 * pending tasks followed by completed ones, which stay visible. The header
 * plus opens the New task dialog; expand opens the full Google + Local list.
 */
export const Widget = ({ onRemove }) => {
  const { tasks, connected, loading, add, toggle, edit, remove } = useTasks();
  const [expanded, setExpanded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const { tier } = useWidgetSize();

  const { pending, completed } = partitionTasks(tasks);
  const showEmpty = !loading && tasks.length === 0;

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists. Tasks are snapshots
  // ({ type: 'task', id, title, due }), so no task list is needed for labels.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown();

  const rowProps = (t) => ({
    task: t,
    onToggle: () => toggle(t),
    onEdit: (taskId, title) => edit(t, title),
    onDelete: () => remove(t),
    onPin: countdownIds.length > 0 && t.due
      ? (task) => pin({ type: 'task', id: task.id, title: task.title, due: task.due })
      : undefined,
    pinned: isPinned({ type: 'task', id: t.id }),
    pinnedElsewhere: isPinnedElsewhere({ type: 'task', id: t.id }),
  });

  const header = (
    <WidgetHeader
      className="px-3 pt-2.5 pb-2"
      icon={<CheckCircleFill size={14} />}
      title="Tasks"
      actions={[
        <ExpandButton key="expand" label="Open tasks" onClick={() => setExpanded(true)} />,
        <IconButton key="add" label="Add task" size="sm" accent onClick={() => setAddOpen(true)}>
          <PlusLg size={14} />
        </IconButton>,
      ]}
    />
  );

  // 1x1: pending count. 2x1 / 1x2: the next task, checkable in place.
  let compactFace = null;
  if (tier === 'xs') {
    compactFace = (
      <GlanceTile
        value={pending.length}
        label={pending.length === 1 ? 'task' : 'tasks'}
        sub={pending[0]?.title}
        onClick={() => setExpanded(true)}
        ariaLabel="Open tasks"
      />
    );
  } else if (tier === 's') {
    compactFace = pending[0] ? (
      <div className="flex flex-col justify-center flex-1 min-h-0">
        <ul className="um-task-list" role="list">
          <TaskRow {...rowProps(pending[0])} />
        </ul>
        {pending.length > 1 && (
          <p className="w-caption px-3">+{pending.length - 1} more</p>
        )}
      </div>
    ) : (
      <GlanceTile row value="0" label="tasks" sub={showEmpty ? 'Nothing yet' : 'All done'} onClick={() => setExpanded(true)} ariaLabel="Open tasks" />
    );
  }

  return (
    <BaseWidget className="flex flex-col overflow-hidden" onRemove={onRemove} cardStyle={{ overflow: "hidden" }}>
      {compactFace}
      {!compactFace && (
      <div className="flex flex-col min-h-0 flex-1">
        {header}
        <Divider />
        <div className="flex flex-col min-h-0 flex-1 relative">
          {showEmpty ? (
            <EmptyState
              fill
              size="sm"
              icon={<CheckCircleFill size={18} />}
              title={EMPTY_STATES.tasks.widget.title}
              text={EMPTY_STATES.tasks.widget.text}
            />
          ) : (
            <ul className="um-task-list flex-1 overflow-y-auto min-h-0" role="list">
              {pending.map((t) => (
                <TaskRow key={t.id} {...rowProps(t)} />
              ))}
              {pending.length === 0 && completed.length > 0 && (
                <li className="um-task-all-done w-caption">All done.</li>
              )}
              {completed.length > 0 && (
                <>
                  <li className="um-task-section" aria-hidden="true">
                    <span>Completed</span>
                    <span>{completed.length}</span>
                  </li>
                  {completed.slice(0, MAX_DONE_ON_FACE).map((t) => (
                    <TaskRow key={t.id} {...rowProps(t)} />
                  ))}
                </>
              )}
            </ul>
          )}
          <ScrollFade />
        </div>
      </div>
      )}

      {expanded && <ExpandedView onClose={() => setExpanded(false)} />}
      {addOpen && (
        <AddTask
          connected={connected}
          defaultSource={connected ? "google" : "local"}
          onAdd={add}
          onClose={() => setAddOpen(false)}
        />
      )}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </BaseWidget>
  );
};
