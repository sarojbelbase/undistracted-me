import { createContext, useContext } from "react";

/**
 * The size a widget is currently drawn at, in cells (see sizeScale.js).
 *
 * WidgetGrid provides `{ cols, rows, tier }` per instance. `tier` is
 * xs (1x1 glance tile), s (strip or column), m (2x2 standard card), l or xl.
 * The default is the standard card so a widget rendered outside a grid looks
 * exactly as it did before sizes existed.
 */
export const DEFAULT_WIDGET_SIZE = Object.freeze({ cols: 2, rows: 2, tier: "m" });

export const WidgetSizeContext = createContext(DEFAULT_WIDGET_SIZE);
WidgetSizeContext.displayName = "WidgetSizeContext";

/** `{ cols, rows, tier }` of the surrounding widget card. */
export const useWidgetSize = () => useContext(WidgetSizeContext);
