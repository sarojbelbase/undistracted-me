import { useState } from "react";
import { CheckCircleFill, PlusLg } from '../../icons';
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { WidgetHeader } from "../../components/ui/WidgetHeader";
import { IconButton } from "../../components/ui/IconButton";
import { ExpandButton } from "../../components/ui/ExpandButton";
import { Divider } from "../../components/ui/Divider";
import { TaskRow } from "../../components/ui/TaskRow";
import { useTasks } from "./useTasks";
import { partitionTasks, taskFaceSlots, faceTasks } from "./utils";
import { EmptyFace } from "./EmptyFace";
import "./faces.scss";
import { AddTask } from "./AddTask";
import { ExpandedView } from "./Expanded/ExpandedView";
import { usePinToCountdown } from "../countdown/usePinToCountdown";
import { CountdownPinChooser } from "../countdown/CountdownPinChooser";

/**
 * Tasks widget card: header (icon, title, pending count, hover-only expand and
 * add), then exactly as many whole rows as the size holds: pending first, the
 * completed tail filling any slots left. The header plus opens the New task
 * dialog; expand opens the full Google + Local list.
 */
export const Widget = ({ onRemove }) => {
  const { tasks, connected, loading, add, toggle, edit, remove } = useTasks();
  const [expanded, setExpanded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const { cols, rows } = useWidgetSize();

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
      count={pending.length > 0 ? pending.length : undefined}
      actions={[
        <ExpandButton key="expand" label="Open tasks" onClick={() => setExpanded(true)} />,
        <IconButton key="add" label="Add task" size="sm" accent onClick={() => setAddOpen(true)}>
          <PlusLg size={14} />
        </IconButton>,
      ]}
    />
  );

  const openAdd = () => setAddOpen(true);
  const glance = cols === 1 && rows === 1;
  const strip = !glance && rows === 1;
  const slots = taskFaceSlots(cols, rows);
  const { shown } = faceTasks(pending, completed, slots);

  let face;
  if (showEmpty) {
    // One short line and one action at every size (1x1: glyph and a verb).
    const emptyFace = (
      <EmptyFace
        cols={cols}
        rows={rows}
        icon={<CheckCircleFill size={18} />}
        line="No tasks"
        action="Add task"
        verb="Add"
        onAction={openAdd}
      />
    );
    face = glance || strip ? emptyFace : (
      <>
        {header}
        <Divider />
        {emptyFace}
      </>
    );
  } else if (glance) {
    // 1x1: pending count and the next task's title.
    face = (
      <GlanceTile
        value={pending.length}
        label={pending.length === 0 ? 'all done' : pending.length === 1 ? 'task' : 'tasks'}
        sub={pending[0]?.title}
        onClick={() => setExpanded(true)}
        ariaLabel="Open tasks"
      />
    );
  } else if (strip) {
    // 2x1: the next task with its checkbox, checkable in place.
    face = pending[0] ? (
      <div className="flex flex-col justify-center flex-1 min-h-0">
        <ul className="um-task-list mw-tasks mw-tasks--strip" role="list">
          <TaskRow {...rowProps(pending[0])} />
        </ul>
        {pending.length > 1 && (
          <button type="button" className="mw-more" onClick={() => setExpanded(true)} onMouseDown={(e) => e.stopPropagation()}>
            +{pending.length - 1} more
          </button>
        )}
      </div>
    ) : (
      <GlanceTile row value="0" label="tasks" sub="All done" onClick={() => setExpanded(true)} ariaLabel="Open tasks" />
    );
  } else {
    face = (
      <>
        {header}
        <Divider />
        <ul className="um-task-list mw-tasks mw-rows" role="list">
          {shown.map((t) => (
            <TaskRow key={t.id} {...rowProps(t)} />
          ))}
        </ul>
      </>
    );
  }

  return (
    <BaseWidget className="flex flex-col overflow-hidden" onRemove={onRemove} cardStyle={{ overflow: "hidden" }}>
      <div className="flex flex-col min-h-0 flex-1">{face}</div>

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
