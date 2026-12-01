import { ArrowRepeat } from 'react-bootstrap-icons';
import { Button } from './Button';

/**
 * AccountCard: account connection card for the Accounts tab.
 *
 * Both states share one row layout: an identity block (avatar or service icon
 * tile) and a label + one muted line on the left, a single action on the right.
 *
 * Connected state: avatar (or initial fallback) + name + subtitle (email / tier) → Disconnect
 * Not connected state: service icon tile + name + one-line description → Connect
 *
 * Props:
 *  icon            ReactNode         : service logo (full-colour, includes own bg if applicable)
 *  serviceName     string
 *  scopes          string[]          : capability labels; joined into one line when no `description` is given
 *  description     string|null       : concise one-line capability summary (preferred over `scopes`)
 *  connected       boolean
 *  connecting      boolean
 *  error           string|null
 *  profile         { name, email?, picture?, avatar?, product? } | null
 *  profileSubtitle string|null       : explicit subtitle; falls back to profile.email
 *  connectLabel    string
 *  onConnect       () => void
 *  onDisconnect    () => void
 */
export const AccountCard = ({
  icon,
  serviceName,
  scopes = [],
  description = null,
  connected,
  connecting = false,
  error = null,
  profile = null,
  profileSubtitle = null,
  connectLabel = 'Connect',
  onConnect,
  onDisconnect,
}) => {
  const avatarSrc = profile?.picture ?? profile?.avatar ?? null;
  const subtitle = profileSubtitle ?? profile?.email ?? null;
  const capability = description ?? (scopes.length ? scopes.join(' · ') : null);

  const cardStyle = {
    background: 'var(--panel-bg)',
    border: '1px solid var(--card-border)',
  };
  const nameStyle = { color: 'var(--w-ink-1)' };
  const mutedStyle = { color: 'var(--w-ink-5)' };

  // ── Connected ────────────────────────────────────────────────────────────────
  if (connected) {
    return (
      <div
        className="flex items-center gap-3 px-4 py-3.5 rounded-xl"
        style={cardStyle}
      >
        {avatarSrc ? (
          <img
            src={avatarSrc}
            alt={profile?.name ?? serviceName}
            className="w-9 h-9 rounded-full object-cover shrink-0"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold select-none shrink-0"
            style={{
              background: 'color-mix(in srgb, var(--w-accent) 14%, transparent)',
              color: 'var(--w-accent)',
            }}
          >
            {(profile?.name?.[0] ?? serviceName[0]).toUpperCase()}
          </div>
        )}

        <div className="flex flex-col min-w-0 flex-1">
          <span className="text-[13px] font-semibold leading-tight truncate" style={nameStyle}>
            {profile?.name ?? serviceName}
          </span>
          {subtitle && (
            <span className="text-[11px] leading-tight truncate mt-0.5" style={mutedStyle}>
              {subtitle}
            </span>
          )}
        </div>

        <Button variant="secondary" size="sm" onClick={onDisconnect}>
          Disconnect
        </Button>
      </div>
    );
  }

  // ── Not connected ────────────────────────────────────────────────────────────
  return (
    <div className="px-4 py-3.5 rounded-xl" style={cardStyle}>
      <div className="flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
          style={{
            background: 'color-mix(in srgb, var(--w-ink-1) 5%, transparent)',
            border: '1px solid var(--w-divider)',
          }}
        >
          {icon}
        </div>

        <div className="flex flex-col min-w-0 flex-1">
          <span className="text-[13px] font-semibold leading-tight" style={nameStyle}>
            {serviceName}
          </span>
          {capability && (
            <span className="text-[11px] leading-snug truncate mt-0.5" style={mutedStyle}>
              {capability}
            </span>
          )}
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={onConnect}
          disabled={connecting}
        >
          {connecting && <ArrowRepeat size={12} className="animate-spin shrink-0" />}
          {connecting ? 'Connecting…' : connectLabel}
        </Button>
      </div>

      {error && (
        <p
          className="text-[11px] leading-snug mt-2 m-0"
          style={{ color: 'var(--w-danger)' }}
          aria-live="polite"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
};
