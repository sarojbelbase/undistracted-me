import { useMemo } from "react";
import { ACCENT_COLORS } from "../theme";
import { getOrbRgbById } from "../constants/orbPalettes";
import { APP_SETTINGS_DEFAULTS } from "../constants/defaults";
import { paperLayers } from "../theme/textures";
import bgImage from "../assets/img/bg.webp";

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
 * Computes the solid-mode canvas background.
 *
 * All three card styles use the same mesh-gradient recipe: 5 radial stops
 * derived from the accent colour placed at the 4 viewport corners + centre,
 * with a film-grain tile on top.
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
    cardStyle === "comic"
      ? isDark
        ? "#110e09"
        : "#ede0c4"
      : cardStyle === "paper"
        ? isDark
          ? "#111111"
          : "#f0f0f0"
        : isDark
          ? "#12131a"
          : "#e8eaf0"; // glass

  // ── Mesh gradient: shared by all three card styles ──────────────────────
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

  // ── Glass + Flat + Comic ──────────────────────────────────────────────
  // Film-grain tile on top of the mesh.
  // Paper swaps the film grain for its own (subtler) paper fibre layers so the
  // canvas reads as the same sheet as the cards on top of it.
  if (cardStyle === "paper") {
    return [...paperLayers(isDark), mesh, base].join(", ");
  }
  const grain = grainTile(isDark ? 'dark' : 'light');
  return [grain, mesh, base].join(", ");
}

function computePageBg(bgType, isDark, accent, cardStyle, url, color) {
  if (bgType === "orb") {
    if (isDark) {
      // Give comic mode a warm dark-paper page behind the orb instead of near-black.
      return cardStyle === "comic" ? "#110e09" : "#060608";
    }
    // Light: resolved from --w-page-bg CSS var which is overridden per card style
    // in CARD_STYLE_TOKENS (comic → #ede0c4, glass → #e8eaf0, flat → #f0f0f0).
    return "var(--w-page-bg)";
  }
  if ((bgType === "photo" || bgType === "custom") && url) {
    // The image itself is rendered by CanvasBgImage's crossfade layer (see
    // CanvasBackground.jsx) so switching backgrounds fades like Focus Mode -
    // the page background only carries the dominant colour as a placeholder.
    return color || "#18191b";
  }
  return getSolidGradientBg(isDark, accent, cardStyle);
}

// ── Hook ───────────────────────────────────────────────────────────────────────

/**
 * Canvas background computation. Supported modes: solid (accent mesh gradient),
 * orb (animated gradient), photo (curated image) and custom (image URL).
 */
export function useCanvasBg({
  canvasBg,
  isDark,
  accent,
  cardStyle = APP_SETTINGS_DEFAULTS.cardStyle,
}) {
  const rawType = canvasBg?.type || APP_SETTINGS_DEFAULTS.canvasBg.type;
  // The bundled default image (bg.webp) renders through the same crossfade path
  // as a curated photo: map it to 'photo' so CanvasBackground treats it
  // identically (the `url` becomes the local asset).
  const bgType = rawType === "default" ? "photo" : rawType;
  const bgOrbId = canvasBg?.orbId || APP_SETTINGS_DEFAULTS.canvasBg.orbId;
  const bgUrl = rawType === "default" ? bgImage : canvasBg?.url || null;
  const bgColor = canvasBg?.color || null;

  const bgOrbRgb = useMemo(
    () => (bgOrbId === "accent" ? null : getOrbRgbById(bgOrbId)),
    [bgOrbId],
  );

  const pageBg = useMemo(
    () => computePageBg(bgType, isDark, accent, cardStyle, bgUrl, bgColor),
    [bgType, isDark, accent, cardStyle, bgUrl, bgColor],
  );

  // Return a stable object reference so `<CanvasBackground {...bg}>` (and any
  // memoized consumer of it) doesn't re-render on every App render when the
  // underlying values are unchanged.
  return useMemo(
    () => ({ bgType, bgOrbId, bgOrbRgb, bgUrl, bgColor, pageBg }),
    [bgType, bgOrbId, bgOrbRgb, bgUrl, bgColor, pageBg],
  );
}
