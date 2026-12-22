import { useEffect, useMemo, useRef, useState } from "react";
import { WatcherIcon } from '../../../assets/svg/WatcherIcon';
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { ExpandedShell } from "../../../components/ui/expanded/ExpandedShell";
import { SearchToolbar } from "../../../components/ui/expanded/SearchToolbar";
import { EMPTY_STATES } from "../../../constants/emptyStates";
import { markSeen, removeWatch, toggleWatch } from "../watcherStore";
import { WatchRow } from "../WatchRow";

/**
 * ExpandedView: the full Page Watcher library. A flat searchable list of every
 * watch; clicking a row opens the page in a new tab and clears its change chip.
 */
export const ExpandedView = ({ items, onClose, onAdd, onEdit, settings }) => {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const searchRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 120);
    return () => clearTimeout(timer);
  }, [query]);

  const needle = debouncedQuery.trim().toLowerCase();
  const searching = needle.length > 0;

  const filtered = useMemo(() => {
    if (!needle) return items;
    return items.filter((watch) =>
      `${watch.title || ""} ${watch.url || ""}`.toLowerCase().includes(needle),
    );
  }, [items, needle]);

  const clearSearch = () => {
    setQuery("");
    setDebouncedQuery("");
  };

  const openWatch = (watch) => {
    markSeen(watch.id);
    window.open(watch.url, "_blank", "noopener");
  };

  const countText = searching ? `${filtered.length} results` : `${items.length}`;

  const renderEmpty = () => {
    if (items.length === 0) {
      return (
        <EmptyState
          icon={<WatcherIcon size={22} />}
          title={EMPTY_STATES.watcher.list.title}
          text={EMPTY_STATES.watcher.list.text}
          action={
            <Button variant="primary" size="sm" onClick={onAdd}>
              Watch a page
            </Button>
          }
        />
      );
    }
    return (
      <EmptyState
        title={`No results for “${debouncedQuery}”.`}
        text=""
        action={
          <Button variant="ghost" size="sm" onClick={clearSearch}>
            Clear search
          </Button>
        }
      />
    );
  };

  return (
    <ExpandedShell
      ariaLabel="Page Watcher library"
      icon={<WatcherIcon size={16} />}
      title="Page Watcher"
      count={items.length}
      onClose={onClose}
      searchRef={searchRef}
      settings={settings}
      toolbar={
        <SearchToolbar
          query={query}
          onQueryChange={setQuery}
          onClear={clearSearch}
          onAdd={onAdd}
          title="Page Watcher"
          count={countText}
          placeholder="Search pages"
          addLabel="Watch page"
          searchRef={searchRef}
        />
      }
      bodyClassName="watcher-expanded__body"
    >
      <span className="um-sr-only" role="status">
        {searching ? `${filtered.length} results` : ""}
      </span>
      {filtered.length === 0 ? (
        renderEmpty()
      ) : (
        <div className="watcher-expanded__list" role="list">
          {filtered.map((watch) => (
            <WatchRow
              key={watch.id}
              watch={watch}
              size="lg"
              onClick={() => openWatch(watch)}
              onDelete={() => removeWatch(watch.id)}
              onToggle={() => toggleWatch(watch.id)}
              onEdit={onEdit ? () => onEdit(watch) : undefined}
            />
          ))}
        </div>
      )}
    </ExpandedShell>
  );
};
