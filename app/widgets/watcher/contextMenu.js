/**
 * Page Watcher: service-worker side of the context-menu watch flow.
 *
 * Three entry points, all ending in a pre-filled dialog on the dashboard:
 *  - "Watch This Page"  → the page; the dialog asks what matters on it.
 *  - "Watch Selected Element" → highlight + click an element on the page, then
 *    watch just that part (auto-generated CSS selector and a name for it).
 *  - "Pick it on the page" in the dialog → opens the page and does the same.
 *
 * The captured values are staged as a one-shot draft in chrome.storage.local
 * (`WATCHER_KEYS.draft`); the widget reads and clears it on mount, so the same
 * mechanism could be reused by future entry points (MCP, popup, …).
 */
import { WATCHER_KEYS } from "./constants";
import { cleanTitle, hostFromUrl, normalizeText } from "./utils";

const DASHBOARD_PATH = "entries/index.html";

function isHttpUrl(url) {
  return /^https?:\/\//i.test(url || "");
}

/** Stage a draft and open the dashboard so the widget can pre-fill the dialog. */
async function stageDraft(draft) {
  try {
    await chrome.storage.local.set({ [WATCHER_KEYS.draft]: draft });
  } catch {
    /* ignore */
  }
  try {
    await chrome.tabs.create({ url: chrome.runtime.getURL(DASHBOARD_PATH) });
  } catch {
    /* ignore */
  }
}

/** Resolve the URL to watch from the click info (link target wins) + tab. */
function targetUrl(info, tab) {
  return (info?.linkUrl || info?.pageUrl || tab?.url || "").trim();
}

/**
 * "Watch This Page": watch the whole page. The URL auto-populates the dialog;
 * the title is the tab title (falling back to the hostname).
 */
export async function watchPage(info, tab) {
  const url = targetUrl(info, tab);
  if (!isHttpUrl(url)) return;
  await stageDraft({
    url,
    title: cleanTitle(tab?.title, url) || hostFromUrl(url),
  });
}

/** Self-contained selection mode, injected via scripting.executeScript. */
function watchSelectionScript() {
  if (window.__umSelectorActive) return;
  window.__umSelectorActive = true;

  function cssEscape(value) {
    if (window.CSS && CSS.escape) return CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
  }

  function unique(sel) {
    try {
      return document.querySelectorAll(sel).length === 1;
    } catch {
      return false;
    }
  }

  // Build a stable, unique-enough selector: prefer a unique id, then a unique
  // data-testid / name / aria-label attribute, then a tag:nth-of-type path.
  function selectorFor(el) {
    if (!el || el.nodeType !== 1) return "";
    if (el.id && unique("#" + cssEscape(el.id))) return "#" + cssEscape(el.id);

    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.documentElement) {
      let part = node.tagName.toLowerCase();
      let found = false;
      for (const attr of ["data-testid", "data-test", "data-qa", "data-cy", "name", "aria-label"]) {
        const v = node.getAttribute && node.getAttribute(attr);
        if (v && !found) {
          const sel = node.tagName.toLowerCase() + "[" + attr + '="' + cssEscape(v) + '"]';
          if (unique(sel)) {
            part = "[" + attr + '="' + cssEscape(v) + '"]';
            found = true;
          }
        }
      }
      if (!found && node.id && unique("#" + cssEscape(node.id))) {
        part = "#" + cssEscape(node.id);
      }
      const parent = node.parentElement;
      if (parent) {
        const sameTag = Array.prototype.filter.call(parent.children, (c) => c.tagName === node.tagName);
        if (sameTag.length > 1) part += ":nth-of-type(" + (sameTag.indexOf(node) + 1) + ")";
      }
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(" > ");
  }

  // What a person would call this part: its own label, the name in front of it in
  // a table or list, or the nearest heading above it.
  function nameFor(el) {
    const NAMES = "h1, h2, h3, h4, h5, h6, legend, label, dt, th, caption";
    const clean = (raw) => normalizeFor(raw || "").replace(/\s*[:*]$/, "");
    const good = (raw) => {
      const name = clean(raw);
      return name && name.length <= 60 && name !== textOf(el) ? name : "";
    };
    const own = good(el.getAttribute("aria-label"));
    if (own) return own;
    const cell = el.closest("td");
    if (cell) {
      const first = good(cell.parentElement?.querySelector("th")?.textContent);
      if (first) return first;
    }
    for (let node = el, up = 0; node && node !== document.body && up < 8; node = node.parentElement, up += 1) {
      for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling) {
        const inside = prev.querySelectorAll(NAMES);
        const name = good(prev.matches(NAMES) ? prev.textContent : inside[inside.length - 1]?.textContent);
        if (name) return name;
      }
    }
    return "";
  }

  const overlay = document.createElement("div");
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;cursor:crosshair;pointer-events:none;background:rgba(76,141,255,0.08);";
  const hint = document.createElement("div");
  hint.style.cssText =
    "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
    "background:rgba(22,22,22,0.94);color:#fff;padding:9px 16px;border-radius:12px;" +
    "font:13px/1.4 -apple-system,'Segoe UI',Roboto,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,0.25);pointer-events:none;";
  hint.textContent = "Click the part of the page to watch · Esc to cancel";
  document.documentElement.appendChild(overlay);
  document.documentElement.appendChild(hint);

  let current = null;

  function textOf(el) {
    return normalizeFor((el && (el.innerText || el.textContent)) || "");
  }
  function normalizeFor(raw) {
    return raw.replace(/\s+/g, " ").trim();
  }

  function cleanup() {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    if (current) current.style.outline = "";
    overlay.remove();
    hint.remove();
    window.__umSelectorActive = false;
  }

  function send(payload) {
    try {
      chrome.runtime.sendMessage({ type: "WATCHER_SELECTION_DONE", payload });
    } catch {
      /* ignore */
    }
  }

  function onMove(e) {
    if (current === e.target) return;
    if (current) current.style.outline = "";
    current = e.target;
    if (current && current.style) current.style.outline = "2px solid #4c8dff";
  }

  function onClick(e) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const el = e.target;
    const payload = {
      url: location.href,
      title: document.title,
      selector: selectorFor(el),
      part: nameFor(el),
      text: textOf(el),
    };
    cleanup();
    send(payload);
  }

  function onKey(e) {
    if (e.key === "Escape") {
      cleanup();
      send({ canceled: true });
    }
  }

  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);
}

/**
 * "Watch Selected Element": inject the hover-to-select overlay. Falls back to a
 * whole-page watch when the tab cannot be scripted (chrome://, web store, …).
 */
export async function startElementSelection(tab) {
  const tabId = tab?.id;
  if (tabId == null || typeof chrome === "undefined" || !chrome.scripting) {
    return watchPage({}, tab);
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId }, func: watchSelectionScript });
  } catch {
    await watchPage({}, tab);
  }
}

/** Handle the selection result message, staging it as a draft. */
export async function handleSelectionDone(payload, tab) {
  const editing = await pickedFor(tab?.id);
  if (!payload || payload.canceled) return;
  const url = payload.url || tab?.url || "";
  if (!isHttpUrl(url)) return;
  await stageDraft({
    url,
    title: cleanTitle(payload.title, url) || hostFromUrl(url),
    kind: "part",
    selector: payload.selector || "",
    part: normalizeText(payload.part),
    snippet: normalizeText(payload.text || ""),
    ...(editing ? { editing } : {}),
  });
}

// ─── Picking a part from the dialog ──────────────────────────────────────────

/** Which watch the tab was opened for, if the dialog was editing one. */
async function pickedFor(tabId) {
  const key = WATCHER_KEYS.pick;
  const pick = (await chrome.storage.session?.get(key))?.[key];
  if (!pick || pick.tabId !== tabId) return null;
  await chrome.storage.session.remove(key);
  return pick.editing ?? null;
}

/** Open the page and let the person click the part. `editing` is a watch id. */
export async function pickPart({ url, editing }) {
  if (!isHttpUrl(url)) return;
  const tab = await chrome.tabs.create({ url });
  await chrome.storage.session?.set({ [WATCHER_KEYS.pick]: { tabId: tab.id, editing } });
  const onUpdated = (tabId, info, now) => {
    if (tabId !== tab.id || info.status !== "complete") return;
    chrome.tabs.onUpdated.removeListener(onUpdated);
    startElementSelection(now);
  };
  chrome.tabs.onUpdated.addListener(onUpdated);
}
