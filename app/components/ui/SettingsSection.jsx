import { Toggle } from './Toggle';

/**
 * Settings primitives: the shared layout + typography for widget settings
 * panels. Single source of truth for the field-label caption (w-label) and the
 * common field layouts, so every widget settings panel reads the same.
 *
 *   SettingsSection   – a titled group of fields
 *   SettingsHeading   – just the group title (h3), for custom group layouts
 *   SettingsField     – a label-on-top control (Select, Input, …)
 *   SettingsToggleRow – a label with an on/off Toggle on the same row
 */

/** The section caption on its own, for a panel that lays out its own groups. */
export const SettingsHeading = ({ children }) => (
  <h3 className="w-label settings-section__title">{children}</h3>
);

/**
 * `action` is an optional control that acts on the whole group, drawn at the end
 * of the title row. `anchor` is the id that settings search jumps to.
 */
export const SettingsSection = ({ title, action, anchor, children }) => (
  <div className="flex flex-col gap-2.5" data-setting={anchor}>
    {title && (action ? (
      <div className="flex items-center justify-between gap-3">
        <SettingsHeading>{title}</SettingsHeading>
        <span className="settings-section__action">{action}</span>
      </div>
    ) : (
      <SettingsHeading>{title}</SettingsHeading>
    ))}
    {children}
  </div>
);

export const SettingsField = ({ label, children }) => (
  <div className="flex flex-col gap-1.5">
    <span className="w-label">{label}</span>
    {children}
  </div>
);

export const SettingsToggleRow = ({ label, hint, checked, onChange, ariaLabel }) => (
  <div className="flex items-start justify-between gap-3">
    <div className="flex flex-col gap-0.5">
      <span className="w-label">{label}</span>
      {hint && <span className="w-caption">{hint}</span>}
    </div>
    <Toggle checked={checked} onChange={onChange} ariaLabel={ariaLabel} />
  </div>
);
