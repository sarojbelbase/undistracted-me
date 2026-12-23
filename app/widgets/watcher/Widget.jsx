import { useEffect, useRef, useState, Suspense } from "react";
import { useWidgetSize } from "../WidgetSizeContext";
import { useWholeRows } from "../useWholeRows";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { CaretRightFill, PlusLg } from '../../icons';
import { WatcherIcon } from '../../assets/svg/WatcherIcon';
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { WidgetHeader } from "../../components/ui/WidgetHeader";
import { IconButton } from "../../components/ui/IconButton";
import { ExpandButton } from "../../components/ui/ExpandButton";
import { Divider } from "../../components/ui/Divider";
import { EmptyState } from "../../components/ui/EmptyState";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { useWatcher } from "./useWatcher";
import { removeWatch, toggleWatch } from "./watcherStore";
import { WATCHER_KEYS } from "./constants";
import { watchState } from "./utils";
import { WatchRow } from "./WatchRow";
import { lazyPanel } from "../lazyPanel";
import { Button } from '../../components/ui/Button';
import config from './config';

const ExpandedPanel = lazyPanel(() => import("./Expanded/ExpandedView"), "ExpandedView");
const ExpandedView = ExpandedPanel.Component;

const SettingsPanel = lazyPanel(() => import("./Settings"), "Settings");
const Settings = SettingsPanel.Component;

const AddPanel = lazyPanel(() => import("./AddDialog"), "AddDialog");
const AddDialog = AddPanel.Component;

/**
 * Widget: Page Watcher's card face. The newest watches as compact rows; adding,
 * managing and searching live in the Add dialog and the expanded library.
 */
export const Widget = ({ id, onRemove }) => {
  const { items, hydrated } = useWatcher();
  const [settings, updateSetting] = useWidgetSettings(id, { widgetItems: 4 });
  const [expanded, setExpanded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [editing, setEditing] = useState(null);
  const cardRef = useRef(null);

  // Consume a one-shot draft staged by the context menu ("Watch This Page" /
  // "Watch Selected Element"): open the Add dialog pre-filled, then clear it.
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.local) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await chrome.storage.local.get(WATCHER_KEYS.draft);
        if (cancelled) return;
        const d = res && res[WATCHER_KEYS.draft];
        if (d && d.url) {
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
  const isDefault = cols === 2 && rows === 2;
  const isGlance = cols === 1 && rows === 1;
  const listRef = useRef(null);
  useWholeRows(listRef, !isDefault && !isGlance, [items, hydrated]);

  // Taller cards list as many watches as fit (whole rows only).
  // `savedItems` is the user's setting and is what Settings shows at every size;
  // `widgetItems` is only how many rows this card draws.
  const savedItems = settings.widgetItems ?? 4;
  const widgetItems = isDefault ? savedItems : Math.max(items.length, 1);
  const recent = items.slice(0, widgetItems);

  const settingsContent = (onClose) => (
    <Settings
      id={id}
      widgetItems={savedItems}
      onChange={(v) => updateSetting("widgetItems", v)}
      onClose={onClose}
    />
  );

  const header = (
    <WidgetHeader
      className="px-3 pt-2.5 pb-2"
      icon={<WatcherIcon size={15} />}
      title="Page Watcher"
      actions={[
        <ExpandButton key="open" label="Open Page Watcher" onClick={() => setExpanded(true)} preload={ExpandedPanel.preload} />,
        <IconButton key="add" label="Watch a page" size="sm" accent onClick={() => setAddOpen(true)} onPointerEnter={AddPanel.preload} onFocus={AddPanel.preload}>
          <PlusLg size={14} />
        </IconButton>,
      ]}
    />
  );

  let body = null;
  if (!hydrated) {
    body = <div className="watcher-list" aria-hidden="true" />;
  } else if (items.length === 0) {
    body = (
      <EmptyState
        fill
        size="sm"
        icon={<WatcherIcon size={18} />}
        title={EMPTY_STATES.watcher.widget.title}
        text={EMPTY_STATES.watcher.widget.text}
      />
    );
  } else {
    body = (
      <div ref={listRef} className="watcher-list" role="list" style={isDefault ? undefined : { overflow: "hidden" }}>
        {recent.map((watch) => (
          <WatchRow
            key={watch.id}
            watch={watch}
            onClick={() => setExpanded(true)}
            onDelete={() => removeWatch(watch.id)}
            onToggle={() => toggleWatch(watch.id)}
            onEdit={() => { setEditing(watch); setAddOpen(true); }}
          />
        ))}
        {isDefault && items.length > widgetItems ? (
          <Button variant="bare" type="button" className="wt-view-all" onClick={() => setExpanded(true)}>
            View all {items.length}
            <CaretRightFill size={9} aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    );
  }

  if (isGlance) {
    const changed = items.filter((w) => watchState(w) === "changed").length;
    return (
      <BaseWidget preload={SettingsPanel.preload} ref={cardRef} className="flex flex-col overflow-hidden" settingsContent={settingsContent} settingsTitle={config.title} onRemove={onRemove}>
        {hydrated && items.length === 0 ? (
          <GlanceTile
            icon={<WatcherIcon size={24} />}
            value=""
            label="No pages watched"
            sub="Tap to add one"
            ariaLabel="Watch a page"
            onClick={() => setAddOpen(true)}
          />
        ) : (
          <GlanceTile
            value={changed}
            label={changed === 1 ? "page changed" : "pages changed"}
            sub={`${items.length} watched`}
            ariaLabel="Open Page Watcher"
            onClick={() => setExpanded(true)}
          />
        )}
        {expanded && (
          <Suspense fallback={null}>
            <ExpandedView items={items} onClose={() => setExpanded(false)} onAdd={() => setAddOpen(true)} onEdit={(w) => { setEditing(w); setAddOpen(true); }} />
          </Suspense>
        )}
        {addOpen && (
          <Suspense fallback={null}>
            <AddDialog onClose={closeAdd} initialDraft={draft} editing={editing} />
          </Suspense>
        )}
      </BaseWidget>
    );
  }

  return (
    <BaseWidget
      preload={SettingsPanel.preload}
      ref={cardRef}
      className="flex flex-col overflow-hidden"
      settingsContent={settingsContent}
      settingsTitle={config.title}
      onRemove={onRemove}
    >
      {header}
      <Divider />
      {body}

      {expanded && (
        <Suspense fallback={null}>
          <ExpandedView
            items={items}
            onClose={() => setExpanded(false)}
            onAdd={() => setAddOpen(true)}
            onEdit={(w) => { setEditing(w); setAddOpen(true); }}
            settings={{
              title: 'Page Watcher',
              content: (onClose) => (
                <Settings
                  id={id}
                  widgetItems={savedItems}
                  onChange={(v) => updateSetting('widgetItems', v)}
                  onClose={onClose}
                />
              ),
            }}
          />
        </Suspense>
      )}

      {addOpen && (
        <Suspense fallback={null}>
          <AddDialog onClose={closeAdd} initialDraft={draft} editing={editing} />
        </Suspense>
      )}
    </BaseWidget>
  );
};
