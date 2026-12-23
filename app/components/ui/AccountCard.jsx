import { ArrowRepeat } from '../../icons';
import { accounts } from '../settings/copy/accounts';
import { Button } from './Button';
import { IconTile } from './IconTile';
import { SettingsRow } from './SettingsRow';

const { text } = accounts;

/**
 * AccountCard: one account in the Accounts & data tab, as a settings row.
 *
 * The logo and the service name stay put in both states, so a list of accounts
 * reads the same connected or not. The muted line under the name says what the
 * account is for, then who is signed in or what went wrong.
 *
 * Props:
 *  icon            ReactNode    : service logo, 16px
 *  serviceName     string
 *  description     string       : what the account is used for
 *  connected       boolean
 *  connecting      boolean
 *  error           string|null
 *  profile         { name, email? } | null
 *  profileSubtitle string|null  : explicit subtitle; falls back to email, then name
 *  onConnect       () => void
 *  onDisconnect    () => void
 *  anchor          string       : id that settings search jumps to
 */
export const AccountCard = ({
  icon,
  serviceName,
  description,
  connected,
  connecting = false,
  error = null,
  profile = null,
  profileSubtitle = null,
  onConnect,
  onDisconnect,
  anchor,
}) => {
  let note = description;
  if (error) note = <span role="alert" className="settings-row__error">{error}</span>;
  else if (connected) note = profileSubtitle ?? profile?.email ?? profile?.name ?? text.connected;

  return (
    <SettingsRow
      anchor={anchor}
      icon={<IconTile size="md" tone="favicon">{icon}</IconTile>}
      label={serviceName}
      description={note}
    >
      {connected ? (
        <Button variant="secondary" size="sm" aria-label={text.disconnectName(serviceName)} onClick={onDisconnect}>
          {text.disconnect}
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          aria-label={connecting ? undefined : text.connectName(serviceName)}
          onClick={onConnect}
          disabled={connecting}
        >
          {connecting && <ArrowRepeat size={12} className="animate-spin shrink-0" />}
          {connecting ? text.connecting : text.connect}
        </Button>
      )}
    </SettingsRow>
  );
};
