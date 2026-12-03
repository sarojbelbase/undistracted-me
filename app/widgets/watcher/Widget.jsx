import { useEffect, useRef, useState } from "react";
import { BinocularsFill, CaretRightFill, PlusLg } from "react-bootstrap-icons";
import { ExpandFillIcon } from "../../assets/svg/ExpandFillIcon";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { WidgetHeader } from "../../components/ui/WidgetHeader";
import { IconButton } from "../../components/ui/IconButton";
import { Divider } from "../../components/ui/Divider";
import { EmptyState } from "../../components/ui/EmptyState";
import { Button } from "../../components/ui/Button";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { useWatcher } from "./useWatcher";
import { removeWatch, toggleWatch } from "./watcherStore";
import { WATCHER_KEYS } from "./constants";
import { WatchRow } from "./WatchRow";
import { AddDialog } from "./AddDialog";
import { Settings } from "./Settings";
import { ExpandedView } from "./Expanded/ExpandedView";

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
  };

  const widgetItems = settings.widgetItems ?? 4;
  const recent = items.slice(0, widgetItems);

  const header = (
    <WidgetHeader
      className="px-3 pt-2.5 pb-2"
      icon={<BinocularsFill size={15} />}
      title="Page Watcher"
      count={items.length}
      actions={[
        <IconButton key="open" label="Open Page Watcher" size="sm" onClick={() => setExpanded(true)}>
          <ExpandFillIcon size={13} />
        </IconButton>,
        <IconButton key="add" label="Watch a page" size="sm" accent onClick={() => setAddOpen(true)}>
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
        size="sm"
        icon={<BinocularsFill size={18} />}
        title={EMPTY_STATES.watcher.widget.title}
        text={EMPTY_STATES.watcher.widget.text}
        action={
          <Button variant="soft" size="sm" onClick={() => setAddOpen(true)}>
            Watch a page
          </Button>
        }
      />
    );
  } else {
    body = (
      <div className="watcher-list" role="list">
        {recent.map((watch) => (
          <WatchRow
            key={watch.id}
            watch={watch}
            onClick={() => setExpanded(true)}
            onDelete={() => removeWatch(watch.id)}
            onToggle={() => toggleWatch(watch.id)}
          />
        ))}
        {items.length > widgetItems ? (
          <button type="button" className="wt-view-all" onClick={() => setExpanded(true)}>
            View all {items.length}
            <CaretRightFill size={9} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <BaseWidget
      ref={cardRef}
      className="flex flex-col overflow-hidden"
      settingsContent={(onClose) => (
        <Settings
          id={id}
          widgetItems={widgetItems}
          onChange={(v) => updateSetting("widgetItems", v)}
          onClose={onClose}
        />
      )}
      settingsTitle="Page Watcher"
      onRemove={onRemove}
    >
      {header}
      <Divider />
      {body}

      {expanded && (
        <ExpandedView
          items={items}
          onClose={() => setExpanded(false)}
          onAdd={() => setAddOpen(true)}
        />
      )}

      {addOpen && <AddDialog onClose={closeAdd} initialDraft={draft} />}
    </BaseWidget>
  );
};
