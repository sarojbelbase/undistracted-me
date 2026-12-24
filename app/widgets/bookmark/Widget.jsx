import { Suspense, useState, useRef } from "react";
import { PlusLg } from "../../icons";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSettings } from "../useWidgetSettings";
import { useIsRetro } from "../useRetroCard";
import { WIDGET_SETTINGS_DEFAULTS } from "../../constants/defaults.js";
import { Popup } from "../../components/ui/Popup";
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { GlanceTile } from "../../components/ui/GlanceTile";
import { shorthandFromUrl } from "../../utilities/index";
import { inkOn } from "../../utilities/iconFill";
import { useSiteFill } from "../../hooks/useSiteFill";
import { addBookmark as addSharedBookmark } from "../../data/sharedBookmarks";
import { lazyPanel } from "../lazyPanel";
import { useWidgetSize, DEFAULT_WIDGET_SIZE } from "../WidgetSizeContext";
import { BOOKMARK_COPY as COPY } from './copy';
import config from './config';

const SettingsPanel = lazyPanel(() => import("./Settings"), "BookmarkSettings");
const BookmarkSettings = SettingsPanel.Component;

const AddPanel = lazyPanel(() => import("./Settings"), "BookmarkDialog");
const BookmarkDialog = AddPanel.Component;

// Icon px for non-default sizes, picked from the card's cell size on first
// render (a measured size would refetch the favicon at a second resolution).
// A strip has the name beside the icon, a square below it.
const iconPxFor = ({ cols, rows }) => (Math.min(cols, rows) >= 2 ? 72 : 44);

export const Widget = ({ id, onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, WIDGET_SETTINGS_DEFAULTS.bookmark);
  const [adding, setAdding] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const linkRef = useRef(null);
  const size = useWidgetSize();
  // 1x1 is the default size (and the context fallback outside a grid): the
  // original face, untouched. 2x1 and 2x2 only scale the icon.
  const isDefaultSize = size === DEFAULT_WIDGET_SIZE || (size.cols === 1 && size.rows === 1);
  const { url, name, iconMode = "favicon" } = settings;
  const lettered = iconMode === "letter";
  const [iconColor, onColor] = useSiteFill(url);
  // In Retro the card keeps the color it was given and the icon is printed on it.
  const retro = useIsRetro();
  const fill = retro ? null : lettered ? "var(--w-accent)" : iconColor;

  const hasUrl = Boolean(url && url !== "https://");
  const iconSize = isDefaultSize ? 40 : iconPxFor(size);
  const displayName = name || (hasUrl ? shorthandFromUrl(url) : COPY.title);

  const handleSave = (u, n, mode) => {
    updateSetting("url", u);
    updateSetting("name", n);
    updateSetting("iconMode", mode ?? iconMode);
    // Sync to shared bookmark store so the popup sees it
    addSharedBookmark({ url: u, title: n, iconMode: mode ?? iconMode });
    setAdding(false);
  };

  const settingsContent = (onClose) => (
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

  return (
    <>
      <BaseWidget
        preload={SettingsPanel.preload}
        settingsContent={settingsContent}
        settingsTitle={config.title}
        onRemove={onRemove}
        retroName={hasUrl ? url : undefined}
        cardStyle={fill ? { backgroundColor: fill, backgroundImage: "var(--fill-texture, none)" } : undefined}
      >
        {hasUrl ? (
          <a
            ref={linkRef}
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={displayName}
            className="bm-face"
            data-shape={isDefaultSize ? undefined : size.rows === 1 ? "strip" : "tile"}
            style={fill ? { "--bm-ink": lettered ? "var(--w-accent-fg)" : inkOn(fill) } : undefined}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseEnter={() => {
              if (!isDefaultSize || !linkRef.current) return; // the name is there already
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
              size={iconSize}
              iconMode={iconMode}
              onColor={lettered ? undefined : onColor}
            />
            {isDefaultSize ? null : <span className="bm-face__name">{displayName}</span>}
          </a>
        ) : (
          <GlanceTile
            row={!isDefaultSize && size.rows === 1}
            icon={<PlusLg size={isDefaultSize ? 16 : 20} />}
            label={isDefaultSize ? COPY.tile : COPY.tileWide}
            onClick={() => setAdding(true)}
            onPreload={AddPanel.preload}
            ariaLabel={COPY.dialog.add.submit}
          />
        )}

        {/* Hover popup: portalled via Popup, so it escapes overflow:hidden */}
        {anchor && (
          <Popup anchor={anchor} className="px-3 py-2.5 max-w-50">
            <span
              className="text-xs font-semibold leading-snug"
              style={{ color: "var(--w-ink-1)" }}
            >
              {COPY.open(displayName)}
            </span>
          </Popup>
        )}
      </BaseWidget>

      {adding && (
        <Suspense fallback={null}>
          <BookmarkDialog onSave={handleSave} onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </>
  );
};
