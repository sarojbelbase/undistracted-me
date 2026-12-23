/**
 * AutomationRow: one line in the Routines list and in the Flows list.
 *
 * Both lists use it, so a routine and a flow read the same way: a tile, the name
 * over one line of what it does, then its status, a Run button when it can be
 * started by hand, the menu and, for a routine, the switch. Clicking the text
 * opens the editor.
 *
 * Props:
 *   tile     - ReactNode; the leading IconTile
 *   name     - string
 *   summary  - string; the line under the name, cut off when it is too long
 *   status   - { text, tone? }; tone is "accent", "warn" or "danger"
 *   run      - { label, text, onClick, disabled } or null; `label` is the full
 *              name for screen readers, "Run Morning report"
 *   menu     - ActionMenu items
 *   off      - bool; quiets the name and the tile, never the controls
 *   onOpen   - () => void
 *   children - extra control at the very end (the switch)
 */
import { Button } from '../../ui/Button';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { RowActions } from '../../ui/RowActions';
import { SettingsRow } from '../../ui/SettingsRow';
import { ExclamationTriangleFill, Trash } from '../../../icons';

/** The Delete item of a row menu: one click asks, the second one deletes. */
export const deleteItem = (label, onConfirm) => ({
  content: (
    <ConfirmButton
      role="menuitem"
      danger
      label={label}
      onConfirm={onConfirm}
      className="um-menu__item um-menu__item--danger"
      style={{ justifyContent: 'flex-start', width: '100%', gap: 8 }}
    >
      <span className="um-menu__icon">
        <Trash size={13} />
      </span>
      <span className="um-menu__label-text">{label}</span>
    </ConfirmButton>
  ),
});

export function AutomationRow({ tile, name, summary, status, run, menu, off = false, onOpen, children }) {
  return (
    <SettingsRow
      role="listitem"
      className={`group auto-row${off ? ' auto-row--off' : ''}`}
      icon={tile}
      label={
        <Button variant="bare" className="auto-row__open" aria-label={`${name}. ${summary}`} onClick={onOpen}>
          {name}
        </Button>
      }
      description={summary}
    >
      <span className="w-caption auto-row__status" data-tone={status.tone}>
        {status.tone === 'warn' ? <ExclamationTriangleFill size={11} aria-hidden="true" /> : null}
        {status.text}
      </span>
      {run ? (
        <Button variant="secondary" size="sm" aria-label={run.label} disabled={run.disabled} onClick={run.onClick}>
          {run.text}
        </Button>
      ) : null}
      <RowActions items={menu} />
      {children}
    </SettingsRow>
  );
}
