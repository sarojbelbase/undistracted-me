import { Locked } from './Locked';

/** The list around the rows. It draws a line between two rows and none at its ends. */
export const SettingsRows = ({ children }) => <div className="settings-rows">{children}</div>;

/**
 * SettingsRow: one setting, "name and what it is for on the left, control on the
 * right". Settings tabs and widget settings dialogs both use it, so every
 * setting in the extension reads the same way.
 *
 * Props:
 *   label       – string; the entry's name
 *   description – string (optional); muted one-line explanation
 *   icon        – ReactNode (optional); shown inline before the label
 *   children    – ReactNode; the control(s) on the right
 *   className   – extra classes
 *   anchor      – string (optional); id that settings search jumps to
 *   locked      – { why, go } (optional); another setting decides about this one, see
 *                 Locked and settings/settingsLock.js. Falsy: it works as always
 *   ...rest     – any other attribute for the row, like role="listitem"
 */
export const SettingsRow = ({ label, description, icon, children, className = '', anchor, locked, ...rest }) => (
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
    <div className="settings-row__control">
      {locked ? <Locked name={label} {...locked}>{children}</Locked> : children}
    </div>
  </div>
);

export default SettingsRow;
