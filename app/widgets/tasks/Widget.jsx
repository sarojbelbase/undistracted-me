import { useRef, useState, Suspense } from "react";
import { useWidgetSize } from "../WidgetSizeContext";
import { useWholeRows } from "../useWholeRows";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { CheckCircleFill, PlusLg } from '../../icons';
import { BaseWidget } from "../BaseWidget";
import { WidgetHeader } from "../../components/ui/WidgetHeader";
import { IconButton } from "../../components/ui/IconButton";
import { ExpandButton } from "../../components/ui/ExpandButton";
import { EmptyState } from "../../components/ui/EmptyState";
import { Divider } from "../../components/ui/Divider";
import { ScrollFade } from "../../components/ui/ScrollFade";
import { Bones } from "../../components/ui/Bones";
import { TaskRow } from "../../components/ui/TaskRow";
import { NoInternet, OfflineMark } from "../../components/ui/NoInternet";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { TASKS_COPY } from "./copy";
import { useTasks } from "./useTasks";
import { partitionTasks } from "./utils";
import { lazyPanel } from "../lazyPanel";
import { usePinToCountdown } from "../countdown/usePinToCountdown";
import { CountdownPinChooser } from "../countdown/CountdownPinChooser";

const ExpandedPanel = lazyPanel(() => import("./Expanded/ExpandedView"), "ExpandedView");
const ExpandedView = ExpandedPanel.Component;

const AddPanel = lazyPanel(() => import("./AddTask"), "AddTask");
const AddTask = AddPanel.Component;

const COPY = TASKS_COPY.card;

// Completed tasks stay on the face under their own label; cap the tail so a
// long history never bloats the list.
const MAX_DONE_ON_FACE = 10;

/**
 * Tasks widget card: header (icon, title, hover-only expand and add), then
 * pending tasks followed by completed ones, which stay visible. The header
 * plus opens the New task dialog; expand opens the full Google + Local list.
 */
export const Widget = ({ onRemove }) => {
  const { tasks, google, connected, online, loading, failed, updatedAt, add, toggle, edit, remove } = useTasks();
  const [expanded, setExpanded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const { pending, completed } = partitionTasks(tasks);
  const showEmpty = !loading && tasks.length === 0;
  const offline = connected && !online;

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists. Tasks are snapshots
  // ({ type: 'task', id, title, due }), so no task list is needed for labels.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown();

  // Non-default sizes: 1x1 is a glance tile; taller/wider cards show more of
  // the same rows, whole rows only. The 2x2 render path is untouched.
  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 2 && rows === 2;
  const isGlance = cols === 1 && rows === 1;
  const listRef = useRef(null);
  useWholeRows(listRef, !isDefault && !isGlance, [tasks, loading]);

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

  const dialogs = (
    <>
      {expanded && (
        <Suspense fallback={null}>
          <ExpandedView onClose={() => setExpanded(false)} />
        </Suspense>
      )}
      {addOpen && (
        <Suspense fallback={null}>
          <AddTask
            connected={connected}
            defaultSource={connected ? "google" : "local"}
            onAdd={add}
            onClose={() => setAddOpen(false)}
          />
        </Suspense>
      )}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );

  if (isGlance) {
    return (
      <BaseWidget className="flex flex-col overflow-hidden" onRemove={onRemove} cardStyle={{ overflow: "hidden" }}>
        {showEmpty ? (
          <GlanceTile
            icon={<CheckCircleFill size={24} />}
            value=""
            label={COPY.none}
            sub={COPY.addOne}
            ariaLabel={COPY.add}
            onClick={() => setAddOpen(true)}
          />
        ) : (
          <GlanceTile
            value={pending.length}
            label={COPY.left(pending.length)}
            sub={pending[0]?.title ?? COPY.allDone}
            ariaLabel={COPY.open}
            onClick={() => setExpanded(true)}
            onPreload={ExpandedPanel.preload}
          />
        )}
        {dialogs}
      </BaseWidget>
    );
  }

  const nothing = () => {
    if (offline) return <NoInternet fill size="sm" />;
    const words = failed ? TASKS_COPY.failed : EMPTY_STATES.tasks.widget;
    return <EmptyState fill size="sm" icon={<CheckCircleFill size={18} />} title={words.title} text={words.text} />;
  };

  return (
    <BaseWidget className="flex flex-col overflow-hidden" onRemove={onRemove} cardStyle={{ overflow: "hidden" }}>
      <div className="flex flex-col min-h-0 flex-1">
        <WidgetHeader
          className="px-3 pt-2.5 pb-2"
          icon={<CheckCircleFill size={14} />}
          title={TASKS_COPY.name}
          actions={[
            offline && google.length > 0 ? <OfflineMark key="offline" at={updatedAt} /> : null,
            <ExpandButton key="expand" label={COPY.open} onClick={() => setExpanded(true)} preload={ExpandedPanel.preload} />,
            <IconButton key="add" label={COPY.add} size="sm" accent onClick={() => setAddOpen(true)} onPointerEnter={AddPanel.preload} onFocus={AddPanel.preload}>
              <PlusLg size={14} />
            </IconButton>,
          ]}
        />
        <Divider />
        <div className="flex flex-col min-h-0 flex-1 relative">
          {loading && !tasks.length ? <Bones tight label={TASKS_COPY.expanded.loading} /> : showEmpty ? nothing() : (
            <ul ref={listRef} className={`um-task-list flex-1 min-h-0 ${isDefault ? "overflow-y-auto" : "overflow-hidden"}`} role="list">
              {pending.map((t) => (
                <TaskRow key={t.id} {...rowProps(t)} />
              ))}
              {pending.length === 0 && completed.length > 0 && (
                <li className="um-task-all-done w-caption">{COPY.allDone}</li>
              )}
              {completed.length > 0 && (
                <>
                  <li className="um-task-section w-row-meta" aria-hidden="true">
                    <span>{COPY.done}</span>
                    <span>{completed.length}</span>
                  </li>
                  {completed.slice(0, MAX_DONE_ON_FACE).map((t) => (
                    <TaskRow key={t.id} {...rowProps(t)} />
                  ))}
                </>
              )}
            </ul>
          )}
          {isDefault && <ScrollFade />}
        </div>
      </div>
      {dialogs}
    </BaseWidget>
  );
};
