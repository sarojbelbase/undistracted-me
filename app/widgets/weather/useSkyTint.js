/**
 * The colors for a sky on a card that has one of its own: Retro and Solid. Null
 * in Paper and Glass, where the sky is a real one.
 */
import { useMemo } from "react";
import { useAutoTheme } from "../../hooks/useAutoTheme";
import { useSettingsStore } from "../../store/useSettingsStore";
import { paletteFor } from "../../theme/look";
import { inksOn } from "../../theme/retro";
import { useRetroFill } from "../useRetroCard";
import { skyTint } from "./sky/look";

export function useSkyTint(id) {
  const fill = useRetroFill({ id, type: "weather" });
  const mode = useSettingsStore((s) => s.mode);
  const palette = useSettingsStore(paletteFor);
  const isDark = useAutoTheme(mode, undefined, undefined, { apply: false }) === "dark";
  return useMemo(() => {
    if (fill) {
      const { ink, muted } = inksOn(fill);
      return skyTint({ fill, ink, quiet: muted });
    }
    if (!palette) return null;
    const { surface, ink, muted, ground } = palette[isDark ? "dark" : "light"];
    return skyTint({ fill: surface, ink, quiet: muted, page: ground });
  }, [fill, palette, isDark]);
}
