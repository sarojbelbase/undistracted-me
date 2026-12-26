/**
 * ─── Theme Profiles: Single Source of Truth ─────────────────────────────────
 *
 * Every styling dimension of the app lives here, as a complete self-contained
 * map per theme (paper / glass / retro / solid) × context:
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

// ─── Focus Mode without a texture or a see-through card (retro, solid) ───────
const flatFocus = ({ bg, raised, line, ink, sub, muted, radius, page }) => ({
  ...FM_SEMANTIC,
  "--fm-card-bg": bg,
  "--fm-card-border": "transparent",
  "--fm-add-line": muted,
  "--fm-card-shadow": "none",
  "--fm-card-border-width": "0px",
  "--fm-card-radius": radius,
  "--fm-card-texture": "none",
  "--fm-card-texture-size": "auto",
  "--fm-surface": raised,
  "--fm-surface-2": line,
  "--fm-border": line,
  "--fm-divider": line,
  "--fm-section-bg": raised,
  "--fm-section-border": line,
  "--fm-ink-1": ink,
  "--fm-ink-2": sub,
  "--fm-ink-3": muted,
  "--fm-ink-4": muted,
  "--fm-toggle-thumb": "#ffffff",
  "--fm-toggle-shadow": "none",
  "--fm-toggle-off-bg": line,
  "--fm-close-bg": raised,
  "--fm-close-bg-hover": line,
  "--fm-close-border": "transparent",
  "--fm-close-color": sub,
  "--fm-spinner-ring": line,
  "--fm-spinner-active": ink,
  "--fm-icon-stroke": sub,
  "--fm-icon-stroke-muted": muted,
  "--fm-popover-bg": bg,
  "--fm-popover-border": line,
  "--fm-popover-shadow": "0 12px 32px rgba(0,0,0,0.45)",
  "--fm-pill-shadow": "none",
  "--fm-pill-bg": bg,
  "--fm-pill-bg-focused": bg,
  "--fm-pill-border": "transparent",
  "--fm-pill-border-focused": muted,
  "--fm-drop-bg": bg,
  "--fm-drop-border": line,
  "--fm-orb-bg": page,
});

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
      // warm parchment ink.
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

  // ═══ RETRO: flat blocks of twelve print colors, black or white on them ═════
  // Only what is not a widget is set here: the page, dialogs, menus. A card gets
  // its colors from theme/retro.js, on the card itself.
  retro: {
    light: {
      ...BASE_LIGHT,
      ...SEMANTIC.light,
      "--w-ink-1": "#141312",
      "--w-ink-2": "#141312",
      "--w-ink-3": "#38352f",
      "--w-ink-4": "#4a463f",
      "--w-ink-5": "#5d584f",
      "--w-ink-6": "#6b665c",
      "--w-surface": "#f3ede2",
      "--w-surface-2": "#efe8db",
      "--w-surface-3": "#e4dbca",
      "--w-border": "#ddd3c1",
      "--w-divider": "rgba(20,19,18,0.13)",
      "--w-page-bg": "#f6f0e6",
      "--card-bg": "#fffcf6",
      "--card-border": "transparent",
      "--card-border-width": "0px",
      "--input-border": "rgba(20,19,18,0.42)",
      "--card-radius": "1.5rem",
      "--card-shadow": "none",
      "--float-shadow": "0 0 0 1px rgba(20,19,18,0.07), 0 16px 36px -16px rgba(20,19,18,0.32)",
      "--card-texture": "none",
      "--card-texture-size": "auto",
      "--panel-bg": "#f3ede2",
      "--modal-bg": "#fffcf6",
      "--modal-shadow": "0 24px 60px -20px rgba(20,19,18,0.35)",
      "--modal-overlay-bg": "rgba(20,19,18,0.38)",
      "--modal-overlay-blur": "none",
    },
    dark: {
      ...BASE_DARK,
      ...SEMANTIC.dark,
      "--w-ink-1": "#ffffff",
      "--w-ink-2": "#ffffff",
      "--w-ink-3": "#dcd8d0",
      "--w-ink-4": "#c3beb4",
      "--w-ink-5": "#aaa499",
      "--w-ink-6": "#968f84",
      "--w-surface": "#2a2825",
      "--w-surface-2": "#302e2a",
      "--w-surface-3": "#3c3934",
      "--w-border": "#403d37",
      "--w-divider": "rgba(255,255,255,0.13)",
      "--w-page-bg": "#121110",
      "--card-bg": "#1f1d1b",
      "--card-border": "transparent",
      "--card-border-width": "0px",
      "--input-border": "rgba(255,255,255,0.38)",
      "--card-radius": "1.5rem",
      "--card-shadow": "none",
      "--float-shadow": "0 0 0 1px rgba(255,255,255,0.09), 0 16px 36px -16px rgba(0,0,0,0.8)",
      "--card-texture": "none",
      "--card-texture-size": "auto",
      "--panel-bg": "#2a2825",
      "--modal-bg": "#1f1d1b",
      "--modal-shadow": "0 24px 60px -20px rgba(0,0,0,0.8)",
      "--modal-overlay-bg": "rgba(0,0,0,0.58)",
      "--modal-overlay-blur": "none",
    },
    focus: {
      ...flatFocus({
        bg: "#1f1d1b", raised: "#302e2a", line: "#403d37", ink: "#ffffff", sub: "#dcd8d0", muted: "#aaa499", radius: "1.375rem", page: "#121110",
      }),
      // The colors are loud, the figures are not.
      "--fm-clock-weight": "400",
      "--fm-clock-tracking": "-0.055em",
    },
  },

  // ═══ SOLID: one palette for the page, the cards, Focus Mode and notes ══════
  // The shape only. The colors are laid over it from theme/palettes.js; those
  // here are what a palette replaces.
  solid: {
    light: {
      ...BASE_LIGHT,
      ...SEMANTIC.light,
      "--card-bg": "#ffffff",
      "--card-border": "rgba(0,0,0,0.07)",
      "--card-border-width": "1px",
      "--input-border": "rgba(0,0,0,0.16)",
      "--card-radius": "1rem",
      "--card-shadow": "0 1px 2px rgba(0,0,0,0.05)",
      "--float-shadow": "0 1px 2px rgba(0,0,0,0.06), 0 14px 34px -14px rgba(0,0,0,0.28)",
      "--card-texture": "none",
      "--card-texture-size": "auto",
      "--panel-bg": "#f9fafb",
      "--modal-bg": "#ffffff",
      "--modal-shadow": "0 8px 40px rgba(0,0,0,0.14), 0 1px 4px rgba(0,0,0,0.06)",
      "--modal-overlay-bg": "rgba(0,0,0,0.28)",
      "--modal-overlay-blur": "none",
    },
    dark: {
      ...BASE_DARK,
      ...SEMANTIC.dark,
      "--card-bg": "#1c1c1c",
      "--card-border": "rgba(255,255,255,0.06)",
      "--card-border-width": "1px",
      "--input-border": "rgba(255,255,255,0.18)",
      "--card-radius": "1rem",
      "--card-shadow": "none",
      "--float-shadow": "0 14px 34px -14px rgba(0,0,0,0.75)",
      "--card-texture": "none",
      "--card-texture-size": "auto",
      "--panel-bg": "#252525",
      "--modal-bg": "#1c1c1c",
      "--modal-shadow": "0 8px 40px rgba(0,0,0,0.6)",
      "--modal-overlay-bg": "rgba(0,0,0,0.5)",
      "--modal-overlay-blur": "none",
    },
    focus: flatFocus({
      bg: "#1c1c1c", raised: "#2a2a2a", line: "#333333", ink: "#f2f2f2", sub: "#d0d0d0", muted: "#a0a0a0", radius: "14px", page: "#111111",
    }),
  },
};

// ─── The UI-facing list (labels shown in Settings → Appearance) ───────────────
export const CARD_STYLES = [
  { id: "paper", label: "Paper" },
  { id: "glass", label: "Glass" },
  { id: "retro", label: "Retro" },
  { id: "solid", label: "Solid" },
];
