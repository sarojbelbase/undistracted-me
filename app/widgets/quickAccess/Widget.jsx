import { useState, useEffect } from "react";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import { Grid3x3GapFill, BookmarkStarFill, BookmarkCheckFill, SlashCircleFill, EyeSlashFill } from '../../icons';
import { shorthandFromUrl, getTopSites } from "../../utilities/index";
import { EmptyState } from "../../components/ui/EmptyState";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { ActionMenu } from "../../components/ui/ActionMenu";
import { snackbar, SnackbarHost } from "../../components/ui/Snackbar";
import { blockSite } from "../../utilities/siteBlocker";
import { addBookmark as addSharedBookmark, loadBookmarks } from "../../data/sharedBookmarks";
import { useWidgetInstancesStore } from "../../store/useWidgetInstancesStore";
import { BaseSettingsModal } from "../BaseSettingsModal";
import { BookmarkSettings } from "../bookmark/Settings";
import { IconPlate } from "../bookmark/IconPlate";
import { getHiddenTopSites, hideTopSite } from "./hiddenSites";

// Sites kept in state; how many show depends on the card size.
const MAX_TILES = 24;

// Block durations mirror the popup's timer picker. `-1` means forever.
const BLOCK_PRESETS = [
  { label: "30 minutes", mins: 30 },
  { label: "1 hour", mins: 60 },
  { label: "2 hours", mins: 120 },
  { label: "4 hours", mins: 240 },
  { label: "8 hours", mins: 480 },
  { label: "Forever", mins: -1 },
];

// One site: an icon plate, plus a label when the card has room for one.
const Tile = ({ href, url, onContextMenu, hideLabel, plate }) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    aria-label={shorthandFromUrl(url)}
    title={hideLabel ? shorthandFromUrl(url) : undefined}
    className="flex flex-col items-center justify-center gap-1 min-w-0 min-h-0 rounded-xl transition-colors hover:bg-(--w-surface-2) active:opacity-70"
    onContextMenu={onContextMenu}
    onMouseDown={(e) => e.stopPropagation()}
  >
    <IconPlate url={url} size={plate} />
    {!hideLabel && (
      <span
        className="truncate max-w-full text-center leading-tight font-medium"
        style={{ fontSize: 10, color: "var(--w-ink-4)" }}
      >
        {shorthandFromUrl(url)}
      </span>
    )}
  </a>
);

export const Widget = ({ id, onRemove }) => {
  const [topSites, setTopSites] = useState([]);
  const [menu, setMenu] = useState(null); // { site, anchor }
  const [bookmarkSite, setBookmarkSite] = useState(null); // site being bookmarked
  const { cols, rows, tier } = useWidgetSize();
  // Two tiles per cell of width, one tile row per cell of height. The 1x1 tile is
  // a 2x2 mini grid of icons only.
  const perRow = tier === 'xs' ? 2 : cols * 2;
  const tileRows = tier === 'xs' ? 2 : rows;
  const capacity = perRow * tileRows;
  // Labels need width and height: 3 cells wide or more. The 1x1 and 2x1 faces
  // are icon only. Plates shrink as the grid gets denser.
  const hideLabel = cols < 3;
  const plate = tier === 'xs' ? 36 : cols < 3 ? 44 : rows >= 2 ? 40 : 34;

  useEffect(() => {
    let cancelled = false;
    getTopSites().then((sites) => {
      if (cancelled) return;
      const hidden = new Set(getHiddenTopSites());
      setTopSites(sites.filter((s) => !hidden.has(s.url)).slice(0, MAX_TILES));
    });
    return () => { cancelled = true; };
  }, []);

  const isUnsupported = typeof chrome === 'undefined' && typeof globalThis.browser === 'undefined';

  if (isUnsupported || !topSites.length) {
    const copy = isUnsupported ? EMPTY_STATES.quickAccess.unsupported : EMPTY_STATES.quickAccess.empty;
    const compact = rows < 2;
    return (
      <BaseWidget className="justify-center items-center" onRemove={onRemove}>
        {compact ? (
          <div
            className="flex-1 min-w-0 flex flex-col items-center justify-center gap-1.5 px-3"
            style={{ color: "var(--w-ink-4)" }}
            title={`${copy.title}. ${copy.text}`}
          >
            <Grid3x3GapFill size={tier === 'xs' ? 20 : 18} />
            {tier !== 'xs' && (
              <span className="text-xs font-medium truncate max-w-full" style={{ color: "var(--w-ink-3)" }}>
                {cols >= 3 ? copy.title : isUnsupported ? "Extension only" : "No top sites yet"}
              </span>
            )}
          </div>
        ) : (
          <EmptyState fill icon={<Grid3x3GapFill size={18} />} size="sm" title={copy.title} text={copy.text} />
        )}
      </BaseWidget>
    );
  }

  const openMenu = (site, e) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({
      site,
      anchor: {
        left: e.clientX,
        top: e.clientY,
        right: e.clientX,
        bottom: e.clientY,
        width: 0,
        height: 0,
      },
    });
  };

  // Always add a fresh bookmark widget, never reuse an existing one.
  const createBookmarkWidget = () => {
    useWidgetInstancesStore.getState().addInstance("bookmark");
    // addInstance appends synchronously; the new widget is the last entry.
    const instances = useWidgetInstancesStore.getState().instances;
    return instances[instances.length - 1].id;
  };

  const handleBookmarkSave = (u, n, mode) => {
    const bookmarkId = createBookmarkWidget();
    const store = useWidgetInstancesStore.getState();
    store.updateWidgetSetting(bookmarkId, "url", u);
    store.updateWidgetSetting(bookmarkId, "name", n);
    store.updateWidgetSetting(bookmarkId, "iconMode", mode ?? "favicon");
    addSharedBookmark({ url: u, title: n, iconMode: mode ?? "favicon" });
    setBookmarkSite(null);
    snackbar("Saved to bookmark.");
  };

  const handleBlock = async (site, mins) => {
    await blockSite(site.url, mins);
    snackbar("Site blocked.");
  };

  const handleHide = (site) => {
    hideTopSite(site.url);
    // Refill the tile gap from the remaining top sites (filter hides this url).
    getTopSites().then((sites) => {
      const hidden = new Set(getHiddenTopSites());
      setTopSites(sites.filter((s) => !hidden.has(s.url)).slice(0, MAX_TILES));
    });
    snackbar("Hidden from Top Sites.");
  };

  const isBookmarked = menu
    ? loadBookmarks().some((b) => b.url === menu.site.url)
    : false;

  const menuItems = menu
    ? [
        {
          label: isBookmarked ? "Already bookmarked" : "Save to bookmark",
          icon: isBookmarked ? <BookmarkCheckFill size={14} /> : <BookmarkStarFill size={14} />,
          disabled: isBookmarked,
          onSelect: () => setBookmarkSite(menu.site),
        },
        {
          label: "Block this site",
          icon: <SlashCircleFill size={14} />,
          submenu: BLOCK_PRESETS.map((p) => ({
            label: p.label,
            onSelect: () => handleBlock(menu.site, p.mins),
          })),
        },
        { divider: true },
        {
          label: "Don't show this site",
          icon: <EyeSlashFill size={14} />,
          onSelect: () => handleHide(menu.site),
        },
      ]
    : [];

  return (
    <>
      <BaseWidget className="justify-center" onRemove={onRemove}>
        <div
          className="flex-1 min-h-0 grid gap-1 p-2"
          style={{
            gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${tileRows}, minmax(0, 1fr))`,
          }}
        >
          {topSites.slice(0, capacity).map(site => (
            <Tile
              key={site.url}
              href={site.url}
              url={site.url}
              plate={plate}
              onContextMenu={(e) => openMenu(site, e)}
              hideLabel={hideLabel}
            />
          ))}
        </div>
      </BaseWidget>

      {menu && (
        <ActionMenu
          anchor={menu.anchor}
          items={menuItems}
          onClose={() => setMenu(null)}
        />
      )}

      {bookmarkSite && (
        <BaseSettingsModal
          title="Save to Bookmark"
          onClose={() => setBookmarkSite(null)}
        >
          <div className="px-4 pb-4">
            <BookmarkSettings
              url={bookmarkSite.url}
              name={bookmarkSite.title || ""}
              iconMode="favicon"
              submitLabel="Save to Bookmark"
              onSave={handleBookmarkSave}
            />
          </div>
        </BaseSettingsModal>
      )}

      <SnackbarHost />
    </>
  );
};
