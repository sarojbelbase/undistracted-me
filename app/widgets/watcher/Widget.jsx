import { useEffect, useRef, useState } from "react";
import { CaretRightFill, PlusLg } from '../../icons';
import { WatcherIcon } from '../../assets/svg/WatcherIcon';
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import { GlanceTile } from "../../components/ui/GlanceTile";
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
  const { tier } = useWidgetSize();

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

  // The size decides how many rows fit; the setting can only lower it.
  const rowsForTier = { xs: 0, s: 1, m: 4, l: 8, xl: 12 }[tier] ?? 4;
  const widgetItems = Math.min(settings.widgetItems ?? 4, rowsForTier || 1);
  const changedCount = items.filter((w) => w.newChange).length;
  // Unread changes first so they are never hidden below the fold.
  const ordered = [...items].sort((a, b) => Number(!!b.newChange) - Number(!!a.newChange));
  const recent = ordered.slice(0, Math.max(widgetItems, tier === 'l' || tier === 'xl' ? rowsForTier : 0));

  const header = (
    <WidgetHeader
      className="px-3 pt-2.5 pb-2"
      icon={<WatcherIcon size={15} />}
      title="Page Watcher"
      actions={[
        <ExpandButton key="open" label="Open Page Watcher" onClick={() => setExpanded(true)} />,
        <IconButton key="add" label="Watch a page" size="sm" accent onClick={() => setAddOpen(true)}>
          <PlusLg size={14} />
        </IconButton>,
      ]}
    />
  );

  let body = null;
  if (tier === 'xs') {
    body = (
      <GlanceTile
        value={changedCount || items.length}
        label={changedCount ? 'changed' : 'watching'}
        tone={changedCount ? 'accent' : undefined}
        onClick={() => setExpanded(true)}
        ariaLabel="Open Page Watcher"
      />
    );
  } else if (!hydrated) {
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
        {items.length > recent.length ? (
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
      {tier !== 'xs' && tier !== 's' && header}
      {tier !== 'xs' && tier !== 's' && <Divider />}
      {body}

      {expanded && (
        <ExpandedView
          items={items}
          onClose={() => setExpanded(false)}
          onAdd={() => setAddOpen(true)}
          settings={{
            title: 'Page Watcher',
            content: (onClose) => (
              <Settings
                id={id}
                widgetItems={widgetItems}
                onChange={(v) => updateSetting('widgetItems', v)}
                onClose={onClose}
              />
            ),
          }}
        />
      )}

      {addOpen && <AddDialog onClose={closeAdd} initialDraft={draft} />}
    </BaseWidget>
  );
};
