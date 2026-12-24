/**
 * AccountRow: where a widget's data comes from, as one settings row: the service,
 * one line about it and the button that opens Settings, Accounts.
 *
 * Props:
 *   icon  - the glyph of the service
 *   label - its name, like "Google Contacts"
 *   hint  - what connecting adds; once connected the line says who is signed in
 *   account - { connected, who, open } of a service other than Google
 */
import { useShallow } from 'zustand/react/shallow';
import { ACCOUNT_ROW } from '../../constants/copy';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { useUIStore } from '../../store/useUIStore';
import { Button } from './Button';
import { IconTile } from './IconTile';
import { SettingsRow } from './SettingsRow';

export function AccountRow({ icon, label, hint, account }) {
  const google = useGoogleAccountStore(useShallow((s) => ({ connected: s.connected, who: s.profile?.email ?? s.profile?.name })));
  const openAccounts = useUIStore((s) => s.openAccountsDialog);
  const { connected, who, open = openAccounts } = account ?? google;
  const action = connected ? ACCOUNT_ROW.manage : ACCOUNT_ROW.connectShort;
  return (
    <SettingsRow
      icon={<IconTile tone="accent">{icon}</IconTile>}
      label={label}
      description={connected ? ACCOUNT_ROW.as(who) : hint}
    >
      <Button
        variant={connected ? 'secondary' : 'primary'}
        size="sm"
        aria-label={`${action} ${label}`}
        onClick={() => open()}
      >
        {action}
      </Button>
    </SettingsRow>
  );
}
