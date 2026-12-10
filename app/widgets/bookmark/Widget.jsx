import { useState, useEffect, useRef } from "react";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import { BaseSettingsModal } from "../BaseSettingsModal";
import { useWidgetSettings } from "../useWidgetSettings";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults.js";
import { Popup } from "../../components/ui/Popup";
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { shorthandFromUrl } from "../../utilities/index";
import { addBookmark as addSharedBookmark } from "../../data/sharedBookmarks";
import { BookmarkSettings } from "./Settings";
import { getLinks, addLink, removeLink, updateFirstLink, legacyFields, MAX_LINKS } from "./links";

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.bookmark);
  const [showSettings, setShowSettings] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [bgColor, setBgColor] = useState(null);
  const linkRef = useRef(null);
  const { cols, rows } = useWidgetSize();
  const links = getLinks(settings);
  // 1x1 shows one link as a full tile (the original look); bigger cards show a
  // grid of up to cols x rows links.
  const multi = cols * rows > 1;
  const capacity = cols * rows;
  const { url = "", name = "", iconMode = "favicon" } = links[0] ?? {};

  // Persist the link list, mirroring the first link into url/name/iconMode so the
  // popup and older builds (single-link readers) keep working.
  const saveLinks = (next) => {
    updateSetting("links", next);
    const legacy = legacyFields(next);
    updateSetting("url", legacy.url);
    updateSetting("name", legacy.name);
    updateSetting("iconMode", legacy.iconMode);
  };

  // Reset / recompute background colour whenever url or iconMode changes.
  // (Do NOT key on `name`: renaming re-runs this and clears the favicon-derived
  // tint, which FaviconIcon only re-emits on a url/iconMode remount.)
  useEffect(() => {
    if (iconMode === "letter") {
      // Use accent CSS variable: set as string so BaseWidget inlines it.
      // The letter colour uses var(--w-accent-fg) which is guaranteed to contrast.
      setBgColor("var(--w-accent)");
    } else {
      setBgColor(null); // favicon onLoad callback will set it
    }
  }, [url, iconMode]);

  const hasUrl = Boolean(url && url !== "https://");
  const displayName = name || (hasUrl ? shorthandFromUrl(url) : "Bookmark");

  const handleSave = (u, n, mode) => {
    // Edit (or set) the first link; later links are untouched.
    saveLinks(updateFirstLink(links, { url: u, name: n, iconMode: mode ?? iconMode }));
    // Sync to shared bookmark store so the popup sees it
    addSharedBookmark({ url: u, title: n, iconMode: mode ?? iconMode });
    setShowSettings(false);
  };

  const handleAddLink = (u, n, mode) => {
    saveLinks(addLink(links, { url: u, name: n, iconMode: mode ?? "favicon" }));
    addSharedBookmark({ url: u, title: n, iconMode: mode ?? "favicon" });
    setShowSettings(false);
  };

  // Both the ⋯ menu and the + button open identical BaseSettingsModal
  const settingsContent = (onClose) =>
    multi ? (
      <div className="flex flex-col gap-3 px-4 pb-4">
        {links.length > 0 && (
          <ul className="flex flex-col gap-1" role="list">
            {links.map((l) => (
              <li key={l.url} className="flex items-center gap-2">
                <FaviconIcon url={l.url} size={18} iconMode={l.iconMode} />
                <span className="flex-1 truncate text-sm" style={{ color: "var(--w-ink-1)" }}>
                  {l.name || shorthandFromUrl(l.url)}
                </span>
                <button
                  type="button"
                  className="text-xs"
                  style={{ color: "var(--w-ink-3)" }}
                  aria-label={`Remove ${l.name || l.url}`}
                  onClick={() => saveLinks(removeLink(links, l.url))}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {links.length < Math.min(capacity, MAX_LINKS) ? (
          <BookmarkSettings
            url=""
            name=""
            iconMode="favicon"
            submitLabel="Add link"
            onSave={(u, n, mode) => {
              handleAddLink(u, n, mode);
              onClose();
            }}
          />
        ) : (
          <p className="w-caption">This card is full. Make it bigger to add more links.</p>
        )}
      </div>
    ) : (
      <BookmarkSettings
        url={url}
        name={name}
        iconMode={iconMode}
        onSave={(u, n, mode) => {
          handleSave(u, n, mode);
          onClose();
        }}
      />
    );

  const gridFace = (
    <div
      className="flex-1 min-h-0 grid gap-2 p-3 content-center"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {links.slice(0, capacity).map((l) => (
        <a
          key={l.url}
          href={l.url}
          target="_blank"
          rel="noreferrer"
          aria-label={l.name || shorthandFromUrl(l.url)}
          className="flex flex-col items-center justify-center gap-1 min-w-0 rounded-xl py-2 transition-opacity hover:opacity-80 active:opacity-60"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* Letter icons draw in the accent foreground, so they need an accent plate. */}
          <span
            className="flex items-center justify-center"
            style={l.iconMode === "letter" ? { width: 36, height: 36, borderRadius: 10, background: "var(--w-accent)" } : undefined}
          >
            <FaviconIcon url={l.url} size={28} iconMode={l.iconMode} />
          </span>
          <span className="w-caption truncate max-w-full">{l.name || shorthandFromUrl(l.url)}</span>
        </a>
      ))}
      {links.length < Math.min(capacity, MAX_LINKS) && (
        <button
          type="button"
          onClick={() => setShowSettings(true)}
          onMouseDown={(e) => e.stopPropagation()}
          aria-label="Add link"
          className="flex items-center justify-center rounded-xl py-2 transition-opacity hover:opacity-70"
          style={{ color: "var(--w-ink-4)" }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <rect x="7" y="1" width="2" height="14" rx="1" />
            <rect x="1" y="7" width="14" height="2" rx="1" />
          </svg>
        </button>
      )}
    </div>
  );

  return (
    <>
      <BaseWidget
        settingsContent={settingsContent}
        settingsTitle={multi ? "Bookmarks" : hasUrl ? "Update Bookmark" : "Add Bookmark"}
        onRemove={onRemove}
        cardStyle={!multi && bgColor ? { backgroundColor: bgColor } : {}}
      >
        {multi ? gridFace : hasUrl ? (
          <a
            ref={linkRef}
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={displayName}
            className="flex-1 self-stretch flex items-center justify-center transition-opacity hover:opacity-80 active:opacity-60"
            onMouseDown={(e) => e.stopPropagation()}
            onMouseEnter={() => {
              if (!linkRef.current) return;
              const r = linkRef.current.getBoundingClientRect();
              setAnchor({
                left: r.left,
                top: r.top,
                bottom: r.bottom,
                width: r.width,
                height: r.height,
              });
            }}
            onMouseLeave={() => setAnchor(null)}
          >
            <FaviconIcon
              key={`${url}-${iconMode}`}
              url={url}
              size={40}
              iconMode={iconMode}
              onColor={iconMode === "favicon" ? setBgColor : undefined}
            />
          </a>
        ) : (
          // Empty state: + button, opens same central modal
          <button
            onClick={() => setShowSettings(true)}
            onMouseDown={(e) => e.stopPropagation()}
            aria-label="Add bookmark"
            className="flex-1 self-stretch flex items-center justify-center transition-opacity hover:opacity-70 active:opacity-40"
            style={{ color: "var(--w-ink-4)" }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <rect x="7" y="1" width="2" height="14" rx="1" />
              <rect x="1" y="7" width="14" height="2" rx="1" />
            </svg>
          </button>
        )}

        {/* Hover popup: portalled via Popup, so it escapes overflow:hidden */}
        {anchor && (
          <Popup anchor={anchor} className="px-3 py-2.5 max-w-50">
            <span
              className="text-xs font-semibold leading-snug"
              style={{ color: "var(--w-ink-1)" }}
            >
              Go to {displayName}
            </span>
          </Popup>
        )}
      </BaseWidget>

      {/* + button opens the same modal as ⋯ → Settings */}
      {showSettings && (
        <BaseSettingsModal
          title={multi ? "Add link" : hasUrl ? "Update Bookmark" : "Add Bookmark"}
          onClose={() => setShowSettings(false)}
        >
          <div className="px-4 pb-4">
            <BookmarkSettings
              url={multi ? "" : url}
              name={multi ? "" : name}
              iconMode={multi ? "favicon" : iconMode}
              submitLabel={multi ? "Add link" : undefined}
              onSave={multi ? handleAddLink : handleSave}
            />
          </div>
        </BaseSettingsModal>
      )}
    </>
  );
};
