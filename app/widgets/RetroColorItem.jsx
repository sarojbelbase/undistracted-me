/**
 * RetroColorItem: the "Color" part of a widget's ⋯ menu, in the Retro style only.
 * The first swatch lets the widget keep the color of its type. The menu stays
 * open, so the card can be seen while you try.
 */
import { ColorSwatches } from "../components/ui/ColorSwatches";
import { MENU_COPY } from "../constants/copy";
import { useWidgetInstancesStore } from "../store/useWidgetInstancesStore";
import { RETRO_TILES, retroInk } from "../theme/retro";
import { RETRO_COLOR } from "./useRetroCard";

const AUTO = "auto";
const COLORS = [
  { id: AUTO, name: MENU_COPY.autoColor },
  ...RETRO_TILES.map((c) => ({ ...c, ink: retroInk(c.hex) })),
];

export function RetroColorItem({ id }) {
  const chosen = useWidgetInstancesStore((s) => s.widgetSettings[id]?.[RETRO_COLOR]);
  const set = useWidgetInstancesStore((s) => s.updateWidgetSetting);
  return (
    <div className="um-menu__colors">
      <span className="um-menu__caption">{MENU_COPY.color}</span>
      <ColorSwatches
        ariaLabel={MENU_COPY.color}
        colors={COLORS}
        value={chosen || AUTO}
        onChange={(next) => set(id, RETRO_COLOR, next === AUTO ? "" : next)}
      />
    </div>
  );
}
