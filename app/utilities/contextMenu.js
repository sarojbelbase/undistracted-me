/**
 * Unified "Undistracted Me" context menu owner.
 *
 * Builds a single parent menu with the extension's page actions, so the user
 * gets one tidy entry point instead of several scattered top-level menus:
 *
 *   Undistracted Me
 *   ├── Save to Pocket            (Default + folders)
 *   ├── Watch This Page           (whole page → pre-filled Add dialog)
 *   ├── Watch Selected Element    (click an element → CSS selector captured)
 *   └── Block This Site           (Forever / Until tomorrow / 1 hour / 30 min)
 *
 * The Pocket save action lives in `app/widgets/pocket/contextMenu.js`; the
 * watcher flows live in `app/widgets/watcher/contextMenu.js`; site blocking is
 * delegated to `app/utilities/siteBlocker.js`. This module only owns the menu
 * tree + click routing, so future actions can slot in by adding one ID + one
 * branch.
 */

import {
  getMenus,
  handlePocketSave,
  injectToast,
} from "../widgets/pocket/contextMenu";
import { watchPage, startElementSelection } from "../widgets/watcher/contextMenu";
import { blockSite } from "./siteBlocker";
import { whenHydrated, getSnapshot } from "../widgets/pocket/pocketStore";
import { POCKET_KEYS } from "../widgets/pocket/constants";

export const UM_MENU_ID = "um-root";
export const POCKET_MENU_ID = "um-pocket";
export const POCKET_FOLDER_DEFAULT_ID = "um-pocket-default";
export const POCKET_FOLDER_PREFIX = "um-pocket-folder:";
export const WATCH_PAGE_ID = "um-watch-page";
export const WATCH_SELECTION_ID = "um-watch-selection";
export const BLOCK_SITE_ID = "um-block";
export const BLOCK_FOREVER_ID = "um-block-forever";
export const BLOCK_TODAY_ID = "um-block-today";
export const BLOCK_HOUR_ID = "um-block-hour";
export const BLOCK_HALF_HOUR_ID = "um-block-half-hour";

const CONTEXTS = ["selection", "link", "page"];

function hasMenus() {
  const m = getMenus();
  return !!m && typeof m.create === "function" && typeof m.removeAll === "function";
}

// --- Menu construction ----------------------------------------------------

let rebuildTimer = null;

/** Stable signature of a folder list, used to skip no-op rebuilds. */
function foldersSignature(folders) {
  return (folders || [])
    .map((f) => `${f.id}:${f.name}`)
    .join("|");
}

/** Drop soft-deleted folders and order by `order`. */
function normalizeFolders(folders) {
  return (folders || [])
    .filter((f) => !f.deletedAt)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** Signature of the menu as last built, so no-op writes don't churn the menu. */
let lastBuiltSig = null;

/**
 * Rebuild the full menu tree (debounced). Accepts an explicit folder list
 * (from a storage change) so it works even before the SW's snapshot is
 * hydrated; falls back to the hydrated snapshot otherwise.
 */
function buildMenu(folders) {
  if (rebuildTimer) clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    rebuildTimer = null;
    if (!hasMenus()) return;
    const api = getMenus();
    const list = normalizeFolders(folders ?? getSnapshot().folders);
    lastBuiltSig = foldersSignature(list);

    api.removeAll(() => {
      api.create({ id: UM_MENU_ID, title: "Undistracted Me", contexts: CONTEXTS });

      // Save to Pocket (submenu: Default + folders).
      api.create({ id: POCKET_MENU_ID, parentId: UM_MENU_ID, title: "Save to Pocket", contexts: CONTEXTS });
      api.create({
        id: POCKET_FOLDER_DEFAULT_ID,
        parentId: POCKET_MENU_ID,
        title: "Default",
        contexts: CONTEXTS,
      });
      if (list.length > 0) {
        api.create({
          id: `${POCKET_MENU_ID}-sep`,
          parentId: POCKET_MENU_ID,
          type: "separator",
          contexts: CONTEXTS,
        });
        for (const f of list) {
          api.create({
            id: `${POCKET_FOLDER_PREFIX}${f.id}`,
            parentId: POCKET_MENU_ID,
            title: f.name,
            contexts: CONTEXTS,
          });
        }
      }

      api.create({
        id: `${UM_MENU_ID}-sep-1`,
        parentId: UM_MENU_ID,
        type: "separator",
        contexts: CONTEXTS,
      });

      // Watch This Page / Watch Selected Element.
      api.create({ id: WATCH_PAGE_ID, parentId: UM_MENU_ID, title: "Watch This Page", contexts: CONTEXTS });
      api.create({
        id: WATCH_SELECTION_ID,
        parentId: UM_MENU_ID,
        title: "Watch Selected Element",
        contexts: CONTEXTS,
      });

      api.create({
        id: `${UM_MENU_ID}-sep-2`,
        parentId: UM_MENU_ID,
        type: "separator",
        contexts: CONTEXTS,
      });

      // Block This Site (submenu).
      api.create({ id: BLOCK_SITE_ID, parentId: UM_MENU_ID, title: "Block This Site", contexts: CONTEXTS });
      api.create({ id: BLOCK_FOREVER_ID, parentId: BLOCK_SITE_ID, title: "Forever", contexts: CONTEXTS });
      api.create({ id: BLOCK_TODAY_ID, parentId: BLOCK_SITE_ID, title: "Until tomorrow", contexts: CONTEXTS });
      api.create({ id: BLOCK_HOUR_ID, parentId: BLOCK_SITE_ID, title: "1 hour", contexts: CONTEXTS });
      api.create({ id: BLOCK_HALF_HOUR_ID, parentId: BLOCK_SITE_ID, title: "30 minutes", contexts: CONTEXTS });
    });
  }, 80);
}

/**
 * Rebuild the Pocket submenu whenever folders change, from any context (the
 * widget on a new-tab page, another tab or the SW's own first-run seed).
 *
 * Registered at module top level so it survives service-worker restarts: Chrome
 * suspends the SW after ~30s idle, and a listener wired through a one-time
 * setup would be lost on the next wake. A top-level listener re-registers on
 * every wake.
 */
if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const foldersChange = changes[POCKET_KEYS.folders];
    if (!foldersChange) return;
    const next = normalizeFolders(foldersChange.newValue);
    if (foldersSignature(next) === lastBuiltSig) return;
    buildMenu(next);
  });
}

/**
 * Register the context menu on install/startup. Waits for hydration so the
 * initial build reflects the persisted folder list, then builds the tree.
 */
export async function setupContextMenu() {
  if (!hasMenus()) return;
  await whenHydrated();
  buildMenu();
}

// --- Click routing --------------------------------------------------------

/** Resolve the URL to act on: a right-clicked link's target wins, else page. */
function targetUrl(info, tab) {
  return (info?.linkUrl || info?.pageUrl || tab?.url || "").trim();
}

/** Minutes from now until 23:59:59.999 (for "Until tomorrow"). */
function minutesUntilMidnight() {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return Math.max(1, Math.ceil((end - now) / 60000));
}

/** Brief host label for the feedback toast. */
function hostLabel(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function blockFor(info, tab, durationMinutes, label) {
  const url = targetUrl(info, tab);
  if (!/^https?:\/\//i.test(url)) return;
  await blockSite(url, durationMinutes);
  const host = hostLabel(url);
  injectToast(tab?.id, host ? `Blocked ${host}${label ? ` (${label})` : ""}` : "Site blocked");
}

/**
 * Route a context-menu click. `info.menuItemId` identifies the action; the
 * Pocket submenu is delegated to the existing save handler.
 */
export async function handleContextMenuClick(info, tab) {
  const id = info?.menuItemId;
  if (!id) return;

  // Save to Pocket: parent + Default + folder entries.
  if (id === POCKET_MENU_ID || id === POCKET_FOLDER_DEFAULT_ID) {
    return handlePocketSave(info, tab, null);
  }
  if (typeof id === "string" && id.startsWith(POCKET_FOLDER_PREFIX)) {
    return handlePocketSave(info, tab, id.slice(POCKET_FOLDER_PREFIX.length));
  }

  // Watcher.
  if (id === WATCH_PAGE_ID) return watchPage(info, tab);
  if (id === WATCH_SELECTION_ID) return startElementSelection(tab);

  // Site blocker.
  if (id === BLOCK_FOREVER_ID) return blockFor(info, tab, -1, "forever");
  if (id === BLOCK_TODAY_ID) return blockFor(info, tab, minutesUntilMidnight(), "until tomorrow");
  if (id === BLOCK_HOUR_ID) return blockFor(info, tab, 60, "1 hour");
  if (id === BLOCK_HALF_HOUR_ID) return blockFor(info, tab, 30, "30 minutes");
}
