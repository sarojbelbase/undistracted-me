import { lazyPanel } from "../../widgets/lazyPanel";

/**
 * One shared lazy handle for UnifiedAddDialog (Add event / countdown /
 * occasion), so every widget card that opens it shares one chunk and one
 * preload. Render `UnifiedAddDialogPanel.Component` inside a local
 * <Suspense fallback={null}>.
 */
export const UnifiedAddDialogPanel = lazyPanel(
  () => import("./UnifiedAddDialog"),
  "UnifiedAddDialog",
);
