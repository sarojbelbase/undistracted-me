/**
 * SettingsRow: one settings entry using the "label + description on the left,
 * control on the right" layout (the `.sr` row from the settings design book).
 * Shared across settings tabs so every entry reads the same way.
 *
 * Props:
 *   label       – string; the entry's name
 *   description – string (optional); muted one-line explanation
 *   icon        – ReactNode (optional); shown inline before the label
 *   children    – ReactNode; the control(s) on the right
 *   className   – extra classes
 *   anchor      – string (optional); id that settings search jumps to
 *   ...rest     – any other attribute for the row, like role="listitem"
 */
export const SettingsRow = ({ label, description, icon, children, className = '', anchor, ...rest }) => (
  <div
    {...rest}
    className={`settings-row${icon ? ' settings-row--icon' : ''} ${className}`.trim()}
    data-setting={anchor}
  >
    <span className="settings-row__text">
      <span className="settings-row__head">
        {icon ? <span className="settings-row__icon">{icon}</span> : null}
        <span className="settings-row__label">{label}</span>
      </span>
      {description ? <small className="settings-row__desc">{description}</small> : null}
    </span>
    <div className="settings-row__control">{children}</div>
  </div>
);

export default SettingsRow;
