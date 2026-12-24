import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { PocketIcon } from "../../../assets/svg/PocketIcon";
import { usePocket } from "../usePocket";
import { updatePrefs } from "../pocketStore";
import { filterItems, totalCount } from "../selectors";
import { searchItems } from "../utils";
import { KIND_META, PAGE_SIZE, GROUP_BY_OPTIONS } from "../constants";
import { POCKET_COPY } from "../copy";
import { EMPTY_STATES, nextStep } from "../../../constants/emptyStates";
import { SkeletonRows } from "../Skeleton";
import { Rail } from "./Rail";
import { GroupedList } from "./GroupedList";
import { ExpandedShell } from "../../../components/ui/expanded/ExpandedShell";
import { SearchToolbar } from "../../../components/ui/expanded/SearchToolbar";

const { card: CARD, list: COPY } = POCKET_COPY;

/**
 * ExpandedView: the full Pocket library, rendered through the shared
 * ExpandedShell. Owns the filter, search query, pagination and website
 * collapse state; composes Pocket's Rail + the shared SearchToolbar +
 * Pocket's GroupedList.
 */
export function ExpandedView({ onClose, onOpenSettings, onAdd }) {
  const { items, folders, meta, hydrated } = usePocket();
  const prefs = meta?.prefs || {};
  const [filter, setFilter] = useState(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [collapsedHosts, setCollapsedHosts] = useState(() => new Set());
  const searchRef = useRef(null);

  // Debounce search (120 ms).
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 120);
    return () => clearTimeout(t);
  }, [query]);

  const base = useMemo(() => filterItems(items, filter), [items, filter]);
  const searching = debouncedQuery.trim().length > 0;
  // `filterItems` already returns newest-first; `searchItems` preserves store
  // order, so sort the searched subset inside this memo. Memoizing here stops a
  // repeated O(n log n) search on every render (e.g. "Load more" pagination
  // clicks that don't change the query).
  const searched = useMemo(
    () => (searching
      ? searchItems(items, folders, debouncedQuery).sort((a, b) => b.updatedAt - a.updatedAt)
      : null),
    [searching, items, folders, debouncedQuery],
  );
  const list = searched ?? base;

  const total = totalCount(items);
  const paged = list.slice(0, visible);
  const hasMore = list.length > visible;

  const title = searching
    ? COPY.results
    : filter == null
      ? COPY.all
      : filter.type === "kind"
        ? KIND_META[filter.value].label
        : folders.find((f) => f.id === filter.value)?.name || COPY.folder;
  const countText = searching ? COPY.found(list.length) : `${list.length}`;

  const pickFilter = (f) => {
    setFilter(f);
    setVisible(PAGE_SIZE);
  };
  const clearSearch = () => {
    setQuery("");
    setDebouncedQuery("");
  };

  const renderEmpty = () => {
    if (searching) {
      return (
        <EmptyState
          title={COPY.noResults.title}
          text={COPY.noResults.text}
          action={
            <Button variant="ghost" size="sm" onClick={clearSearch}>
              {COPY.noResults.clear}
            </Button>
          }
        />
      );
    }
    const copy = filter == null ? EMPTY_STATES.pocket.all : filter.type === "kind" ? EMPTY_STATES.pocket[filter.value] : null;
    if (filter?.type === "folder") {
      return <EmptyState icon={<PocketIcon size={22} />} title={COPY.emptyFolder.title} text={COPY.emptyFolder.text} />;
    }
    return (
      <EmptyState
        icon={<PocketIcon size={22} />}
        title={(copy ?? EMPTY_STATES.pocket.all).title}
        text={nextStep(copy ?? EMPTY_STATES.pocket.all)}
        action={
          filter == null ? (
            <Button variant="primary" size="sm" onClick={onAdd}>
              {CARD.add}
            </Button>
          ) : null
        }
      />
    );
  };

  return (
    <ExpandedShell
      ariaLabel={POCKET_COPY.name}
      icon={<PocketIcon size={16} />}
      title={POCKET_COPY.name}
      count={total}
      onClose={onClose}
      searchRef={searchRef}
      rail={<Rail filter={filter} onPick={pickFilter} />}
      libraryLabel="Folders"
      settings={{ open: onOpenSettings }}
      toolbar={
        <SearchToolbar
          query={query}
          onQueryChange={setQuery}
          onClear={clearSearch}
          onAdd={onAdd}
          title={title}
          count={countText}
          placeholder={COPY.search}
          searchRef={searchRef}
          trailing={
            <SegmentedControl
              inline
              size="sm"
              variant="subtle"
              ariaLabel={COPY.group}
              options={GROUP_BY_OPTIONS}
              value={prefs.groupBy || "date"}
              onChange={(v) => updatePrefs({ groupBy: v })}
            />
          }
        />
      }
      bodyClassName={prefs.density === "compact" ? "pocket-expanded__body--compact" : ""}
    >
      <span className="um-sr-only" role="status">
        {searching ? countText : ""}
      </span>
      {!hydrated ? (
        <SkeletonRows count={8} />
      ) : paged.length === 0 ? (
        renderEmpty()
      ) : (
        <>
          <GroupedList
            items={paged}
            groupBy={prefs.groupBy || "date"}
            searching={searching}
            previewLength={prefs.previewLength || "medium"}
            wrapCode={!!prefs.wrapCode}
            collapsedHosts={collapsedHosts}
            onToggleHost={(h) =>
              setCollapsedHosts((prev) => {
                const n = new Set(prev);
                if (n.has(h)) n.delete(h);
                else n.add(h);
                return n;
              })
            }
          />
          {hasMore && (
            <div className="pocket-load-more">
              <Button variant="ghost" size="sm" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                {COPY.more}
              </Button>
            </div>
          )}
        </>
      )}
    </ExpandedShell>
  );
}
