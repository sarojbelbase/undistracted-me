import { createContext, useContext } from "react";
import { GearFill } from '../../../icons';

/**
 * Provided by ExpandedShell when a widget passes `settings`. RailFooter reads it,
 * so a widget's rail only needs `<RailFooter />` as its last child.
 */
export const ExpandedSettingsContext = createContext(null);

/**
 * RailFooter: the "Settings" entry pinned to the bottom-left of an expanded
 * view's rail (the pattern Pocket introduced, now shared). Renders nothing when
 * the widget has no settings, so every rail can include it unconditionally.
 *
 * Props:
 *   onOpenSettings – () => void (optional); overrides the shell's settings
 *   label          – row text (default "Settings")
 *   compact        – icon only (the solo rail of a widget with no library)
 */
export function RailFooter({ onOpenSettings, label = "Settings", compact = false }) {
  const ctx = useContext(ExpandedSettingsContext);
  const open = onOpenSettings || ctx?.open;
  if (!open) return null;
  return (
    <div className="pocket-rail__footer">
      <button
        type="button"
        className="pocket-rail-item"
        onClick={open}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
      >
        <span className="pocket-rail-item__icon"><GearFill size={13} /></span>
        {!compact && <span className="flex-1 text-left truncate">{label}</span>}
      </button>
    </div>
  );
}
