// ─── Focus Mode bookmarked sites ─────────────────────────────────────────────
//
// A row of round site icons under the search bar, from the shared bookmark list
// (`um_bookmarks`: the same list the popup, the bookmark widgets and the notch
// use). A click opens the site in this tab, like a browser's own new tab page;
// Ctrl/Cmd+click or a middle click opens it in a new one (native link).
//
// Right-click (or the context-menu key) on an icon removes it. The + tile adds
// a site through the shared bookmark form, in an Add dialog. Sites blocked
// right now show dimmed, so the row never invites a visit the blocker would
// stop anyway.
//
// The form and dialog are interaction-time code, loaded on hover or focus of
// the + tile (see AGENTS.md "Lazy loading").

import { useState, useCallback, Suspense } from 'react';
import { useSharedBookmarks } from '../../../hooks/useSharedBookmarks';
import { addBookmark, removeBookmark } from '../../../data/sharedBookmarks';
import { isBlocked } from '../../../utilities/siteBlocker';
import { getDefaultName } from '../../../utilities/favicon';
import { FaviconIcon } from '../../ui/FaviconIcon';
import { ActionMenu } from '../../ui/ActionMenu';
import { Modal } from '../../ui/Modal';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { Button } from '../../ui/Button';
import { lazyPanel } from '../../../widgets/lazyPanel';
import { BookmarkStarFill, Plus, Trash3Fill } from '../../../icons';
import { getTokens, getPhotoTokens, FM_CARD_BLUR } from '../theme';

const BookmarkForm = lazyPanel(() => import('../../../widgets/bookmark/Settings'), 'BookmarkSettings');

/** Most icons the row shows. The shared list itself holds up to 20. */
export const MAX_FOCUS_SITES = 8;
const MAX_SHARED = 20;
const TILE = 44;
const ICON = 22;

export const SITES_COPY = {
  label: 'Bookmarks',
  add: 'Add a site',
  addSubtitle: 'It shows under the search bar and in your bookmarks',
  save: 'Add site',
  remove: 'Remove from bookmarks',
  blocked: (name) => `${name} is blocked right now`,
};

const nameOf = (bm) => bm.title?.trim() || getDefaultName(bm.url);

const tileStyle = (t, dimmed) => ({
  width: TILE,
  height: TILE,
  borderRadius: 999,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: t.pillBg,
  border: `1px solid ${t.pillBorder}`,
  backdropFilter: FM_CARD_BLUR,
  WebkitBackdropFilter: FM_CARD_BLUR,
  boxShadow: t.shadow,
  opacity: dimmed ? 0.45 : 1,
  overflow: 'hidden',
});

const labelStyle = (p) => ({
  maxWidth: TILE + 20,
  fontSize: 11,
  fontWeight: 500,
  lineHeight: 1.2,
  color: p.periodColor,
  textShadow: p.periodShadow,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

const SiteTile = ({ bm, t, p, onMenu }) => {
  const name = nameOf(bm);
  const blocked = isBlocked(bm.url);
  return (
    <a
      href={bm.url}
      className="fm-site"
      aria-label={blocked ? SITES_COPY.blocked(name) : name}
      title={blocked ? SITES_COPY.blocked(name) : name}
      onContextMenu={(e) => onMenu(bm, e)}
    >
      <span style={tileStyle(t, blocked)}>
        <FaviconIcon url={bm.url} size={ICON} iconMode={bm.iconMode || 'favicon'} />
      </span>
      <span style={labelStyle(p)}>{name}</span>
    </a>
  );
};

const AddSiteDialog = ({ onClose, onSave }) => (
  <Modal onClose={onClose} ariaLabel={SITES_COPY.add} style={{ width: 360, maxWidth: 'calc(100vw - 32px)' }}>
    <AddDialogHeader
      icon={<BookmarkStarFill size={14} color="var(--w-accent-fg)" />}
      title={SITES_COPY.add}
      subtitle={SITES_COPY.addSubtitle}
      onClose={onClose}
    />
    <div style={{ padding: '14px 16px 16px' }}>
      <Suspense fallback={null}>
        <BookmarkForm.Component url="" name="" iconMode="favicon" submitLabel={SITES_COPY.save} onSave={onSave} />
      </Suspense>
    </div>
  </Modal>
);

export const Sites = ({ centerOnDark = true }) => {
  const bookmarks = useSharedBookmarks();
  const [menu, setMenu] = useState(null);
  const [adding, setAdding] = useState(false);
  const t = getTokens(centerOnDark);
  const p = getPhotoTokens(centerOnDark);

  const openMenu = useCallback((bm, e) => {
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    // Mouse: open at the pointer. Keyboard (clientX 0): under the tile.
    const x = e.clientX || r.left;
    const y = e.clientY || r.bottom;
    setMenu({ bm, anchor: { left: x, top: y, right: x, bottom: y, width: 0, height: 0 } });
  }, []);

  const handleSave = useCallback((url, title, iconMode) => {
    addBookmark({ url, title, iconMode });
    setAdding(false);
  }, []);

  const shown = bookmarks.slice(0, MAX_FOCUS_SITES);
  const canAdd = bookmarks.length < MAX_SHARED;

  return (
    <nav aria-label={SITES_COPY.label} className="fm-sites">
      {shown.map((bm) => (
        <SiteTile key={bm.url} bm={bm} t={t} p={p} onMenu={openMenu} />
      ))}
      {canAdd && (
        <Button
          variant="bare"
          className="fm-site"
          aria-label={SITES_COPY.add}
          title={SITES_COPY.add}
          onClick={() => setAdding(true)}
          onPointerEnter={BookmarkForm.preload}
          onFocus={BookmarkForm.preload}
        >
          <span style={{ ...tileStyle(t, false), boxShadow: 'none', background: 'transparent', borderStyle: 'dashed' }}>
            <Plus size={16} color={t.textColor} />
          </span>
          {/* Keeps the + tile aligned with the labelled icons beside it. */}
          <span aria-hidden="true" style={{ ...labelStyle(p), visibility: shown.length ? 'hidden' : 'visible' }}>
            {shown.length ? '.' : SITES_COPY.add}
          </span>
        </Button>
      )}

      {menu && (
        <ActionMenu
          anchor={menu.anchor}
          onClose={() => setMenu(null)}
          items={[
            {
              label: SITES_COPY.remove,
              icon: <Trash3Fill size={14} />,
              danger: true,
              onSelect: () => removeBookmark(menu.bm.url),
            },
          ]}
        />
      )}

      {adding && <AddSiteDialog onClose={() => setAdding(false)} onSave={handleSave} />}
    </nav>
  );
};
