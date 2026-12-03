import { useMemo, useRef, useState } from "react";
import { CheckCircleFill, ListCheck, ListNested } from "react-bootstrap-icons";
import { ExpandedShell } from "../../../components/ui/expanded/ExpandedShell";
import { RailItem } from "../../../components/ui/expanded/RailItem";
import { SearchToolbar } from "../../../components/ui/expanded/SearchToolbar";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Button } from "../../../components/ui/Button";
import { GoogleIcon } from "../../../assets/brand/icons";
import { TaskRow, TaskAddInput } from "../../../components/ui/TaskRow";
import { useGoogleAccountStore } from "../../../store/useGoogleAccountStore";
import { useTasks } from "../useTasks";
import { partitionTasks, searchTasks } from "../utils";
import { EMPTY_STATES } from "../../../constants/emptyStates";
import { usePinToCountdown } from "../../countdown/usePinToCountdown";
import { CountdownPinChooser } from "../../countdown/CountdownPinChooser";

/**
 * ExpandedView: the full Tasks list, rendered through the shared ExpandedShell.
 * The rail picks a source (Google / Local); the main pane lists that source's
 * tasks with add / toggle / edit / delete. The Google pane shows a connect
 * affordance until the account is connected.
 */
export function ExpandedView({ onClose }) {
  const { tasks, local, google, connected, loading, add, toggle, edit, remove } = useTasks();
  const connect = useGoogleAccountStore((s) => s.connect);
  const [active, setActive] = useState(() =>
    useGoogleAccountStore.getState().connected ? "google" : "local",
  );
  const [query, setQuery] = useState("");
  const searchRef = useRef(null);
  const addInputRef = useRef(null);

  const totalPending = useMemo(() => partitionTasks(tasks).pending.length, [tasks]);
  const googlePending = useMemo(() => partitionTasks(google).pending.length, [google]);
  const localPending = useMemo(() => partitionTasks(local).pending.length, [local]);

  // Countdown-face pin: same snapshot-based pinning as the Tasks widget face.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown();

  const sourceList = active === "google" ? google : local;
  const searching = query.trim().length > 0;
  const searched = searchTasks(sourceList, query);
  const { pending, completed } = partitionTasks(searching ? searched : sourceList);

  const title = searching ? "Search results" : active === "google" ? "Google tasks" : "Local tasks";
  const countText = searching ? `${searched.length} results` : `${sourceList.length}`;

  const rail = (
    <nav className="pocket-rail" aria-label="Task lists">
      <RailItem
        active={active === "google"}
        onClick={() => setActive("google")}
        icon={<GoogleIcon size={14} />}
        label="Google"
        count={googlePending}
      />
      <RailItem
        active={active === "local"}
        onClick={() => setActive("local")}
        icon={<ListNested size={14} />}
        label="Local"
        count={localPending}
      />
    </nav>
  );

  const renderBody = () => {
    if (active === "google" && !connected) {
      return (
        <EmptyState
          icon={<GoogleIcon size={22} />}
          title={EMPTY_STATES.tasks.googleUnconnected.title}
          text={EMPTY_STATES.tasks.googleUnconnected.text}
          action={
            <Button variant="primary" size="sm" onClick={connect}>
              Connect Google Tasks
            </Button>
          }
        />
      );
    }

    if (active === "google" && loading && google.length === 0) {
      return <div className="um-task-loading w-caption">Loading tasks…</div>;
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
                Clear search
              </Button>
            ) : null
          }
        />
      );
    }

    return (
      <ul className="um-task-list" role="list">
        {pending.map((t) => (
          <TaskRow
            key={t.id}
            task={t}
            size="lg"
            onToggle={() => toggle(t)}
            onEdit={(taskId, title) => edit(t, title)}
            onDelete={() => remove(t)}
            onPin={countdownIds.length > 0 && t.due ? (task) => pin({ type: 'task', id: task.id, title: task.title, due: task.due }) : undefined}
            pinned={isPinned({ type: 'task', id: t.id })}
            pinnedElsewhere={isPinnedElsewhere({ type: 'task', id: t.id })}
          />
        ))}
        {completed.length > 0 && (
          <>
            <li className="um-task-section" aria-hidden="true">
              <span>Completed</span>
              <span>{completed.length}</span>
            </li>
            {completed.map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                size="lg"
                onToggle={() => toggle(t)}
                onEdit={(taskId, title) => edit(t, title)}
                onDelete={() => remove(t)}
                onPin={countdownIds.length > 0 && t.due ? (task) => pin({ type: 'task', id: task.id, title: task.title, due: task.due }) : undefined}
                pinned={isPinned({ type: 'task', id: t.id })}
                pinnedElsewhere={isPinnedElsewhere({ type: 'task', id: t.id })}
              />
            ))}
          </>
        )}
      </ul>
    );
  };

  return (
    <>
      <ExpandedShell
        ariaLabel="Tasks"
        icon={<CheckCircleFill size={16} />}
        title="Tasks"
        count={totalPending}
        onClose={onClose}
        searchRef={searchRef}
        rail={rail}
        toolbar={
          <SearchToolbar
            query={query}
            onQueryChange={setQuery}
            onClear={() => setQuery("")}
            onAdd={() => addInputRef.current?.focus()}
            title={title}
            count={countText}
            placeholder="Search tasks"
            searchRef={searchRef}
            addLabel="Add"
          />
        }
      >
        {renderBody()}
        {active !== "google" || connected ? (
          <TaskAddInput
            className="um-task-expanded-add"
            inputRef={addInputRef}
            placeholder={active === "google" ? "Add a Google task" : "Add a local task"}
            onAdd={(title) => add(title, active)}
          />
        ) : null}
      </ExpandedShell>

      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );
}
