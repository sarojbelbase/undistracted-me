/**
 * The color of one Focus Mode panel in the Retro style: the same one the widget
 * has on the canvas, also when it was picked by hand. In the other styles it
 * changes nothing. It has no box of its own, so a layout can ignore it.
 */
import { useMemo } from "react";
import { retroPanelVars } from "../../theme/retro";
import { useRetroFill } from "../../widgets/useRetroCard";

export const PanelTone = ({ type, children }) => {
  const fill = useRetroFill({ id: type, type });
  const style = useMemo(() => ({ display: "contents", ...(fill && retroPanelVars(fill)) }), [fill]);
  return <div style={style}>{children}</div>;
};
