/**
 * SortableList: dependency-free pointer and keyboard reorder.
 *
 * A list whose rows reorder by dragging the handle or with the keyboard. The
 * component owns the panel container, each row and the drag handle; the caller
 * supplies the row content through renderItem, which receives the handle
 * element to place inside the row (usually beside a tile, a name and a tag).
 *
 * Pointer: press the handle (touch-action none) and drag. The row follows the
 * pointer, clamped to the list, while neighbours slide by one row height. On
 * release the row settles over 170 ms and the new order commits. Escape or a
 * pointer cancel restores the original order without committing.
 *
 * Keyboard: Space or Enter on the handle grabs the row (aria-pressed). Arrow
 * Up and Down move one slot and announce each move. Space drops. Escape
 * restores the original order.
 *
 * A single polite live region (role=status) announces every move and drop.
 * Rows jump to place under prefers-reduced-motion.
 *
 * Props:
 *   ids        - string[] : the current order (the caller handles hidden rows)
 *   onReorder  - (ids) => void : called with the new order after a commit
 *   renderItem - (id, { handle }) => node : row content, handle goes inside
 *   labelFor   - (id) => string : human label for aria-labels and announcements
 *   flashId    - string? : row to play a 1 s highlight flash
 *   itemAttrs  - (id, index) => object? : extra attributes spread on the row
 */
import { useRef, useState } from "react";
import { GripVertical } from "../../icons";

const cx = (...parts) => parts.filter(Boolean).join(" ");

export const SortableList = ({ ids, onReorder, renderItem, labelFor, flashId, itemAttrs }) => {
  const itemRefs = useRef(new Map());
  const dragRef = useRef(null);
  const [drag, setDrag] = useState(null); // { id, from, over, dy, settling }
  const [grab, setGrab] = useState(null); // { id, origin }
  const [said, setSaid] = useState("");

  const idx = (id) => ids.indexOf(id);

  const begin = (id, e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.currentTarget;
    // jsdom and some touch stacks lack pointer capture; the drag still works.
    if (typeof target.setPointerCapture === "function") {
      try {
        target.setPointerCapture(e.pointerId);
      } catch {
        // noop
      }
    }
    const rects = ids.map((i) => itemRefs.current.get(i).getBoundingClientRect());
    const from = idx(id);
    dragRef.current = { id, from, startY: e.clientY, rects };
    setDrag({ id, from, over: from, dy: 0, settling: false });
  };

  const move = (e) => {
    const d = dragRef.current;
    if (!d || d.settling) return;
    const base = d.rects[d.from];
    const first = d.rects[0];
    const last = d.rects[d.rects.length - 1];
    const minDy = first.top - base.top;
    const maxDy = last.bottom - base.bottom;
    const dy = Math.min(maxDy, Math.max(minDy, e.clientY - d.startY));
    const center = base.top + base.height / 2 + dy;
    let over = d.from;
    d.rects.forEach((r, i) => {
      const mid = r.top + r.height / 2;
      if (i < d.from && center < mid) over = Math.min(over, i);
      if (i > d.from && center > mid) over = Math.max(over, i);
    });
    setDrag({ id: d.id, from: d.from, over, dy, settling: false });
  };

  const settle = (commit) => {
    const d = dragRef.current;
    if (!d) return;
    const cur = drag;
    const over = commit && cur ? cur.over : d.from;
    let target = 0;
    if (over > d.from) for (let i = d.from + 1; i <= over; i += 1) target += d.rects[i].height;
    if (over < d.from) for (let i = over; i < d.from; i += 1) target -= d.rects[i].height;
    d.settling = true;
    setDrag({ id: d.id, from: d.from, over, dy: target, settling: true });
    setTimeout(() => {
      if (over !== d.from) {
        const next = [...ids];
        next.splice(d.from, 1);
        next.splice(over, 0, d.id);
        onReorder(next);
        setSaid(`${labelFor(d.id)} moved to position ${over + 1} of ${ids.length}`);
      }
      dragRef.current = null;
      setDrag(null);
    }, 170);
  };

  const onHandleKey = (id, e) => {
    const i = idx(id);
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (grab?.id === id) {
        setGrab(null);
        setSaid(`${labelFor(id)} dropped at position ${i + 1} of ${ids.length}`);
      } else {
        setGrab({ id, origin: [...ids] });
        setSaid(
          `${labelFor(id)} grabbed at position ${i + 1} of ${ids.length}. Use the arrow keys to move, Space to drop.`,
        );
      }
      return;
    }
    if (grab?.id !== id) return;
    if (e.key === "Escape") {
      e.preventDefault();
      onReorder(grab.origin);
      setGrab(null);
      setSaid(`Move cancelled. ${labelFor(id)} is back at position ${grab.origin.indexOf(id) + 1}`);
      return;
    }
    const dir = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    const to = i + dir;
    if (to < 0 || to >= ids.length) return;
    const next = [...ids];
    next.splice(i, 1);
    next.splice(to, 0, id);
    onReorder(next);
    setSaid(`${labelFor(id)} at position ${to + 1} of ${ids.length}`);
  };

  const shiftFor = (id, i) => {
    if (!drag) return 0;
    if (id === drag.id) return drag.dy;
    const h = dragRef.current.rects[drag.from].height;
    if (drag.from < drag.over && i > drag.from && i <= drag.over) return -h;
    if (drag.from > drag.over && i >= drag.over && i < drag.from) return h;
    return 0;
  };

  return (
    <>
      <div className="um-sort">
        {ids.map((id, i) => {
          const dragging = drag?.id === id;
          const handle = (
            <button
              type="button"
              className="um-sort__handle"
              data-grabbed={dragging || grab?.id === id ? "" : undefined}
              aria-label={`Reorder ${labelFor(id)}. Position ${i + 1} of ${ids.length}`}
              aria-pressed={grab?.id === id}
              onPointerDown={(e) => begin(id, e)}
              onPointerMove={move}
              onPointerUp={() => settle(true)}
              onPointerCancel={() => settle(false)}
              onKeyDown={(e) => onHandleKey(id, e)}
              onBlur={() => grab?.id === id && setGrab(null)}
            >
              <GripVertical size={14} aria-hidden="true" />
            </button>
          );
          return (
            <div
              key={id}
              ref={(n) => (n ? itemRefs.current.set(id, n) : itemRefs.current.delete(id))}
              className={cx(
                "um-sort__item",
                dragging && "um-sort__item--dragging",
                dragging && drag.settling && "um-sort__item--settling",
                flashId === id && "um-sort__item--flash",
              )}
              data-flash={flashId === id ? "" : undefined}
              {...(itemAttrs ? itemAttrs(id, i) : null)}
              style={{ transform: `translateY(${shiftFor(id, i)}px)` }}
            >
              {renderItem(id, { handle })}
            </div>
          );
        })}
      </div>
      <span className="um-sr-only" role="status" aria-live="polite">
        {said}
      </span>
    </>
  );
};
