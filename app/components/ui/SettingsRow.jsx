/**
 * SettingsRow: one settings entry using the "label + description on the left,
 * control on the right" layout (the `.sr` row from the settings design book).
 * Shared across settings tabs so every entry reads the same way.
 *
 * Props:
 *   label       – string; the entry's name
 *   description – string (optional); muted one-line explanation
 *   children    – ReactNode; the control(s) on the right
 *   className   – extra classes
 */
export const SettingsRow = ({ label, description, children, className = '' }) => (
  <div className={`settings-row ${className}`}>
    <span className="settings-row__text">
      <span className="settings-row__label">{label}</span>
      {description ? <small className="settings-row__desc">{description}</small> : null}
    </span>
    <div className="settings-row__control">{children}</div>
  </div>
);

export default SettingsRow;
