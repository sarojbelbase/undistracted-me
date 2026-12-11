import { useState, useCallback } from "react";
import { FaviconIcon } from "../../components/ui/FaviconIcon";
import { faviconCache, getHostname } from "../../utilities/favicon";

/**
 * A rounded square that holds a link icon. Letter mode sits on the accent
 * colour; a favicon that could not be fetched falls back to a letter on a
 * quiet neutral plate, so a missing icon still looks deliberate.
 *
 * `bare` drops the plate around a loaded favicon (the 1x1 tile, where the card
 * itself carries the favicon colour). Fallback and letter plates always show.
 */
export const IconPlate = ({ url, size, iconMode = "favicon", bare = false, onColor }) => {
  const host = getHostname(url);
  const [fallback, setFallback] = useState(() => faviconCache.get(host) === "");
  const onSettled = useCallback(() => setFallback(faviconCache.get(host) === ""), [host]);

  const letter = iconMode === "letter";
  const plated = letter || fallback || !bare;
  // The icon size stays fixed while the plate appears (resizing the icon would
  // reset its fallback chain). A bare tile grows a plate around a fallback letter.
  const inner = bare ? size : Math.round(size * 0.62);
  const box = bare ? (fallback && !letter ? Math.round(size * 1.3) : size) : size;
  const style = {
    width: box,
    height: box,
    borderRadius: Math.round(box * 0.28),
    flexShrink: 0,
  };
  if (letter) style.background = "var(--w-accent)";
  else if (plated) {
    style.background = "var(--panel-bg)";
    style.border = "1px solid var(--card-border)";
    style.boxSizing = "border-box";
  }

  return (
    <span className="flex items-center justify-center" style={style}>
      <FaviconIcon
        key={`${url}-${iconMode}`}
        url={url}
        size={inner}
        iconMode={iconMode}
        onColor={onColor}
        onSettled={onSettled}
      />
    </span>
  );
};
