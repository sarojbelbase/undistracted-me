import { createContext } from "react";

/**
 * Per-widget-instance actions for BaseWidget's "⋯" menu.
 *
 * Widget components render `<BaseWidget ... onRemove={onRemove}>` but do not
 * pass their own `id` down to BaseWidget. Rather than threading `id` through
 * all 17 widget components, WidgetGrid wraps each rendered widget in this
 * context so BaseWidget can offer "Duplicate" without any widget component
 * changing.
 *
 * Shape: { id, type, duplicate, size }: all null by default so BaseWidget is inert
 * (and safe) anywhere a provider is absent.
 */
export const WidgetActionsContext = createContext({
  id: null,
  type: null,
  duplicate: null,
  // { cols, rows, spec, set(cells) } for the "Size" menu; null outside a grid.
  size: null,
});

WidgetActionsContext.displayName = "WidgetActionsContext";
