/**
 * TaskCheck (atom): the pressable circle that leads a task row.
 *
 * Open is a hollow ring. Hover turns the ring accent and previews the tick.
 * Done is a solid accent disc with a white tick and a short scale pop. The
 * visible circle is 16px inside a 24px hit target, so it stays easy to tap.
 *
 * It is a real <input type="checkbox"> laid over the ring, so keyboard focus
 * and screen readers work without re-implementing a toggle: the input carries
 * the state and the accessible name, the span is decoration only.
 *
 * Props:
 *   checked   - whether the task is done (default false)
 *   onChange  - change handler, receives the input event
 *   label     - accessible name; defaults to "Mark as done" or "Mark as not done"
 *   disabled  - blocks interaction and dims the ring
 *   className - extra classes, appended to the label
 *   style     - extra inline style on the label
 *
 * Styling lives in app/styles/_ui.scss (.um-check*). Tokens: --w-check,
 * --w-check-hit, --w-accent and --w-accent-fg.
 *
 * Usage:
 *   <TaskCheck checked={task.completed} onChange={() => onToggle(task.id)} />
 *
 * @since 5.1.0
 */
export const TaskCheck = ({
  checked = false,
  onChange,
  label,
  disabled = false,
  className = "",
  style,
  ...rest
}) => (
  <label
    className={`um-check${disabled ? " um-check--disabled" : ""} ${className}`.trim()}
    style={style}
    {...rest}
  >
    <input
      type="checkbox"
      className="um-check__input"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      aria-label={label ?? (checked ? "Mark as not done" : "Mark as done")}
    />
    <span className="um-check__ring" aria-hidden="true">
      <svg className="um-check__tick" viewBox="0 0 16 16">
        <path d="M4.2 8.6l2.6 2.6 5-5.4" />
      </svg>
    </span>
  </label>
);

export default TaskCheck;
