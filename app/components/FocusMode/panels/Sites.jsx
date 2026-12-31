// ─── Focus Mode site tiles ───────────────────────────────────────────────────
//
// One line of small tiles in the middle under the search bar: your bookmarks
// first, then the browser's top sites (siteList.js), 10 at most. A click opens the
// site in this tab, like a browser's own new tab page; Ctrl/Cmd+click or a middle
// click opens a new one. Name and address show on hover and on keyboard focus.
//
// A tile is painted with the color its icon stands out on (utilities/iconFill.js),
// like a bookmark card, with every background. A letter tile takes the accent.
// Right-click (or the context-menu key) removes a bookmark or hides a top site,
// and focus goes back to that place in the row. A long press does the same.
// The + tile adds a bookmark in the shared bookmark dialog, loaded on hover. It
// takes one of the 10 places until 10 bookmarks are there.
//
// No backdrop-filter: these are always on screen (AGENTS.md, memory budget).

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useSharedBookmarks } from '../../../hooks/useSharedBookmarks';
import { addBookmark, removeBookmark } from '../../../data/sharedBookmarks';
import { getTopSites } from '../../../utilities/index';
import { isBlocked } from '../../../utilities/siteBlocker';
import { getHiddenTopSites, hideTopSite } from '../../../widgets/quickAccess/hiddenSites';
import { useSiteFill } from '../../../hooks/useSiteFill';
import { useLongPress } from '../../../hooks/useLongPress';
import { inkOn } from '../../../utilities/iconFill';
import { retroCardVars } from '../../../theme/retro';
import { useRetroFill } from '../../../widgets/useRetroCard';
import { FaviconIcon } from '../../ui/FaviconIcon';
import { ActionMenu } from '../../ui/ActionMenu';
import { useLinkTip } from '../../ui/LinkTip';
import { Button } from '../../ui/Button';
import { lazyPanel } from '../../../widgets/lazyPanel';
import { EyeSlashFill, Plus, Trash3Fill } from '../../../icons';
import { focusSites, MAX_FOCUS_SITES } from './siteList';

const AddDialog = lazyPanel(() => import('../../../widgets/bookmark/Settings'), 'BookmarkDialog');

export const SITES_COPY = {
  label: 'Your sites',
  add: 'Add a site',
  remove: 'Remove from bookmarks',
  hide: "Don't show this site",
  blocked: (name) => `${name} is blocked right now`,
};

const NO_SITES = Object.freeze([]);
/** In Retro a tile has the color its address has on the canvas. */
const SITE = Object.freeze({ type: 'bookmark' });

const SiteTile = ({ site, onMenu }) => {
  const [fill, onColor] = useSiteFill(site.url);
  const lettered = site.iconMode === 'letter';
  const blocked = isBlocked(site.url);
  const name = blocked ? SITES_COPY.blocked(site.name) : site.name;
  const retro = useRetroFill(SITE, site.url);
  const paint = retro ?? (lettered ? 'var(--w-accent)' : fill);
  const { handlers, tip, hide } = useLinkTip(name, site.url);
  const press = useLongPress((e) => { hide(); onMenu(site, e); });
  return (
    <>
      <a
        href={site.url}
        className={`fm-site${blocked ? ' is-blocked' : ''}`}
        aria-label={name}
        {...handlers}
        {...press}
        onPointerDown={(e) => { handlers.onPointerDown(e); press.onPointerDown(e); }}
        // No link preview from iPhone Safari: the long press is the menu's.
        style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
      >
        <span className="fm-site__tile" data-filled={paint ? '' : undefined} style={paint ? { ...(retro && retroCardVars(retro)), backgroundColor: paint, '--w-favicon-ink': lettered ? undefined : inkOn(paint) } : undefined}>
          <FaviconIcon url={site.url} size={22} iconMode={site.iconMode} onColor={onColor} inTile />
        </span>
      </a>
      {tip}
    </>
  );
};

/** The + tile. */
const AddTile = ({ onClick }) => {
  const { handlers, tip } = useLinkTip(SITES_COPY.add);
  return (
    <>
      <Button
        variant="bare"
        className="fm-site fm-site--add"
        aria-label={SITES_COPY.add}
        onClick={onClick}
        {...handlers}
        onPointerEnter={(e) => { AddDialog.preload(); handlers.onPointerEnter(e); }}
        onFocus={(e) => { AddDialog.preload(); handlers.onFocus(e); }}
      >
        <span className="fm-site__tile"><Plus size={14} /></span>
      </Button>
      {tip}
    </>
  );
};

export const Sites = () => {
  const bookmarks = useSharedBookmarks();
  const [top, setTop] = useState(NO_SITES);
  const [hidden, setHidden] = useState(getHiddenTopSites);
  const [menu, setMenu] = useState(null);
  const [adding, setAdding] = useState(false);
  // The place in the row of the tile whose menu is open, to focus once it closes.
  const navRef = useRef(null);
  const menuPlace = useRef(0);
  const [refocus, setRefocus] = useState(false);
  // The menu calls focus() before a removed tile has left, so it waits a render.
  const returnFocus = useRef({ focus: () => setRefocus(true) });

  useEffect(() => {
    if (!refocus) return;
    const tiles = navRef.current?.querySelectorAll('.fm-site');
    tiles?.[Math.min(menuPlace.current, tiles.length - 1)]?.focus();
    setRefocus(false);
  }, [refocus]);

  // Top sites need the extension: on the website the list stays empty and the
  // tiles show bookmarks only.
  useEffect(() => {
    let alive = true;
    getTopSites().then((sites) => { if (alive && sites.length) setTop(sites); });
    return () => { alive = false; };
  }, []);

  const canAdd = bookmarks.length < MAX_FOCUS_SITES;
  const sites = focusSites(bookmarks, top, hidden, canAdd ? MAX_FOCUS_SITES - 1 : MAX_FOCUS_SITES);

  const openMenu = useCallback((site, e) => {
    e.preventDefault();
    menuPlace.current = [...navRef.current.querySelectorAll('.fm-site')].indexOf(e.currentTarget);
    const r = e.currentTarget.getBoundingClientRect();
    // Mouse: at the pointer. Keyboard (clientX 0): under the tile.
    const x = e.clientX || r.left;
    const y = e.clientY || r.bottom;
    setMenu({ site, anchor: { left: x, top: y, right: x, bottom: y, width: 0, height: 0 } });
  }, []);

  const save = useCallback((url, title, iconMode) => {
    addBookmark({ url, title, iconMode });
    setAdding(false);
  }, []);

  const menuItems = menu?.site.kind === 'bookmark'
    ? [{ label: SITES_COPY.remove, icon: <Trash3Fill size={14} />, danger: true, onSelect: () => removeBookmark(menu.site.url) }]
    : [{ label: SITES_COPY.hide, icon: <EyeSlashFill size={14} />, onSelect: () => setHidden(hideTopSite(menu.site.url)) }];

  return (
    <nav ref={navRef} aria-label={SITES_COPY.label} className="fm-sites">
      {sites.map((site) => (
        <SiteTile key={site.url} site={site} onMenu={openMenu} />
      ))}
      {canAdd && <AddTile onClick={() => setAdding(true)} />}

      {menu && (
        <ActionMenu anchor={menu.anchor} items={menuItems} onClose={() => setMenu(null)} triggerRef={returnFocus} />
      )}

      {adding && (
        <Suspense fallback={null}>
          <AddDialog.Component onSave={save} onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </nav>
  );
};
