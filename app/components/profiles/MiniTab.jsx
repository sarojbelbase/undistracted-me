/**
 * MiniTab: a new tab, drawn small. The real background, widget style and accent
 * of a profile, with its widgets where they are. Only a picture: whoever shows
 * it says the same in words beside it.
 *
 * Props:
 *   look  { isDark, accent, cardStyle, palette, retroAccent, canvasBg }
 *   map   [{ id, type, icon, color, x, y, w, h }] in grid columns and rows (inside.js)
 */
import { useState } from 'react';
import { useCanvasBg } from '../../hooks/useCanvasBg';
import { lookVars } from '../../theme/paint';
import { retroCardVars, retroFill } from '../../theme/retro';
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

/** In Retro each widget has a color of its own. */
const retroMini = ({ type, color }) => {
  const vars = retroCardVars(retroFill(type, color));
  return { '--mini-card': vars['--card-bg'], '--mini-line': 'transparent', '--mini-accent': vars['--w-mono'] };
};

export function MiniTab({ look, map }) {
  const { isDark, canvasBg, cardStyle } = look;
  const theme = lookVars(look, isDark);
  const bg = useCanvasBg(look);
  const [broken, setBroken] = useState(null);
  const scene = sceneFor({ canvasBg, cardStyle }, 'canvas');
  const photo = scene.kind === 'image' ? small(scene.url) : null;
  const page = { solid: bg.solidBg, orb: bg.orbPageBg, image: canvasBg?.color || '#18191b' }[scene.kind];

  return (
    <div
      aria-hidden="true"
      className="mini-tab"
      data-moving={scene.kind === 'orb' || undefined}
      style={{
        '--mini-page': page,
        '--w-page-bg': theme['--w-page-bg'],
        '--mini-card': theme['--card-bg'],
        '--mini-line': theme['--card-border'],
        '--mini-accent': theme['--w-accent'],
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
              <span className="mini-tab__card" style={cardStyle === 'retro' ? retroMini(widget) : undefined}>
                {widget.w >= ICON_MIN.w && widget.h >= ICON_MIN.h && <Icon size={11} />}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
