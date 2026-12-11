import { describe, it, expect } from "vitest";
import { taskFaceSlots, faceTasks } from "../../../app/widgets/tasks/utils";
import { pocketFaceSlots } from "../../../app/widgets/pocket/utils";
import { watcherFaceSlots } from "../../../app/widgets/watcher/utils";
import { amountCap } from "../../../app/widgets/expense/faceSize";

describe("face row counts per size", () => {
  it("tasks: 2x2 -> 3, 2x3 -> 6, 3x3 -> 8, strips -> 1", () => {
    expect(taskFaceSlots(2, 2)).toBe(3);
    expect(taskFaceSlots(2, 3)).toBe(6);
    expect(taskFaceSlots(3, 3)).toBe(8);
    expect(taskFaceSlots(2, 1)).toBe(1);
    expect(taskFaceSlots(1, 1)).toBe(1);
  });

  it("pocket: 2x2 and 3x2 -> 3, 2x3 -> 5, 2x1 -> 1", () => {
    expect(pocketFaceSlots(2, 2)).toBe(3);
    expect(pocketFaceSlots(3, 2)).toBe(3);
    expect(pocketFaceSlots(2, 3)).toBe(5);
    expect(pocketFaceSlots(2, 1)).toBe(1);
  });

  it("watcher: 2x2 -> 3, 2x3 -> 5, 2x1 -> 1", () => {
    expect(watcherFaceSlots(2, 2)).toBe(3);
    expect(watcherFaceSlots(2, 3)).toBe(5);
    expect(watcherFaceSlots(2, 1)).toBe(1);
  });

  it("expense: amount ceiling grows with the card", () => {
    expect(amountCap(1, 1)).toBeLessThan(amountCap(2, 1));
    expect(amountCap(2, 1)).toBeLessThan(amountCap(2, 2));
    expect(amountCap(2, 2)).toBeLessThan(amountCap(3, 2));
  });
});

describe("faceTasks", () => {
  const p = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, completed: false }));
  const c = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, completed: true }));

  it("shows pending first and never exceeds the slots", () => {
    const { shown } = faceTasks(p(9), c(2), 3);
    expect(shown.map((t) => t.id)).toEqual(["p0", "p1", "p2"]);
  });

  it("fills leftover slots with the completed tail", () => {
    const { shown, pendingCount, completedCount } = faceTasks(p(1), c(4), 3);
    expect(shown.map((t) => t.id)).toEqual(["p0", "c0", "c1"]);
    expect(pendingCount).toBe(1);
    expect(completedCount).toBe(4);
  });

  it("handles an all-done list", () => {
    expect(faceTasks([], c(2), 3).shown).toHaveLength(2);
  });
});
