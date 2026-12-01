/**
 * AI connections: Settings tab for the local MCP bridge (Beta).
 *
 * Lets the user turn on the local bridge, paste the pairing token from
 * `npx undistracted-me-mcp pair`, allow write tools and choose which tool
 * groups the AI may call. It only reads and writes `um_mcp` and
 * `um_mcp_activity` in chrome.storage.local; the service worker watches the
 * former and connects or disconnects on its own.
 *
 * @since 4.13.0
 */

import { useState } from 'react';
import { ArrowRepeat, CheckLg, Plug, XLg } from 'react-bootstrap-icons';
import { Toggle } from '../ui/Toggle';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Divider } from '../ui/Divider';
import { EmptyState } from '../ui/EmptyState';
import { SectionLabel } from './profileVisuals';
import { LOOPBACK_ORIGIN } from '../../mcp/config.js';
import { track, TELEMETRY_EVENTS } from '../../utilities/telemetry';
import {
  useMcpConfig,
  useMcpActivity,
  maskToken,
  formatActivityTime,
} from '../../hooks/useMcpConfig';

/** Muted one-line caption that explains a setting. */
const Hint = ({ children }) => (
  <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', marginTop: 6, lineHeight: 1.45 }}>
    {children}
  </p>
);

/** A label + hint + right-aligned Toggle row, matching the other settings tabs. */
const ToggleRow = ({ label, hint, checked, onChange, ariaLabel }) => (
  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
    <div style={{ flex: 1, minWidth: 0 }}>
      <p style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--w-ink-2)', margin: 0, lineHeight: 1.3 }}>
        {label}
      </p>
      {hint ? (
        <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', margin: '3px 0 0', lineHeight: 1.45 }}>
          {hint}
        </p>
      ) : null}
    </div>
    <Toggle checked={checked} onChange={onChange} ariaLabel={ariaLabel} />
  </div>
);

/** Tool group definitions rendered as four toggles. */
const TOOL_GROUPS = [
  { key: 'blocking', label: 'Blocking' },
  { key: 'pocket', label: 'Pocket' },
  { key: 'events', label: 'Events' },
  { key: 'profiles', label: 'Profiles' },
];

export const AiConnections = () => {
  const { config, update } = useMcpConfig();
  const activity = useMcpActivity();

  const [tokenDraft, setTokenDraft] = useState('');
  const [repairing, setRepairing] = useState(false);

  const paired = Boolean(config.token);
  const showTokenInput = !paired || repairing;
  const recent = activity.slice(-20).reverse();

  const handleEnable = (enabled) => {
    if (enabled) {
      // Request the optional loopback host permission. Best-effort: a refused
      // or missing permission request never blocks the write.
      try {
        const pending = chrome?.permissions?.request?.({ origins: [LOOPBACK_ORIGIN] });
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
      } catch {
        /* permissions unavailable */
      }
    }
    update({ enabled });
    track(enabled ? TELEMETRY_EVENTS.MCP_ENABLED : TELEMETRY_EVENTS.MCP_DISABLED);
  };

  const saveToken = () => {
    const trimmed = tokenDraft.trim();
    if (!trimmed) return;
    update({ token: trimmed });
    track(TELEMETRY_EVENTS.MCP_PAIRED);
    setTokenDraft('');
    setRepairing(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Beta banner ── */}
      <div style={{
        padding: '9px 12px',
        borderRadius: 10,
        background: 'color-mix(in srgb, var(--w-accent) 7%, transparent)',
        border: '1px solid color-mix(in srgb, var(--w-accent) 18%, transparent)',
        fontSize: 11,
        lineHeight: 1.45,
        color: 'var(--w-ink-2)',
      }}>
        Beta: connect local AI apps like Claude and Cursor to control this extension.
      </div>

      {/* ── Enable ── */}
      <div>
        <ToggleRow
          label="AI connections"
          hint="Runs entirely on your device over 127.0.0.1. Nothing leaves this machine."
          checked={config.enabled}
          onChange={handleEnable}
          ariaLabel="AI connections"
        />
      </div>

      <Divider />

      {/* ── Pairing token ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <SectionLabel>Pairing token</SectionLabel>
        <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', margin: '-2px 0 2px', lineHeight: 1.45 }}>
          Run <code style={{ fontSize: 10.5, color: 'var(--w-ink-2)' }}>npx undistracted-me-mcp pair</code> in a terminal and paste the token here.
        </p>

        {showTokenInput ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Input
              pill
              type="password"
              autoComplete="off"
              value={tokenDraft}
              placeholder="Paste pairing token"
              aria-label="Pairing token"
              onChange={(e) => setTokenDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) saveToken();
              }}
            />
            <Button variant="primary" onClick={saveToken} disabled={!tokenDraft.trim()}>
              Save
            </Button>
          </div>
        ) : (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            padding: '10px 12px', borderRadius: 11,
            background: 'var(--panel-bg)',
            border: '1px solid var(--card-border)',
          }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--w-ink-2)' }}>
              Paired ({maskToken(config.token)})
            </span>
            <Button variant="ghost" size="sm" onClick={() => setRepairing(true)}>
              <ArrowRepeat size={12} />
              Repair
            </Button>
          </div>
        )}
      </div>

      <Divider />

      {/* ── Allow writes ── */}
      <div>
        <ToggleRow
          label="Allow AI to make changes"
          hint="Read-only tools stay available when this is off. Write tools (block_site, save_to_pocket, activate_profile) are refused."
          checked={config.allowWrites}
          onChange={(allowWrites) => update({ allowWrites })}
          ariaLabel="Allow AI to make changes"
        />
      </div>

      <Divider />

      {/* ── Tool groups ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Tool groups</SectionLabel>
        {TOOL_GROUPS.map(({ key, label }) => (
          <div key={key} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            padding: '9px 12px', borderRadius: 10,
            background: 'var(--panel-bg)',
            border: '1px solid var(--card-border)',
          }}>
            <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--w-ink-2)' }}>
              {label}
            </span>
            <Toggle
              checked={config.groups[key]}
              onChange={(value) => update({ groups: { [key]: value } })}
              ariaLabel={`${label} tools`}
            />
          </div>
        ))}
      </div>

      <Divider />

      {/* ── Recent activity ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <SectionLabel>Recent activity</SectionLabel>
        {recent.length === 0 ? (
          <EmptyState
            icon={<Plug size={22} color="var(--w-ink-3)" />}
            title="No activity yet"
            text="Tool calls will show up here once an AI app connects."
          />
        ) : (
          <div style={{
            display: 'flex', flexDirection: 'column',
            borderRadius: 11,
            border: '1px solid var(--card-border)',
            overflow: 'hidden',
          }}>
            {recent.map((entry, i) => {
              const isLast = i === recent.length - 1;
              return (
                <div
                  key={`${entry.time}-${i}`}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    padding: '8px 12px',
                    background: 'var(--panel-bg)',
                    borderBottom: isLast ? 'none' : '1.5px solid var(--w-divider)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      flexShrink: 0, lineHeight: 0,
                      color: entry.ok ? 'var(--w-success)' : 'var(--w-danger)',
                    }}
                  >
                    {entry.ok ? <CheckLg size={12} /> : <XLg size={12} />}
                  </span>
                  <span
                    style={{
                      flex: 1, minWidth: 0, fontSize: 11.5, fontWeight: 500,
                      color: 'var(--w-ink-2)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}
                  >
                    {entry.tool}
                  </span>
                  <span style={{ flexShrink: 0, fontSize: 10.5, color: 'var(--w-ink-5)' }}>
                    {formatActivityTime(entry.time)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};
