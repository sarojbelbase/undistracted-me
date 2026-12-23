/**
 * useRadioKeys: the keyboard half of a radio group made of buttons.
 *
 * The group is one tab stop: the chosen item, or the first one while nothing is
 * chosen. Arrow keys move and choose, wrapping at the ends. Home and End jump.
 * Choosing the item that is already on does nothing, so a second click never
 * resets the fields below it.
 *
 * Returns `group` to spread on the container and `item(value)` to spread on each
 * button. Values are strings.
 */
import { useRef } from 'react';

const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function useRadioKeys({ values, value, onChange }) {
  const ref = useRef(null);
  const stop = values.includes(value) ? value : values[0];

  const choose = (next) => {
    if (next !== value) onChange(next);
  };

  const onKeyDown = (e) => {
    const at = values.indexOf(e.target.closest?.('[role="radio"]')?.dataset.value);
    if (at === -1) return;
    let to = -1;
    if (STEP[e.key]) to = (at + STEP[e.key] + values.length) % values.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = values.length - 1;
    if (to === -1) return;
    e.preventDefault();
    choose(values[to]);
    ref.current?.querySelectorAll('[role="radio"]')[to]?.focus();
  };

  return {
    group: { ref, role: 'radiogroup', onKeyDown },
    item: (v) => ({
      type: 'button',
      role: 'radio',
      'aria-checked': v === value,
      'data-value': v,
      tabIndex: v === stop ? 0 : -1,
      onClick: () => choose(v),
    }),
  };
}
