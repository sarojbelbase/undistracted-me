import { useMemo, useRef, useState } from "react";
import { ArrowClockwise, CheckCircleFill, ListCheck, ListNested } from '../../../icons';
import { ExpandedShell } from "../../../components/ui/expanded/ExpandedShell";
import { RailItem } from "../../../components/ui/expanded/RailItem";
import { SearchToolbar } from "../../../components/ui/expanded/SearchToolbar";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Button } from "../../../components/ui/Button";
import { IconButton } from "../../../components/ui/IconButton";
import { NoInternet, OfflineMark } from "../../../components/ui/NoInternet";
import { GoogleIcon } from "../../../assets/brand/icons";
import { TaskRow } from "../../../components/ui/TaskRow";
import { useGoogleAccountStore } from "../../../store/useGoogleAccountStore";
import { useTasks } from "../useTasks";
import { partitionTasks, searchTasks } from "../utils";
import { EMPTY_STATES } from "../../../constants/emptyStates";
import { useAgeLabel } from "../../../hooks/useAgeLabel";
import { BUTTONS } from "../../../constants/copy";
import { TASKS_COPY } from "../copy";
import { usePinToCountdown } from "../../countdown/usePinToCountdown";
import { CountdownPinChooser } from "../../countdown/CountdownPinChooser";
import { AddTask } from "../AddTask";

const COPY = TASKS_COPY.expanded;

/**
 * ExpandedView: the full Tasks list, rendered through the shared ExpandedShell.
 * The rail picks a source (Google / Local); the main pane lists that source's
 * tasks with toggle / edit / delete and a detail line per row. Adding and
 * editing details go through the shared task dialog. The Google pane shows a connect
 * affordance until the account is connected.
 */
export function ExpandedView({ onClose }) {
  const {
    tasks, local, google, connected, online, loading, refreshing, failed, updatedAt,
    add, toggle, edit, update, remove, reload,
  } = useTasks();
  const age = useAgeLabel(updatedAt);
  const connect = useGoogleAccountStore((s) => s.connect);
  const [active, setActive] = useState(() =>
    useGoogleAccountStore.getState().connected ? "google" : "local",
  );
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const searchRef = useRef(null);

  const totalPending = useMemo(() => partitionTasks(tasks).pending.length, [tasks]);
  const googlePending = useMemo(() => partitionTasks(google).pending.length, [google]);
  const localPending = useMemo(() => partitionTasks(local).pending.length, [local]);

  // Countdown-face pin: same snapshot-based pinning as the Tasks widget face.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown();

  const sourceList = active === "google" ? google : local;
  const searching = query.trim().length > 0;
  const searched = searchTasks(sourceList, query);
  const { pending, completed } = partitionTasks(searching ? searched : sourceList);

  const title = searching ? COPY.results : COPY[active];
  const countText = searching ? COPY.found(searched.length) : `${sourceList.length}`;

  const rail = (
    <nav className="pocket-rail" aria-label={TASKS_COPY.lists.nav}>
      <RailItem
        active={active === "google"}
        onClick={() => setActive("google")}
        icon={<GoogleIcon size={14} />}
        label={TASKS_COPY.lists.google}
        count={googlePending}
      />
      <RailItem
        active={active === "local"}
        onClick={() => setActive("local")}
        icon={<ListNested size={14} />}
        label={TASKS_COPY.lists.local}
        count={localPending}
      />
    </nav>
  );

  const rowProps = (t) => ({
    task: t,
    onToggle: () => toggle(t),
    onEdit: (taskId, title) => edit(t, title),
    onDelete: () => remove(t),
    onEditDetails: () => setEditingTask(t),
    onPin: countdownIds.length > 0 && t.due
      ? (task) => pin({ type: 'task', id: task.id, title: task.title, due: task.due })
      : undefined,
    pinned: isPinned({ type: 'task', id: t.id }),
    pinnedElsewhere: isPinnedElsewhere({ type: 'task', id: t.id }),
  });

  const renderBody = () => {
    if (active === "google" && !connected) {
      return (
        <EmptyState
          icon={<GoogleIcon size={22} />}
          title={EMPTY_STATES.tasks.googleUnconnected.title}
          text={EMPTY_STATES.tasks.googleUnconnected.text}
          action={
            <Button variant="primary" size="sm" onClick={connect}>
              {COPY.connect}
            </Button>
          }
        />
      );
    }

    if (active === "google" && google.length === 0) {
      if (!online) return <NoInternet onRetry={reload} />;
      if (loading) return <TaskBones />;
      if (failed) {
        return (
          <EmptyState
            icon={<GoogleIcon size={22} />}
            title={TASKS_COPY.failed.title}
            text={TASKS_COPY.failed.text}
            action={<Button variant="soft" size="sm" onClick={reload}>{TASKS_COPY.failed.retry}</Button>}
          />
        );
      }
    }

    if (pending.length === 0 && completed.length === 0) {
      const copy = searching
        ? EMPTY_STATES.tasks.search
        : active === "google"
          ? EMPTY_STATES.tasks.google
          : EMPTY_STATES.tasks.local;
      return (
        <EmptyState
          icon={<ListCheck size={22} />}
          title={copy.title}
          text={copy.text}
          action={
            searching ? (
              <Button variant="ghost" size="sm" onClick={() => setQuery("")}>
                {COPY.clear}
              </Button>
            ) : null
          }
        />
      );
    }

    return (
      <ul className="um-task-list" role="list">
        {pending.map((t) => (
          <TaskRow key={t.id} size="lg" {...rowProps(t)} />
        ))}
        {completed.length > 0 && (
          <>
            <li className="um-task-section w-row-meta" aria-hidden="true">
              <span>{TASKS_COPY.card.done}</span>
              <span>{completed.length}</span>
            </li>
            {completed.map((t) => (
              <TaskRow key={t.id} size="lg" {...rowProps(t)} />
            ))}
          </>
        )}
      </ul>
    );
  };

  // How old the Google list is, and a way to ask for a newer one.
  const freshness = active === "google" && updatedAt ? (
    <span className="um-task-fresh">
      {online ? (
        <>
          {age ? <span className="w-row-meta">{COPY.updated(age)}</span> : null}
          <IconButton size="sm" label={COPY.refresh} onClick={reload} disabled={refreshing}>
            <ArrowClockwise size={12} />
          </IconButton>
        </>
      ) : <OfflineMark at={updatedAt} />}
    </span>
  ) : null;

  return (
    <>
      <ExpandedShell
        ariaLabel={TASKS_COPY.name}
        icon={<CheckCircleFill size={16} />}
        title={TASKS_COPY.name}
        count={totalPending}
        onClose={onClose}
        searchRef={searchRef}
        rail={rail}
        libraryLabel="Lists"
        toolbar={
          <SearchToolbar
            query={query}
            onQueryChange={setQuery}
            onClear={() => setQuery("")}
            onAdd={() => setAddOpen(true)}
            title={title}
            count={countText}
            placeholder={COPY.search}
            searchRef={searchRef}
            addLabel={BUTTONS.add}
            trailing={freshness}
          />
        }
      >
        {renderBody()}
      </ExpandedShell>

      {addOpen && (
        <AddTask
          connected={connected}
          defaultSource={active}
          onAdd={add}
          onClose={() => setAddOpen(false)}
        />
      )}
      {editingTask && (
        <AddTask
          connected={connected}
          initial={editingTask}
          onSave={(patch) => update(editingTask, patch)}
          onClose={() => setEditingTask(null)}
        />
      )}

      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );
}

/** The shape of the list while the first one is on its way. */
const TaskBones = () => (
  <div className="um-task-bones" role="status" aria-label={COPY.loading}>
    {[62, 44, 71, 38, 55].map((width) => <span key={width} style={{ width: `${width}%` }} />)}
  </div>
);
