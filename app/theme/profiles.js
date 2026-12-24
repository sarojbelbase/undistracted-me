/**
 * ─── Theme Profiles: Single Source of Truth ─────────────────────────────────
 *
 * Every styling dimension of the app lives here, as a complete self-contained
 * map per theme (paper / glass / comic) × context:
 *
 *   light : canvas (dashboard) mode, light
 *   dark  : canvas (dashboard) mode, dark
 *   focus : Focus Mode (ALWAYS renders over a dark photo/orb backdrop)
 *
 * Each map is a flat set of CSS custom-property values (`--w-*`, `--card-*`,
 * `--fm-*`). Components reference the vars, never the raw values: so switching
 * theme (or mode) swaps the whole profile at once with no component churn and
 * no `[style*="rgba(...)"]` CSS override hacks.
 *
 * applyTheme() (theme.js) applies `[theme][mode]` to :root.
 * FocusMode/theme.jsx reads `[theme].focus` onto the .fm-root div.
 * theme/canvas.js and every component read the resulting CSS vars.
 *
 * SEMANTIC colors (success / danger / sunrise / sunset) are shared across
 * themes: a "success" is green regardless of surface style: but their
 * tinted bg/border alphas are per-theme where the surface demands it.
 */

import { paperTexture } from "./textures";

// Built once at load; each is a small data-URI SVG tile set (see textures.js).
const PAPER_L = paperTexture(false);
const PAPER_D = paperTexture(true);

// ─── Shared semantic tokens ──────────────────────────────────────────────────
const SEMANTIC = {
  light: {
    // Shared paper grain (set per-profile by paper only); see theme/textures.js
    "--w-surface-texture": "none",
    "--w-surface-texture-size": "auto",
    "--w-danger": "#ef4444",
    "--w-danger-bg": "rgba(239,68,68,0.08)",
    "--w-danger-border": "rgba(239,68,68,0.22)",
    "--w-success": "#22c55e",
    "--w-success-bg": "rgba(34,197,94,0.12)",
    "--w-success-border": "rgba(34,197,94,0.28)",
    "--w-sunrise": "#f59e0b",
    "--w-sunset": "#8b5cf6",
  },
  dark: {
    "--w-surface-texture": "none",
    "--w-surface-texture-size": "auto",
    "--w-danger": "#f87171",
    "--w-danger-bg": "rgba(239,68,68,0.09)",
    "--w-danger-border": "rgba(239,68,68,0.22)",
    "--w-success": "#4ade80",
    "--w-success-bg": "rgba(34,197,94,0.12)",
    "--w-success-border": "rgba(34,197,94,0.28)",
    "--w-sunrise": "#fbbf24",
    "--w-sunset": "#a78bfa",
  },
};

// ─── Base ink / surface scale (glass = neutral baseline) ─────────────────────
const BASE_LIGHT = {
  "--w-ink-1": "#111111",
  "--w-ink-2": "#222222",
  "--w-ink-3": "#3d3d3d",
  "--w-ink-4": "#4d4d4d",
  "--w-ink-5": "#666666",
  "--w-ink-6": "#8a8a8a",
  "--w-surface": "#f5f5f5",
  "--w-surface-2": "#f0f0f0",
  "--w-surface-3": "#e8e8e8",
  "--w-border": "#e0e0e0",
  "--w-divider": "rgba(0,0,0,0.1)",
  "--w-page-bg": "#ebebeb",
  // Menus, popups and other things that float over the cards. Glass has its own.
  "--float-bg": "var(--card-bg)",
  "--float-texture": "var(--card-texture)",
  "--float-texture-size": "var(--card-texture-size)",
  "--float-texture-repeat": "var(--card-texture-repeat)",
  "--float-blur": "none",
  "--card-texture-position": "0 0",
  "--card-texture-attachment": "scroll",
  "--card-texture-repeat": "repeat",
  // Over a card painted with a color of its own, a bookmark say.
  "--fill-texture": "var(--card-texture)",
};

const BASE_DARK = {
  "--w-ink-1": "#f2f2f2",
  "--w-ink-2": "#e0e0e0",
  "--w-ink-3": "#c4c4c4",
  "--w-ink-4": "#a0a0a0",
  "--w-ink-5": "#888888",
  "--w-ink-6": "#6e6e6e",
  "--w-surface": "#1c1c1c",
  "--w-surface-2": "#252525",
  "--w-surface-3": "#2a2a2a",
  "--w-border": "#333333",
  "--w-divider": "rgba(255,255,255,0.12)",
  "--w-page-bg": "#141414",
  // Menus, popups and other things that float over the cards. Glass has its own.
  "--float-bg": "var(--card-bg)",
  "--float-texture": "var(--card-texture)",
  "--float-texture-size": "var(--card-texture-size)",
  "--float-texture-repeat": "var(--card-texture-repeat)",
  "--float-blur": "none",
  "--card-texture-position": "0 0",
  "--card-texture-attachment": "scroll",
  "--card-texture-repeat": "repeat",
  // Over a card painted with a color of its own, a bookmark say.
  "--fill-texture": "var(--card-texture)",
};

// ─── Focus Mode shared semantic (always dark context) ────────────────────────
const FM_SEMANTIC = {
  "--fm-card-texture-position": "0 0",
  "--fm-card-texture-attachment": "scroll",
  "--fm-card-texture-repeat": "repeat",
  "--fm-success": "#4ade80",
  "--fm-success-bg": "rgba(74,222,128,0.14)",
  "--fm-success-border": "rgba(74,222,128,0.30)",
  "--fm-success-dot": "#22c55e",
  "--fm-sync-bg": "rgba(34,197,94,0.12)",
  "--fm-sync-border": "rgba(34,197,94,0.28)",
  "--fm-danger": "#f87171",
  "--fm-danger-bg": "rgba(239,68,68,0.09)",
  "--fm-danger-border": "rgba(239,68,68,0.22)",
  "--fm-danger-hover-bg": "rgba(239,68,68,0.16)",
  "--fm-stock-up": "#4ade80",
  "--fm-stock-up-bg": "rgba(74,222,128,0.12)",
  "--fm-stock-down": "#f87171",
  "--fm-stock-down-bg": "rgba(248,113,113,0.12)",
};

// ─── Glass ───────────────────────────────────────────────────────────────────
// A card shows the frosted copy of the wallpaper (components/wallpaper/glass.js)
// at the place it covers, so it needs no backdrop-filter. Never add one to
// something that is always on screen: each keeps a layer of its own and blurs
// again on every frame. Only what floats over the cards has a small one, while
// it is open.
// A gradient that may repeat is kept as a bitmap for each card, even when it
// fills the card once. So every layer that fills its box says no-repeat.
const glassCard = (light) => ({
  "--card-texture": `linear-gradient(160deg, rgb(255 255 255 / ${light}), transparent 42%), var(--glass-pic, none)`,
  "--fill-texture": `linear-gradient(160deg, rgb(255 255 255 / ${light / 2}), transparent 42%)`, // no picture over the color
  "--card-texture-size": "100% 100%, cover, cover",
  "--card-texture-position": "0 0, center, center",
  "--card-texture-attachment": "scroll, fixed, fixed",
  "--card-texture-repeat": "no-repeat",
});
const FLOAT_BLUR = "blur(8px) saturate(140%)";

// ─── The profiles ─────────────────────────────────────────────────────────────
export const THEME_PROFILES = {
  // ═══ GLASS: frosted, translucent, cinematic ═══════════════════════════════
  glass: {
    light: {
      ...BASE_LIGHT,
      ...SEMANTIC.light,
      "--card-bg": "rgba(255,255,255,0.65)",
      "--card-border": "rgba(255,255,255,0.50)",
      "--card-border-width": "1px",
      "--input-border": "rgba(255,255,255,0.50)",
      "--card-radius": "1rem",
      "--card-shadow":
        "inset 0 1px 0 rgba(255,255,255,0.95), inset 0 -10px 16px -14px rgba(255,255,255,0.9), 0 1px 2px rgba(0,0,0,0.07), 0 10px 28px -10px rgba(0,0,0,0.2)",
      ...glassCard(0.4),
      "--float-bg": "rgba(255,255,255,0.88)",
      "--float-texture": "none",
      "--float-blur": FLOAT_BLUR,
      "--panel-bg": "rgba(255,255,255,0.70)",
      "--modal-bg": "rgba(255,255,255,0.92)",
      "--modal-shadow":
        "0 8px 40px rgba(0,0,0,0.12), 0 1px 4px rgba(0,0,0,0.05)",
      "--modal-overlay-bg": "rgba(0,0,0,0.08)",
      "--modal-overlay-blur": "blur(12px) saturate(150%) brightness(1.05) contrast(0.95)",
    },
    dark: {
      ...BASE_DARK,
      ...SEMANTIC.dark,
      "--card-bg": "rgba(255,255,255,0.12)",
      "--card-border": "rgba(255,255,255,0.16)",
      "--card-border-width": "1px",
      "--input-border": "rgba(255,255,255,0.16)",
      "--card-radius": "1rem",
      "--card-shadow":
        "inset 0 1px 0 rgba(255,255,255,0.26), inset 0 -12px 18px -16px rgba(255,255,255,0.3), 0 1px 2px rgba(0,0,0,0.3), 0 10px 28px -8px rgba(0,0,0,0.42)",
      ...glassCard(0.1),
      "--float-bg": "rgba(40,40,44,0.88)",
      "--float-texture": "none",
      "--float-blur": FLOAT_BLUR,
      "--panel-bg": "rgba(255,255,255,0.07)",
      "--modal-bg": "#1c1c1e",
      "--modal-shadow":
        "0 8px 40px rgba(0,0,0,0.65), 0 2px 8px rgba(0,0,0,0.35)",
      "--modal-overlay-bg": "rgba(0,0,0,0.22)",
      "--modal-overlay-blur": "blur(10px) saturate(150%)",
      // Ink override: glass dark is translucent (~#2e2e effective bg), needs brighter muted tiers
      "--w-ink-4": "#c8c8c8",
      "--w-ink-5": "#c2c2c2",
      "--w-ink-6": "#b8b8b8",
    },
    focus: {
      ...FM_SEMANTIC,
      "--fm-card-bg": "rgba(0,0,0,0.38)",
      "--fm-card-border": "rgba(255,255,255,0.18)",
      "--fm-card-shadow": "inset 0 1px 0 rgba(255,255,255,0.14), 0 2px 16px rgba(0,0,0,0.28)",
      "--fm-card-border-width": "1px",
      "--fm-card-radius": "14px",
      "--fm-card-texture": "var(--glass-pic, none)",
      "--fm-card-texture-size": "cover",
      "--fm-card-texture-position": "center",
      "--fm-card-texture-attachment": "fixed",
      "--fm-card-texture-repeat": "no-repeat",
      "--fm-surface": "rgba(255,255,255,0.08)",
      "--fm-surface-2": "rgba(255,255,255,0.14)",
      "--fm-border": "rgba(255,255,255,0.12)",
      "--fm-divider": "rgba(255,255,255,0.07)",
      "--fm-section-bg": "rgba(255,255,255,0.06)",
      "--fm-section-border": "rgba(255,255,255,0.09)",
      "--fm-ink-1": "rgba(255,255,255,0.96)",
      "--fm-ink-2": "rgba(255,255,255,0.82)",
      "--fm-ink-3": "rgba(255,255,255,0.55)",
      "--fm-ink-4": "rgba(255,255,255,0.32)",
      "--fm-toggle-thumb": "#ffffff",
      "--fm-toggle-shadow": "0 1px 3px rgba(0,0,0,0.4)",
      "--fm-toggle-off-bg": "rgba(255,255,255,0.14)",
      "--fm-close-bg": "rgba(255,255,255,0.08)",
      "--fm-close-bg-hover": "rgba(255,255,255,0.14)",
      "--fm-close-border": "rgba(255,255,255,0.12)",
      "--fm-close-color": "rgba(255,255,255,0.55)",
      "--fm-spinner-ring": "rgba(255,255,255,0.10)",
      "--fm-spinner-active": "rgba(255,255,255,0.60)",
      "--fm-icon-stroke": "rgba(255,255,255,0.75)",
      "--fm-icon-stroke-muted": "rgba(255,255,255,0.65)",
      "--fm-popover-bg": "rgba(12,12,16,0.86)",
      "--fm-popover-border": "rgba(255,255,255,0.11)",
      "--fm-popover-shadow":
        "0 8px 32px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06)",
      "--fm-orb-bg": "#060608",
    },
  },

  // ═══ PAPER: reMarkable-inspired, warm, tactile, calm ══════════════════════
  paper: {
    light: {
      ...BASE_LIGHT,
      ...SEMANTIC.light,
      // Cream paper: warmer ink tiers read as deliberate ink, not faded grey.
      "--w-ink-5": "#5a5a5a",
      "--w-ink-6": "#767676",
      "--w-divider": "rgba(59,52,45,0.16)",
      "--w-page-bg": "#ede2cc",
      "--card-bg": "#fbf8f1",
      "--card-border": "rgba(59,52,45,0.14)",
      "--card-border-width": "1px",
      "--input-border": "rgba(0,0,0,0.14)",
      "--card-radius": "10px 9px 11px 9px",
      // A sheet on a desk: a hairline where it touches, a soft one below it.
      "--card-shadow":
        "0 1px 1.5px rgba(74,58,38,0.18), 0 2px 5px -1px rgba(74,58,38,0.10), 0 12px 22px -10px rgba(74,58,38,0.22)",
      "--w-surface-texture": PAPER_L.image,
      "--w-surface-texture-size": PAPER_L.size,
      // The light of a window at the top left, over the grain.
      "--card-texture":
        "linear-gradient(135deg, rgba(255,255,255,0.5), rgba(255,255,255,0) 42%, rgba(74,58,38,0.035)), var(--w-surface-texture)",
      // Over a strong color that much light looks like plastic.
      "--fill-texture":
        "linear-gradient(135deg, rgba(255,255,255,0.08), rgba(255,255,255,0) 42%, rgba(74,58,38,0.035)), var(--w-surface-texture)",
      "--card-texture-size": "100% 100%, var(--w-surface-texture-size)",
      "--card-texture-repeat": "no-repeat, repeat",
      "--panel-bg": "#fffdf8",
      "--modal-bg": "#fbf8f1",
      "--modal-shadow":
        "0 1px 1.5px rgba(74,58,38,0.18), 0 4px 10px -2px rgba(74,58,38,0.12), 0 24px 44px -16px rgba(74,58,38,0.30)",
      "--modal-overlay-bg": "rgba(0,0,0,0.28)",
      "--modal-overlay-blur": "none",
    },
    dark: {
      ...BASE_DARK,
      ...SEMANTIC.dark,
      // Warm dark paper + parchment-adjacent ink tones.
      "--w-ink-5": "#a6a6a6",
      "--w-ink-6": "#8c8c8c",
      "--w-divider": "rgba(236,228,212,0.14)",
      "--w-page-bg": "#110f0b",
      "--card-bg": "#1c1914",
      "--card-border": "rgba(236,228,212,0.12)",
      "--card-border-width": "1px",
      "--input-border": "rgba(245,239,228,0.16)",
      "--card-radius": "10px 9px 11px 9px",
      "--card-shadow":
        "0 1px 1.5px rgba(0,0,0,0.45), 0 2px 5px -1px rgba(0,0,0,0.30), 0 12px 22px -10px rgba(0,0,0,0.55)",
      "--w-surface-texture": PAPER_D.image,
      "--w-surface-texture-size": PAPER_D.size,
      "--card-texture":
        "linear-gradient(135deg, rgba(255,244,222,0.035), rgba(255,244,222,0) 42%, rgba(0,0,0,0.12)), var(--w-surface-texture)",
      "--card-texture-size": "100% 100%, var(--w-surface-texture-size)",
      "--card-texture-repeat": "no-repeat, repeat",
      "--panel-bg": "#242118",
      "--modal-bg": "#1c1914",
      "--modal-shadow":
        "0 4px 16px rgba(0,0,0,0.5), 0 8px 40px rgba(0,0,0,0.55)",
      "--modal-overlay-bg": "rgba(0,0,0,0.5)",
      "--modal-overlay-blur": "none",
    },
    focus: {
      ...FM_SEMANTIC,
      // Paper over a dark photo: opaque warm dark paper, soft ambient shadow,
      // warm parchment ink. Calmer than comic (no hard offset shadow).
      "--fm-card-bg": "#1c1914",
      "--fm-card-border": "rgba(245,239,228,0.14)",
      "--fm-card-shadow": "0 2px 16px rgba(0,0,0,0.40)",
      "--fm-card-border-width": "1px",
      "--fm-card-radius": "10px 9px 11px 9px",
      "--fm-card-texture": PAPER_D.image,
      "--fm-card-texture-size": PAPER_D.size,
      "--fm-surface": "rgba(245,239,228,0.07)",
      "--fm-surface-2": "rgba(245,239,228,0.12)",
      "--fm-border": "rgba(245,239,228,0.14)",
      "--fm-divider": "rgba(245,239,228,0.08)",
      "--fm-section-bg": "rgba(245,239,228,0.05)",
      "--fm-section-border": "rgba(245,239,228,0.10)",
      "--fm-ink-1": "#f5efe4",
      "--fm-ink-2": "#e6dfd2",
      "--fm-ink-3": "#b8b0a2",
      "--fm-ink-4": "#8a8377",
      "--fm-toggle-thumb": "#f5efe4",
      "--fm-toggle-shadow": "0 1px 3px rgba(0,0,0,0.4)",
      "--fm-toggle-off-bg": "rgba(245,239,228,0.14)",
      "--fm-close-bg": "rgba(245,239,228,0.08)",
      "--fm-close-bg-hover": "rgba(245,239,228,0.14)",
      "--fm-close-border": "rgba(245,239,228,0.14)",
      "--fm-close-color": "rgba(245,239,228,0.55)",
      "--fm-spinner-ring": "rgba(245,239,228,0.12)",
      "--fm-spinner-active": "rgba(245,239,228,0.60)",
      "--fm-icon-stroke": "rgba(245,239,228,0.80)",
      "--fm-icon-stroke-muted": "rgba(245,239,228,0.65)",
      "--fm-popover-bg": "rgba(20,18,14,0.90)",
      "--fm-popover-border": "rgba(245,239,228,0.12)",
      "--fm-popover-shadow":
        "0 8px 32px rgba(0,0,0,0.55), inset 0 1px 0 rgba(245,239,228,0.06)",
      "--fm-orb-bg": "#0a0806",
    },
  },

  // ═══ COMIC: newsprint, thick ink, hard offset shadows ═════════════════════
  comic: {
    light: {
      ...BASE_LIGHT,
      ...SEMANTIC.light,
      "--w-ink-5": "#525252",
      "--w-ink-6": "#6e6e6e",
      "--w-divider": "rgba(0,0,0,0.12)",
      "--w-page-bg": "#ede0c4",
      "--card-bg": "#faf5ec",
      "--card-border": "#111111",
      "--card-border-width": "2px",
      "--input-border": "#111111",
      "--card-radius": "14px 13px 15px 14px",
      "--card-shadow": "4px 4px 0 0 #111111",
      "--card-texture":
        'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(0,0,0,0.018) 2px, rgba(0,0,0,0.018) 3px), repeating-linear-gradient(45deg, transparent 0px, transparent 5px, rgba(0,0,0,0.013) 5px, rgba(0,0,0,0.013) 6px), radial-gradient(circle, rgba(var(--w-accent-rgb), 0.05) 1.5px, transparent 1.5px)',
      "--card-texture-size": "auto, auto, 8px 8px",
      "--panel-bg": "#f2eada",
      "--modal-bg": "#faf5ec",
      "--modal-shadow": "5px 5px 0 0 #111111",
      "--modal-overlay-bg": "rgba(0,0,0,0.45)",
      "--modal-overlay-blur": "none",
    },
    dark: {
      ...BASE_DARK,
      ...SEMANTIC.dark,
      "--w-ink-5": "#9e9e9e",
      "--w-ink-6": "#838383",
      "--w-divider": "rgba(255,255,255,0.12)",
      "--w-page-bg": "#110e09",
      "--card-bg": "#1c1710",
      "--card-border": "#d4c9a8",
      "--card-border-width": "2px",
      "--input-border": "#d4c9a8",
      "--card-radius": "14px 13px 15px 14px",
      "--card-shadow": "4px 4px 0 0 rgba(212,201,168,0.55)",
      "--card-texture":
        'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(255,255,255,0.022) 2px, rgba(255,255,255,0.022) 3px), repeating-linear-gradient(45deg, transparent 0px, transparent 5px, rgba(255,255,255,0.016) 5px, rgba(255,255,255,0.016) 6px), radial-gradient(circle, rgba(var(--w-accent-rgb), 0.05) 1.5px, transparent 1.5px)',
      "--card-texture-size": "auto, auto, 8px 8px",
      "--panel-bg": "#241e15",
      "--modal-bg": "#1c1710",
      "--modal-shadow": "5px 5px 0 0 #d4c9a8",
      "--modal-overlay-bg": "rgba(0,0,0,0.62)",
      "--modal-overlay-blur": "none",
    },
    focus: {
      ...FM_SEMANTIC,
      "--fm-card-bg": "#1c1710",
      "--fm-card-border": "#c8bc9c",
      "--fm-card-shadow": "4px 4px 0 0 rgba(200,188,156,0.55)",
      "--fm-card-border-width": "2px",
      "--fm-card-radius": "14px 13px 15px 14px",
      "--fm-card-texture": 'url("/textures/comic-noise.webp")',
      "--fm-card-texture-size": "200px 200px",
      "--fm-surface": "rgba(200,188,156,0.08)",
      "--fm-surface-2": "rgba(200,188,156,0.14)",
      "--fm-border": "rgba(200,188,156,0.20)",
      "--fm-divider": "rgba(200,188,156,0.10)",
      "--fm-section-bg": "rgba(200,188,156,0.06)",
      "--fm-section-border": "rgba(200,188,156,0.12)",
      "--fm-ink-1": "#f2e8d5",
      "--fm-ink-2": "#e0d4b8",
      "--fm-ink-3": "#c4b898",
      "--fm-ink-4": "#a09878",
      "--fm-toggle-thumb": "#f2e8d5",
      "--fm-toggle-shadow": "0 1px 3px rgba(0,0,0,0.4)",
      "--fm-toggle-off-bg": "rgba(200,188,156,0.16)",
      "--fm-close-bg": "rgba(200,188,156,0.12)",
      "--fm-close-bg-hover": "rgba(200,188,156,0.18)",
      "--fm-close-border": "#c8bc9c",
      "--fm-close-color": "rgba(200,188,156,0.55)",
      "--fm-spinner-ring": "rgba(200,188,156,0.14)",
      "--fm-spinner-active": "rgba(200,188,156,0.65)",
      "--fm-icon-stroke": "rgba(200,188,156,0.80)",
      "--fm-icon-stroke-muted": "rgba(200,188,156,0.65)",
      "--fm-popover-bg": "#1c1710",
      "--fm-popover-border": "#c8bc9c",
      "--fm-popover-shadow": "4px 4px 0 0 rgba(200,188,156,0.55)",
      "--fm-orb-bg": "#0a0806",
    },
  },
};

// ─── The UI-facing list (labels shown in Settings → Appearance) ───────────────
export const CARD_STYLES = [
  { id: "paper", label: "Paper" },
  { id: "glass", label: "Glass" },
  { id: "comic", label: "Comic" },
];
