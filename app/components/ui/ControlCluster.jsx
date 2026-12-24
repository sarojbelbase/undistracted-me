import { forwardRef, memo } from "react";
import { Grid3x3GapFill, GearFill, Grid1x2Fill, SearchBig } from '../../icons';
import { ProfileIsland } from "../ModeDock";
import { TooltipBtn } from "./TooltipBtn";
import {
  CANVAS_ICON_COLOR,
  CANVAS_ICON_ACTIVE,
  CANVAS_DIVIDER,
  CANVAS_DIVIDER_DARK,
} from "../../theme/canvas";
import { useUIStore } from "../../store/useUIStore";
import { WIDGET_PLACE } from "../../constants/copy";
import { cmdKey } from "../../hooks/useCommandPalette";

/**
 * Top-right corner: the profile in use, then the Search | Arrange | Widgets |
 * Settings pill.
 *
 * The Settings panel itself renders at App level (so Focus Mode can open it
 * too); this cluster only toggles it and preloads its chunk on hover.
 *
 * Accepts a forwarded ref so the caller (useSettingsPanel) can detect
 * outside-clicks against the pill container.
 */
export const ControlCluster = memo(forwardRef(function ControlCluster(
  {
    isDark,
    arrangeMode,
    toggleArrangeMode,
    showSettings,
    toggleSettings,
    onOpenCatalog,
    onPreloadCatalog,
    onPreloadSettings,
  },
  ref,
) {
  const hoverBg = isDark ? "hover:bg-white/10" : "hover:bg-black/10";
  const iconColor = CANVAS_ICON_COLOR(isDark);
  const gearColor = (() => {
    if (!showSettings) return iconColor;
    return CANVAS_ICON_ACTIVE(isDark);
  })();
  const openCommandPalette = useUIStore((s) => s.openCommandPalette);

  return (
    <div ref={ref} className="absolute top-5 right-5 z-50 flex items-center gap-2.5">
      <ProfileIsland />
      <div className="um-dock" role="group" aria-label="Controls">
        {/* Search / Command Palette */}
        <TooltipBtn
          tooltip={`Search (${cmdKey})`}
          className={`relative group p-2.5 rounded-full transition-colors duration-200 cursor-pointer ${hoverBg}`}
          onClick={openCommandPalette}
        >
          <SearchBig size={16} color={iconColor} />
        </TooltipBtn>

        <ClusterDivider isDark={isDark} />

        {/* Arrange */}
        <TooltipBtn
          tooltip={arrangeMode ? "Done (Esc)" : "Arrange"}
          className={`relative group p-2.5 rounded-full transition-colors duration-200 cursor-pointer ${arrangeMode ? "" : hoverBg}`}
          data-arrange-toggle
          onClick={toggleArrangeMode}
          style={
            arrangeMode
              ? { background: "var(--w-accent)", borderRadius: "9999px" }
              : {}
          }
        >
          <Grid1x2Fill
            size={16}
            style={{ color: arrangeMode ? "var(--w-accent-fg)" : iconColor }}
          />
        </TooltipBtn>

        <ClusterDivider isDark={isDark} />

        {/* Widget place */}
        <TooltipBtn
          tooltip={WIDGET_PLACE}
          className={`relative group p-2.5 rounded-full transition-colors duration-200 cursor-pointer ${hoverBg}`}
          onClick={onOpenCatalog}
          onMouseEnter={onPreloadCatalog}
        >
          <Grid3x3GapFill size={16} style={{ color: iconColor }} />
        </TooltipBtn>

        <ClusterDivider isDark={isDark} />

        {/* Settings */}
        <TooltipBtn
          tooltip="Settings"
          className={`relative group p-2.5 rounded-full transition-colors duration-200 cursor-pointer ${hoverBg}`}
          onClick={toggleSettings}
          onMouseEnter={onPreloadSettings}
        >
          <GearFill
            size={16}
            className="transition-transform duration-300 group-hover:rotate-90"
            style={{ color: gearColor }}
          />
        </TooltipBtn>
      </div>
    </div>
  );
}));

// ── Private sub-components ─────────────────────────────────────────────────────

const ClusterDivider = ({ isDark }) => (
  <div
    className="w-px h-3.5 shrink-0 self-center"
    style={{ background: isDark ? CANVAS_DIVIDER_DARK : CANVAS_DIVIDER }}
  />
);
