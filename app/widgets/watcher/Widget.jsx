import { useEffect, useMemo, useState, Suspense } from "react";
import { useWidgetSize } from "../WidgetSizeContext";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { PlusLg } from '../../icons';
import { WatcherIcon } from '../../assets/svg/WatcherIcon';
import { BaseWidget } from "../BaseWidget";
import { WidgetHeader } from "../../components/ui/WidgetHeader";
import { IconButton } from "../../components/ui/IconButton";
import { ExpandButton } from "../../components/ui/ExpandButton";
import { Divider } from "../../components/ui/Divider";
import { EmptyState } from "../../components/ui/EmptyState";
import { ScrollFade } from "../../components/ui/ScrollFade";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { useWatcher } from "./useWatcher";
import { removeWatch, toggleWatch, whenHydrated } from "./watcherStore";
import { WATCHER_KEYS } from "./constants";
import { inExtension } from "./checkNow";
import { WATCHER_COPY } from "./copy";
import { describeWatch, unread } from "./describe";
import { WatchRow } from "./WatchRow";
import { lazyPanel } from "../lazyPanel";

const ExpandedPanel = lazyPanel(() => import("./Expanded/ExpandedView"), "ExpandedView");
const ExpandedView = ExpandedPanel.Component;

const AddPanel = lazyPanel(() => import("./AddDialog"), "AddDialog");
const AddDialog = AddPanel.Component;

const COPY = WATCHER_COPY.card;
const TILE = WATCHER_COPY.tile;

/** Longer than this, a change does not fit a tile and only says that there is one. */
const TILE_CHARS = 32;

/** The one tile of a 1x1 card: the last change nobody has read, in words. */
function Tile({ items, onOpen }) {
  const tile = { ariaLabel: COPY.open, onClick: onOpen, onPreload: ExpandedPanel.preload };
  const shown = unread(items)[0] ?? (items.length === 1 ? items[0] : null);
  if (!shown) return <GlanceTile {...tile} value={items.length} label={TILE.same(items.length)} sub={TILE.quiet} />;
  const { name, now, was, isNew } = describeWatch(shown);
  if (now.length > TILE_CHARS) return <GlanceTile {...tile} phrase value={name} label={isNew ? TILE.fresh : now} />;
  return <GlanceTile {...tile} phrase value={now} label={name} sub={was?.length > TILE_CHARS ? undefined : was} />;
}

/**
 * Widget: Page Watcher's card. Each row says what is watched, what it is now and
 * what it was. A row opens the full list with that page open in it.
 */
export const Widget = ({ onRemove }) => {
  const { items, hydrated } = useWatcher();
  const [expanded, setExpanded] = useState(null); // null, or { id } of the row to open
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null);

  // Consume a one-shot draft staged by the context menu or by picking a part on
  // the page: open the dialog pre-filled, then clear it.
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.local) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await chrome.storage.local.get(WATCHER_KEYS.draft);
        if (cancelled) return;
        const { editing: watchId, ...d } = res?.[WATCHER_KEYS.draft] ?? {};
        if (d.url) {
          if (watchId) {
            const { items: all } = await whenHydrated();
            if (cancelled) return;
            setEditing(all.find((w) => w.id === watchId) ?? null);
          }
          setDraft(d);
          setAddOpen(true);
          chrome.storage.local.remove(WATCHER_KEYS.draft).catch(() => {});
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const closeAdd = () => {
    setAddOpen(false);
    setDraft(null);
    setEditing(null);
  };

  const { cols, rows } = useWidgetSize();
  const isGlance = cols === 1 && rows === 1;

  // What is new comes first.
  const shown = useMemo(() => {
    const fresh = unread(items);
    return [...fresh, ...items.filter((w) => !fresh.includes(w))];
  }, [items]);

  const add = () => setAddOpen(true);
  const edit = (watch) => {
    setEditing(watch);
    setAddOpen(true);
  };

  const dialogs = (
    <>
      {expanded && (
        <Suspense fallback={null}>
          <ExpandedView items={items} openId={expanded.id} onClose={() => setExpanded(null)} onAdd={add} onEdit={edit} />
        </Suspense>
      )}
      {addOpen && (
        <Suspense fallback={null}>
          <AddDialog onClose={closeAdd} initialDraft={draft} editing={editing} />
        </Suspense>
      )}
    </>
  );

  // The website and phones cannot look at other pages. The card still comes along
  // when the layout syncs, so it says why it is quiet.
  if (hydrated && items.length === 0 && !inExtension()) {
    return (
      <BaseWidget className="flex flex-col justify-center overflow-hidden" onRemove={onRemove}>
        <EmptyState
          fill
          size="sm"
          icon={<WatcherIcon size={18} />}
          title={EMPTY_STATES.watcher.elsewhere.title}
          text={isGlance ? undefined : EMPTY_STATES.watcher.elsewhere.text}
        />
      </BaseWidget>
    );
  }

  if (isGlance) {
    return (
      <BaseWidget className="flex flex-col overflow-hidden" onRemove={onRemove}>
        {hydrated && items.length === 0 ? (
          <GlanceTile icon={<WatcherIcon size={24} />} value="" label={COPY.none} sub={COPY.addOne} ariaLabel={COPY.add} onClick={add} onPreload={AddPanel.preload} />
        ) : hydrated ? <Tile items={items} onOpen={() => setExpanded({ id: null })} /> : null}
        {dialogs}
      </BaseWidget>
    );
  }

  return (
    <BaseWidget className="flex flex-col overflow-hidden" onRemove={onRemove}>
      <WidgetHeader
        className="px-3 pt-2.5 pb-2"
        icon={<WatcherIcon size={15} />}
        title={WATCHER_COPY.name}
        actions={[
          <ExpandButton key="open" label={COPY.open} onClick={() => setExpanded({ id: null })} preload={ExpandedPanel.preload} />,
          <IconButton key="add" label={COPY.add} size="sm" accent onClick={add} onPointerEnter={AddPanel.preload} onFocus={AddPanel.preload}>
            <PlusLg size={14} />
          </IconButton>,
        ]}
      />
      <Divider />
      <div className="flex flex-col min-h-0 flex-1 relative">
        {hydrated && items.length === 0 ? (
          <EmptyState
            fill
            size="sm"
            icon={<WatcherIcon size={18} />}
            title={EMPTY_STATES.watcher.widget.title}
            text={EMPTY_STATES.watcher.widget.text}
          />
        ) : (
          <ul className="wt-list flex-1 min-h-0 overflow-y-auto">
            {shown.map((watch) => (
              <WatchRow
                key={watch.id}
                watch={watch}
                onOpen={() => setExpanded({ id: watch.id })}
                onToggle={() => toggleWatch(watch.id)}
                onEdit={() => edit(watch)}
                onDelete={() => removeWatch(watch.id)}
              />
            ))}
          </ul>
        )}
        <ScrollFade />
      </div>
      {dialogs}
    </BaseWidget>
  );
};
