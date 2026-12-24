/**
 * MiniTab: a new tab, drawn small. The real background, widget style and accent
 * of a profile, with its widgets where they are. Only a picture: whoever shows
 * it says the same in words beside it.
 *
 * Props:
 *   look  { isDark, accent, cardStyle, canvasBg }
 *   map   [{ id, icon, x, y, w, h }] in grid columns and rows (inside.js)
 */
import { useState } from 'react';
import { resolveAccentHex } from '../../constants/accents';
import { useCanvasBg } from '../../hooks/useCanvasBg';
import { THEME_PROFILES } from '../../theme/profiles';
import { sceneFor } from '../../utilities/wallpaper';
import { BP_COLS } from '../../widgets/sizeScale';
import { resolveWidgetIcon } from '../../widgets/widgetIcons';

/** Width over height, as in .mini-tab. */
const RATIO = 2.35;
/** One grid row in grid columns, in a window 1440 px wide. */
const ROW = 0.765;
const ICON_MIN = { w: 7, h: 7 };

const percent = (n) => `${(n * 100).toFixed(2)}%`;
const place = ({ x, y, w, h }) => ({
  left: percent(x / BP_COLS.lg),
  top: percent((y * ROW * RATIO) / BP_COLS.lg),
  width: percent(w / BP_COLS.lg),
  height: percent((h * ROW * RATIO) / BP_COLS.lg),
});

/** The photo at the size it is drawn at. Other addresses stay as they are. */
const small = (url) =>
  (url?.startsWith('https://images.unsplash.com/') ? url.replace(/([?&]w=)\d+/, '$1640') : url);

export function MiniTab({ look, map }) {
  const { isDark, accent, canvasBg } = look;
  const style = THEME_PROFILES[look.cardStyle] ? look.cardStyle : 'paper';
  const theme = THEME_PROFILES[style][isDark ? 'dark' : 'light'];
  const bg = useCanvasBg({ canvasBg, isDark, accent, cardStyle: style });
  const [broken, setBroken] = useState(null);
  const scene = sceneFor({ canvasBg }, 'canvas');
  const photo = scene.kind === 'image' ? small(scene.url) : null;
  const page = { solid: bg.solidBg, orb: bg.orbPageBg, image: canvasBg?.color || '#18191b' }[scene.kind];

  return (
    <div
      aria-hidden="true"
      className="mini-tab"
      data-card={style}
      data-moving={scene.kind === 'orb' || undefined}
      style={{
        '--mini-page': page,
        '--w-page-bg': theme['--w-page-bg'],
        '--mini-card': theme['--card-bg'],
        '--mini-line': theme['--card-border'],
        '--mini-accent': resolveAccentHex(accent, isDark),
      }}
    >
      {photo && photo !== broken && (
        <img src={photo} alt="" loading="lazy" decoding="async" onError={() => setBroken(photo)} />
      )}
      <div className="mini-tab__grid">
        {map.map((widget) => {
          const Icon = resolveWidgetIcon(widget.icon);
          return (
            <span key={widget.id} className="mini-tab__cell" style={place(widget)}>
              <span className="mini-tab__card">
                {widget.w >= ICON_MIN.w && widget.h >= ICON_MIN.h && <Icon size={11} />}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
