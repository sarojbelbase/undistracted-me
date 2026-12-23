import { useState, useEffect, useCallback } from "react";
import { BaseWidget } from "../BaseWidget";
import { Grid3x3GapFill, BookmarkStarFill, BookmarkCheckFill, SlashCircleFill, EyeSlashFill } from '../../icons';
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { faviconCache, getHostname } from "../../utilities/favicon";
import { shorthandFromUrl, getTopSites } from "../../utilities/index";
import { EmptyState } from "../../components/ui/EmptyState";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { SAVE_BOOKMARK } from "../../constants/copy";
import { ActionMenu } from "../../components/ui/ActionMenu";
import { snackbar, SnackbarHost } from "../../components/ui/Snackbar";
import { blockSite } from "../../utilities/siteBlocker";
import { addBookmark as addSharedBookmark, loadBookmarks } from "../../data/sharedBookmarks";
import { useWidgetInstancesStore } from "../../store/useWidgetInstancesStore";
import { BaseSettingsModal } from "../BaseSettingsModal";
import { lazyPanel } from "../lazyPanel";
import { useWidgetSize, DEFAULT_WIDGET_SIZE } from "../WidgetSizeContext";
import { getHiddenTopSites, hideTopSite } from "./hiddenSites";

const BookmarkPanel = lazyPanel(() => import("../bookmark/Settings"), "BookmarkSettings");
const BookmarkSettings = BookmarkPanel.Component;

const MAX_TILES = 5;
// 3x2 shows two rows of the same five-column tiles; 1x1 a 2x2 icon grid.
const MAX_FETCHED = 10;
const COMPACT_TILES = 4;

// Block durations mirror the popup's timer picker. `-1` means forever.
const BLOCK_PRESETS = [
  { label: "30 minutes", mins: 30 },
  { label: "1 hour", mins: 60 },
  { label: "2 hours", mins: 120 },
  { label: "4 hours", mins: 240 },
  { label: "8 hours", mins: 480 },
  { label: "Forever", mins: -1 },
];

// Named group/tile: hover scoped to individual tile only
const Tile = ({ href, url, onContextMenu, compact = false }) => {
  const [palette, setPalette] = useState(null);
  const [loading, setLoading] = useState(() => !faviconCache.has(getHostname(url)));
  const onSettled = useCallback(() => setLoading(false), []);

  // Dominant colour from the favicon palette: used for a smooth 2px border
  // that curves cleanly around the rounded corners. Multi-side colours look
  // great in theory but CSS borders meet at sharp miter joints on rounded
  // containers, creating harsh seams. A single softened colour stays smooth.
  const borderStyle = palette
    ? { border: `1.5px solid color-mix(in srgb, ${palette[0]} 50%, transparent)` }
    : {};

  // Background tint from the most dominant colour
  const bgStyle = palette
    ? { backgroundColor: `color-mix(in srgb, ${palette[0]} 16%, transparent)` }
    : {};

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="qa-tile"
      onContextMenu={onContextMenu}
      aria-label={compact ? shorthandFromUrl(url) : undefined}
      style={compact ? { minHeight: 0, minWidth: 0 } : undefined}
    >
      <div
        className={`qa-tile__icon-wrap${loading ? ' qa-tile__icon-wrap--loading' : ''}`}
        style={
          compact
            ? { ...(palette ? { ...bgStyle, ...borderStyle } : palette === null && !loading ? { backgroundColor: 'var(--panel-bg)', border: '1px solid var(--card-border)' } : {}) }
            : palette
            ? { ...bgStyle, ...borderStyle }
            : palette === null && !loading
              ? {
                backgroundColor: 'var(--panel-bg)',
                border: '1px solid var(--card-border)',
              }
              : undefined
        }
      >
        <FaviconIcon url={url} size={compact ? 18 : 22} onColor={setPalette} onSettled={onSettled} />
      </div>
      {!compact && (
        <span className="qa-tile__label">
          {shorthandFromUrl(url)}
        </span>
      )}
    </a>
  );
};

export const Widget = ({ id, onRemove }) => {
  const [topSites, setTopSites] = useState([]);
  const [menu, setMenu] = useState(null); // { site, anchor }
  const [bookmarkSite, setBookmarkSite] = useState(null); // site being bookmarked
  const size = useWidgetSize();
  // 3x1 (and the context fallback outside a grid) is the original face.
  const isDefaultSize = size === DEFAULT_WIDGET_SIZE || (size.cols === 3 && size.rows === 1);
  const compact = !isDefaultSize && size.cols === 1;
  const tileLimit = isDefaultSize ? MAX_TILES : compact ? COMPACT_TILES : MAX_FETCHED;

  useEffect(() => {
    let cancelled = false;
    getTopSites().then((sites) => {
      if (cancelled) return;
      const hidden = new Set(getHiddenTopSites());
      setTopSites(sites.filter((s) => !hidden.has(s.url)).slice(0, MAX_FETCHED));
    });
    return () => { cancelled = true; };
  }, []);

  const isUnsupported = typeof chrome === 'undefined' && typeof globalThis.browser === 'undefined';

  if (isUnsupported || !topSites.length) {
    const copy = isUnsupported ? EMPTY_STATES.quickAccess.unsupported : EMPTY_STATES.quickAccess.empty;
    if (compact) {
      return (
        <BaseWidget className="justify-center items-center" onRemove={onRemove}>
          <span aria-label={copy.title} title={copy.title} style={{ color: "var(--w-ink-4)" }}>
            <Grid3x3GapFill size={24} />
          </span>
        </BaseWidget>
      );
    }
    return (
      <BaseWidget className="justify-center items-center" onRemove={onRemove}>
        <EmptyState fill icon={<Grid3x3GapFill size={18} />} size="sm" title={copy.title} text={isDefaultSize ? undefined : copy.text} />
      </BaseWidget>
    );
  }

  const openMenu = (site, e) => {
    e.preventDefault();
    e.stopPropagation();
    // The menu's "Save to Bookmark" opens the lazy bookmark form: fetch it now.
    BookmarkPanel.preload();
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
      setTopSites(sites.filter((s) => !hidden.has(s.url)).slice(0, MAX_FETCHED));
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
        {isDefaultSize ? (
        <div className="flex-1 flex items-center px-3">
          <div className="grid gap-1 w-full" style={{ gridTemplateColumns: `repeat(${MAX_TILES}, 1fr)` }}>
            {topSites.slice(0, tileLimit).map(site => (
              <Tile
                key={site.url}
                href={site.url}
                url={site.url}
                onContextMenu={(e) => openMenu(site, e)}
              />
            ))}
          </div>
        </div>
        ) : compact ? (
          <div
            className="flex-1 self-stretch grid gap-1 p-2"
            style={{ gridTemplateColumns: "repeat(2, 1fr)", gridTemplateRows: "repeat(2, 1fr)", justifyItems: "center", alignItems: "center", minHeight: 0 }}
          >
            {topSites.slice(0, tileLimit).map(site => (
              <Tile
                key={site.url}
                href={site.url}
                url={site.url}
                compact
                onContextMenu={(e) => openMenu(site, e)}
              />
            ))}
          </div>
        ) : (
          <div className="flex-1 flex items-center px-3">
            <div className="grid gap-x-1 gap-y-2 w-full" style={{ gridTemplateColumns: `repeat(${MAX_TILES}, 1fr)` }}>
              {topSites.slice(0, tileLimit).map(site => (
                <Tile
                  key={site.url}
                  href={site.url}
                  url={site.url}
                  onContextMenu={(e) => openMenu(site, e)}
                />
              ))}
            </div>
          </div>
        )}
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
          title={SAVE_BOOKMARK}
          onClose={() => setBookmarkSite(null)}
        >
          <div className="px-4 pb-4">
            <BookmarkSettings
              url={bookmarkSite.url}
              name={bookmarkSite.title || ""}
              iconMode="favicon"
              submitLabel={SAVE_BOOKMARK}
              onSave={handleBookmarkSave}
            />
          </div>
        </BaseSettingsModal>
      )}

      <SnackbarHost />
    </>
  );
};
