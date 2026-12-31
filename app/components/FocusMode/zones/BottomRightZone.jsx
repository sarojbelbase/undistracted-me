// --- Bottom-right zone ---
import { Suspense, lazy } from "react";
import { useSettingsStore } from "../../../store";
import {
  FM_SURFACE, FM_SURFACE_2, FM_CARD_SURFACE, FM_CARD_BORDER, FM_PILL_SHADOW,
} from "../theme";
import { PanelTone } from "../PanelTone";

const TasksPanel = lazy(() =>
  import("../panels/Tasks").then(m => ({ default: m.TasksPanel }))
);

const TasksPillSkeleton = () => (
  <div
    aria-hidden="true"
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      padding: '7px 13px',
      borderRadius: 999,
      ...FM_CARD_SURFACE,
      border: `1px solid ${FM_CARD_BORDER}`,
      boxShadow: FM_PILL_SHADOW,
      whiteSpace: 'nowrap',
    }}
  >
    {/* circle icon placeholder */}
    <div style={{ width: 13, height: 13, borderRadius: '50%', background: FM_SURFACE_2, flexShrink: 0 }} />
    {/* text placeholder */}
    <div style={{ width: 52, height: 10, borderRadius: 5, background: FM_SURFACE }} />
    {/* chevron placeholder */}
    <div style={{ width: 9, height: 9, borderRadius: 2, background: FM_SURFACE, flexShrink: 0 }} />
  </div>
);

export const BottomRightZone = ({
  taskState,
  centerOnDark = true,
}) => {
  const focusTasks = useSettingsStore((s) => s.focusTasks);
  const { tasks, loading, gtasksConnected, hasAttempted, add, toggle, edit, remove, reload } = taskState;

  return (
    <>
      {focusTasks && (
        // Below 900px the panels are a row along the bottom: the pill stands above it.
        // A phone on its side has them at the left, so there it stays in the corner.
        <div className="pointer-events-auto absolute right-6 bottom-6 z-22 max-[900px]:bottom-[106px] [@media(max-height:500px)_and_(pointer:coarse)]:bottom-6" onClick={e => e.stopPropagation()} role="none">
          <PanelTone type="tasks">
            <Suspense fallback={<TasksPillSkeleton />}>
              <TasksPanel tasks={tasks} loading={loading} gtasksConnected={gtasksConnected} hasAttempted={hasAttempted} add={add} toggle={toggle} edit={edit} remove={remove} reload={reload} centerOnDark={centerOnDark} />
            </Suspense>
          </PanelTone>
        </div>
      )}
    </>
  );
};
