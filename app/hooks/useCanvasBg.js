import { useMemo } from "react";
import { ACCENT_COLORS } from "../constants/accents";
import { getOrbRgbById } from "../constants/orbPalettes";
import { APP_SETTINGS_DEFAULTS } from "../constants/defaults";
import { paperLayers } from "../theme/textures";
import { paletteFor } from "../theme/look";
import { hexToRgbList } from "../theme/palettes";
import { THEME_PROFILES } from "../theme/profiles";
import { highlightVars } from "../theme/retro";

// ── Pure helpers ───────────────────────────────────────────────────────────────

// Expand a 6-digit hex string to [r, g, b] integers.
function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

const _cl = (v) => Math.max(0, Math.min(255, Math.round(v)));

// ── Film grain tiles ─────────────────────────────────────────────────────────
// Small seamless bitmap tiles in public/textures/, one and two pixels per CSS
// pixel: fractal noise (feTurbulence, frequency 0.68, 4 octaves) rendered once
// as grey at 22% and 14% opacity. An SVG filter in CSS costs tens of MB of
// renderer memory on every tab.
const grainTile = (tone) =>
  `image-set(url("/textures/grain-${tone}.webp") 1x, url("/textures/grain-${tone}-2x.webp") 2x) 0 0 / 150px 150px`;

/**
 * The plain background.
 *
 * For Paper and Glass, the styles that take the accent: 5 radial stops derived
 * from the accent colour, placed at the 4 viewport corners + centre, with a
 * film-grain tile on top.
 *
 * Per-style base tone sits behind all gradient layers so the overall
 * temperature of the background still reflects the card mode.
 */
function getSolidGradientBg(isDark, accent, cardStyle = APP_SETTINGS_DEFAULTS.cardStyle) {
  // Use the dark-mode tonal accent when rendering a dark background so the
  // shades are derived from the correct hue variant.
  const colorDef = ACCENT_COLORS.find((a) => a.name === accent);
  const accentHex = isDark
    ? (colorDef?.darkHex ?? colorDef?.hex ?? "#1565C0")
    : (colorDef?.hex ?? "#1565C0");

  const [r, g, b] = hexToRgb(accentHex);
  // Per-style base colour: sits as background-color behind all gradient layers.
  const base =
    cardStyle === "paper"
      ? isDark
        ? "#111111"
        : "#f0f0f0"
      : isDark
        ? "#12131a"
        : "#e8eaf0"; // glass

  // ── Mesh gradient: shared by both ───────────────────────────────────────
  // 4 corner radials + 1 centre radial + directional wash.
  //
  // Key principle for widget readability:
  //   - Shifts are ~30% of tonal range: the accent whispers, never shouts.
  //   - All stops use low-alpha rgba so blobs blend softly into each other
  //     and into the base paper/card colour behind them.
  //   - Large ellipse radii + early transparency = no hard edges anywhere.
  const mesh = [
    `radial-gradient(ellipse 82% 72% at 16% 18%, rgba(${_cl(r + 22)},${_cl(g + 22)},${_cl(b + 22)},0.38) 0%, transparent 45%)`,
    `radial-gradient(ellipse 65% 55% at 84% 14%, rgba(${_cl(r + 8)},${_cl(g + 5)},${_cl(b - 6)},0.32) 0%, transparent 40%)`,
    `radial-gradient(ellipse 78% 65% at 87% 82%, rgba(${_cl(r - 17)},${_cl(g - 17)},${_cl(b - 17)},0.30) 0%, transparent 42%)`,
    `radial-gradient(ellipse 64% 70% at 14% 86%, rgba(${_cl(r - 6)},${_cl(g + 4)},${_cl(b + 10)},0.28) 0%, transparent 40%)`,
    `radial-gradient(ellipse 58% 52% at 50% 50%, rgba(${r},${g},${b},0.18) 0%, transparent 55%)`,
    `linear-gradient(142deg, rgba(${_cl(r - 13)},${_cl(g - 13)},${_cl(b - 13)},0.16) 0%, transparent 46%, rgba(${_cl(r + 13)},${_cl(g + 13)},${_cl(b + 13)},0.18) 100%)`,
  ].join(", ");

  // Film-grain tile on top of the mesh.
  // Paper swaps the film grain for its own (subtler) paper fibre layers so the
  // canvas reads as the same sheet as the cards on top of it.
  if (cardStyle === "paper") {
    return [...paperLayers(isDark), mesh, base].join(", ");
  }
  const grain = grainTile(isDark ? 'dark' : 'light');
  return [grain, mesh, base].join(", ");
}

/** The page behind the moving orb. */
const orbPage = (isDark, cardStyle) => {
  if (!isDark) return "var(--w-page-bg)"; // set per card style in theme/profiles.js
  return cardStyle === "retro" ? THEME_PROFILES.retro.dark["--w-page-bg"] : "#060608";
};

/** One flat color behind everything, for the styles that have their own. */
const flatGround = (look, isDark) => {
  const mode = isDark ? "dark" : "light";
  if (look.cardStyle === "retro") return THEME_PROFILES.retro[mode]["--w-page-bg"];
  return paletteFor(look)?.[mode].ground ?? null;
};

// ── Hook ───────────────────────────────────────────────────────────────────────

/**
 * The painted backgrounds: plain (accent mesh) and motion (orb). Pictures and
 * which of them all is on screen are the Wallpaper component's.
 *
 *   solidBg       plain, behind the widgets
 *   focusSolidBg  plain for Focus Mode, which is always dark: seen only until
 *                 its photo is ready
 *   orbPageBg     the page behind the orb
 *   bgOrbRgb      the orb's color, null for the accent
 */
export function useCanvasBg({
  canvasBg,
  isDark,
  accent,
  cardStyle = APP_SETTINGS_DEFAULTS.cardStyle,
  palette,
  retroAccent,
}) {
  const orbId = canvasBg?.orbId || APP_SETTINGS_DEFAULTS.canvasBg.orbId;
  // One stable object, so the layers do not render again with every App render.
  return useMemo(() => ({
    solidBg: flatGround({ cardStyle, palette }, isDark) ?? getSolidGradientBg(isDark, accent, cardStyle),
    focusSolidBg: flatGround({ cardStyle, palette }, true) ?? getSolidGradientBg(true, accent, cardStyle),
    orbPageBg: orbPage(isDark, cardStyle),
    // Retro has black and white for an accent, so there the highlight glows.
    bgOrbRgb: getOrbRgbById(orbId) ?? (cardStyle === "retro" ? hexToRgbList(highlightVars(retroAccent)["--w-pick"]) : null),
  }), [isDark, accent, cardStyle, orbId, palette, retroAccent]);
}
