// ─── Focus Mode site tiles ───────────────────────────────────────────────────
//
// A 4 by 2 grid of tiles under the search bar: your bookmarks first, then the
// browser's top sites (siteList.js). A click opens the site in this tab, like a
// browser's own new tab page; Ctrl/Cmd+click or a middle click opens a new one.
//
// With a Theme background each tile is the site's first letter in the theme
// accent, so nothing clashes with the palette. Otherwise it is the site's icon.
// Right-click (or the context-menu key) removes a bookmark or hides a top site,
// and focus goes back to that place in the row.
// The + tile adds a bookmark in the shared bookmark dialog, loaded on hover. It
// takes one of the 8 places while there is room for another bookmark.
//
// No backdrop-filter: these are always on screen (AGENTS.md, memory budget).

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useSharedBookmarks } from '../../../hooks/useSharedBookmarks';
import { addBookmark, removeBookmark } from '../../../data/sharedBookmarks';
import { getTopSites } from '../../../utilities/index';
import { isBlocked } from '../../../utilities/siteBlocker';
import { getHiddenTopSites, hideTopSite } from '../../../widgets/quickAccess/hiddenSites';
import { paletteOf } from '../../../theme/palettes';
import { useSettingsStore } from '../../../store';
import { FaviconIcon } from '../../ui/FaviconIcon';
import { ActionMenu } from '../../ui/ActionMenu';
import { Button } from '../../ui/Button';
import { lazyPanel } from '../../../widgets/lazyPanel';
import { EyeSlashFill, Plus, Trash3Fill } from '../../../icons';
import { getPhotoTokens } from '../theme';
import { focusSites, MAX_FOCUS_SITES } from './siteList';

const AddDialog = lazyPanel(() => import('../../../widgets/bookmark/Settings'), 'BookmarkDialog');

const MAX_SHARED = 20;

export const SITES_COPY = {
  label: 'Your sites',
  add: 'Add a site',
  remove: 'Remove from bookmarks',
  hide: "Don't show this site",
  blocked: (name) => `${name} is blocked right now`,
};

const NO_SITES = Object.freeze([]);

const SiteTile = ({ site, lettered, label, onMenu }) => {
  const blocked = isBlocked(site.url);
  const name = blocked ? SITES_COPY.blocked(site.name) : site.name;
  return (
    <a
      href={site.url}
      className={`fm-site${blocked ? ' is-blocked' : ''}`}
      aria-label={name}
      title={name}
      onContextMenu={(e) => onMenu(site, e)}
    >
      <span className="fm-site__tile">
        {lettered
          ? <span className="fm-site__letter" aria-hidden="true">{site.letter}</span>
          : <FaviconIcon url={site.url} size={20} iconMode={site.iconMode} inTile />}
      </span>
      <span className="fm-site__name" style={label}>{site.name}</span>
    </a>
  );
};

export const Sites = ({ centerOnDark = true }) => {
  const bookmarks = useSharedBookmarks();
  const lettered = useSettingsStore((s) => !!paletteOf(s.canvasBg));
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

  const canAdd = bookmarks.length < MAX_SHARED;
  const sites = focusSites(bookmarks, top, hidden, canAdd ? MAX_FOCUS_SITES - 1 : MAX_FOCUS_SITES);
  const p = getPhotoTokens(centerOnDark);
  const label = { color: p.periodColor, textShadow: p.periodShadow };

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
        <SiteTile key={site.url} site={site} lettered={lettered} label={label} onMenu={openMenu} />
      ))}
      {canAdd && (
        <Button
          variant="bare"
          className="fm-site fm-site--add"
          aria-label={SITES_COPY.add}
          title={SITES_COPY.add}
          onClick={() => setAdding(true)}
          onPointerEnter={AddDialog.preload}
          onFocus={AddDialog.preload}
        >
          <span className="fm-site__tile"><Plus size={16} /></span>
          <span className="fm-site__name" style={label}>{SITES_COPY.add}</span>
        </Button>
      )}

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
