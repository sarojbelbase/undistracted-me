import { Suspense, useState, useEffect, useCallback } from "react";
import { BaseWidget } from "../BaseWidget";
import { Grid3x3GapFill, BookmarkStarFill, BookmarkCheckFill, SlashCircleFill, EyeSlashFill } from '../../icons';
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { faviconCache, getDefaultName, getHostname } from "../../utilities/favicon";
import { shorthandFromUrl, getTopSites } from "../../utilities/index";
import { EmptyState } from "../../components/ui/EmptyState";
import { EMPTY_STATES } from "../../constants/emptyStates";
import { ActionMenu } from "../../components/ui/ActionMenu";
import { snackbar } from "../../components/ui/Snackbar";
import { isExtension } from "../../utilities/isExtension";
import { blockSite } from "../../utilities/siteBlocker";
import { addBookmark as addSharedBookmark, loadBookmarks } from "../../data/sharedBookmarks";
import { useWidgetInstancesStore } from "../../store/useWidgetInstancesStore";
import { lazyPanel } from "../lazyPanel";
import { useWidgetSize, DEFAULT_WIDGET_SIZE } from "../WidgetSizeContext";
import { getHiddenTopSites, hideTopSite, unhideTopSite } from "./hiddenSites";
import { QUICK_ACCESS_COPY as COPY } from "./copy";
import { paletteOf } from "../../theme/palettes";
import { useSettingsStore } from "../../store";

const BookmarkPanel = lazyPanel(() => import("../bookmark/Settings"), "BookmarkDialog");
const BookmarkDialog = BookmarkPanel.Component;

const MAX_TILES = 5;
// 3x2 shows two rows of the same five-column tiles; 1x1 a 2x2 icon grid.
const MAX_FETCHED = 10;
const COMPACT_TILES = 4;

const loadSites = async () => {
  const sites = await getTopSites();
  const hidden = new Set(getHiddenTopSites());
  return sites.filter((s) => !hidden.has(s.url)).slice(0, MAX_FETCHED);
};

// Named group/tile: hover scoped to individual tile only
// With a Theme background the tile is the site's first letter in the accent,
// not its favicon, so no favicon loads and the loading shimmer never shows.
const Tile = ({ href, url, onContextMenu, compact = false, lettered = false }) => {
  const [favPalette, setPalette] = useState(null);
  const [loading, setLoading] = useState(() => !faviconCache.has(getHostname(url)));
  const onSettled = useCallback(() => setLoading(false), []);
  const pending = loading && !lettered;
  // A lettered tile shows no favicon, so a colour read before the Theme
  // background went on is ignored.
  const palette = lettered ? null : favPalette;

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
        className={`qa-tile__icon-wrap${pending ? ' qa-tile__icon-wrap--loading' : ''}`}
        style={
          compact
            ? { ...(palette ? { ...bgStyle, ...borderStyle } : palette === null && !pending ? { backgroundColor: 'var(--panel-bg)', border: '1px solid var(--card-border)' } : {}) }
            : palette
            ? { ...bgStyle, ...borderStyle }
            : palette === null && !pending
              ? {
                backgroundColor: 'var(--panel-bg)',
                border: '1px solid var(--card-border)',
              }
              : undefined
        }
      >
        {lettered ? (
          <span
            aria-hidden="true"
            style={{ color: 'var(--w-accent)', fontWeight: 700, fontSize: compact ? 15 : 18, lineHeight: 1 }}
          >
            {getDefaultName(url).charAt(0).toUpperCase()}
          </span>
        ) : (
          <FaviconIcon url={url} size={compact ? 18 : 22} onColor={setPalette} onSettled={onSettled} />
        )}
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
  const lettered = useSettingsStore((s) => !!paletteOf(s.canvasBg));
  // 3x1 (and the context fallback outside a grid) is the original face.
  const isDefaultSize = size === DEFAULT_WIDGET_SIZE || (size.cols === 3 && size.rows === 1);
  const compact = !isDefaultSize && size.cols === 1;
  const tileLimit = isDefaultSize ? MAX_TILES : compact ? COMPACT_TILES : MAX_FETCHED;

  useEffect(() => {
    let cancelled = false;
    loadSites().then((sites) => {
      if (!cancelled) setTopSites(sites);
    });
    return () => { cancelled = true; };
  }, []);

  if (!topSites.length) {
    const copy = isExtension() ? EMPTY_STATES.quickAccess.empty : EMPTY_STATES.quickAccess.elsewhere;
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
        <EmptyState fill icon={<Grid3x3GapFill size={18} />} size="sm" row={isDefaultSize} title={copy.title} text={isDefaultSize ? undefined : copy.text} />
      </BaseWidget>
    );
  }

  const openMenu = (site, e) => {
    e.preventDefault();
    e.stopPropagation();
    // The menu's "Save bookmark" opens the lazy bookmark form: fetch it now.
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
    snackbar(COPY.done.saved(n));
  };

  const handleBlock = async (site, mins) => {
    await blockSite(site.url, mins);
    snackbar(COPY.done.blocked(shorthandFromUrl(site.url)));
  };

  const handleHide = (site) => {
    hideTopSite(site.url);
    loadSites().then(setTopSites); // the next site takes its place
    snackbar(COPY.done.hidden(shorthandFromUrl(site.url)), {
      action: COPY.done.undo,
      onAction: () => {
        unhideTopSite(site.url);
        loadSites().then(setTopSites);
      },
    });
  };

  const isBookmarked = menu
    ? loadBookmarks().some((b) => b.url === menu.site.url)
    : false;

  const menuItems = menu
    ? [
        {
          label: isBookmarked ? COPY.saved : COPY.save,
          icon: isBookmarked ? <BookmarkCheckFill size={14} /> : <BookmarkStarFill size={14} />,
          disabled: isBookmarked,
          onSelect: () => setBookmarkSite(menu.site),
        },
        {
          label: COPY.block,
          icon: <SlashCircleFill size={14} />,
          submenu: COPY.blockFor.map((p) => ({
            label: p.label,
            onSelect: () => handleBlock(menu.site, p.mins),
          })),
        },
        { divider: true },
        {
          label: COPY.hide,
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
                lettered={lettered}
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
                lettered={lettered}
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
                  lettered={lettered}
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
        <Suspense fallback={null}>
          <BookmarkDialog
            words="keep"
            url={bookmarkSite.url}
            name={bookmarkSite.title || ""}
            onSave={handleBookmarkSave}
            onClose={() => setBookmarkSite(null)}
          />
        </Suspense>
      )}
    </>
  );
};
