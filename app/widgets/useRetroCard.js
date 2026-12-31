/**
 * The colors of one card in the Retro style, null in every other style.
 *
 * They are CSS variables on the card itself, so whatever is in it takes them by
 * itself, and they win over a background of the widget's own: album art, the
 * fill of a site.
 */
import { useMemo } from "react";
import { useSettingsStore } from "../store/useSettingsStore";
import { useWidgetInstancesStore } from "../store/useWidgetInstancesStore";
import { retroCardVars, retroFill } from "../theme/retro";

/** Under this name in the widget's settings: an id from RETRO_TILES, or empty. */
export const RETRO_COLOR = "retroColor";

export const useIsRetro = () => useSettingsStore((s) => s.cardStyle === "retro");

/** Hex of the card's color. For what cannot read a CSS variable, the weather sky. */
export function useRetroFill({ id, type } = {}, name) {
  const retro = useIsRetro();
  const chosen = useWidgetInstancesStore((s) => (retro ? s.widgetSettings[id]?.[RETRO_COLOR] : undefined));
  return retro ? retroFill(type, chosen, name) : null;
}

/**
 * A whole page in the color of its widget: the full-screen note. Only a picked
 * color: a page of the automatic one is too much to write on.
 */
export function useRetroPage({ id, type }) {
  const retro = useIsRetro();
  const chosen = useWidgetInstancesStore((s) => (retro ? s.widgetSettings[id]?.[RETRO_COLOR] : undefined));
  const fill = chosen ? retroFill(type, chosen) : null;
  return useMemo(() => (fill ? {
    ...retroCardVars(fill),
    "--notes-page": fill,
    color: "var(--w-ink-1)",
  } : undefined), [fill]);
}

export function useRetroCard(widget, name) {
  const fill = useRetroFill(widget ?? undefined, name);
  return useMemo(() => fill && {
    ...retroCardVars(fill),
    backgroundColor: fill,
    backgroundImage: "none",
    borderRadius: "var(--card-radius)",
    color: "var(--w-ink-1)",
  }, [fill]);
}
