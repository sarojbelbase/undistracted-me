/**
 * Privacy & Permissions: what the extension can see, and why.
 * Static, honest list that mirrors the install dialog. The only revocable
 * optional permission is the local AI connection (ws://127.0.0.1/*).
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { useState } from 'react';
import { Button } from '../ui/Button';
import { snackbar } from '../ui/Snackbar';
import { LOOPBACK_ORIGIN } from '../../mcp/config';

const PERMISSIONS = [
  { id: 'block', name: 'Block content on any page', why: 'Core of site blocking', required: true },
  { id: 'contextMenus', name: 'Context menu', why: 'Right-click "Save to Pocket"', required: true },
  { id: 'activeTab', name: 'Active tab', why: 'Clip the page you are on', required: true },
  { id: 'storage', name: 'Storage', why: 'Save your settings and data locally', required: true },
  { id: 'tabs', name: 'Tabs and scripting', why: 'Detect and block distracting sites', required: true },
  { id: 'alarms', name: 'Alarms', why: 'Schedule auto-unblock and sync', required: true },
  { id: 'topSites', name: 'Top sites', why: 'Your most-visited sites row', required: false },
  { id: 'notifications', name: 'Notifications', why: 'Timer and schedule alerts', required: false },
  { id: 'geolocation', name: 'Location', why: 'Weather for your city', required: false },
  { id: 'flows', name: 'Flows', why: 'Record steps in one tab, encrypted on this device', required: false },
  { id: 'mcp', name: 'Local AI connection', why: 'Let an AI app on this computer connect', required: false, revocable: true },
];

export const Privacy = () => {
  const [mcpRevoked, setMcpRevoked] = useState(false);

  const revokeMcp = async () => {
    if (typeof chrome !== 'undefined' && chrome?.permissions) {
      try {
        await chrome.permissions.remove({ origins: [LOOPBACK_ORIGIN] });
      } catch {
        /* permission already absent or API unavailable */
      }
    }
    setMcpRevoked(true);
    snackbar('Local AI connection permission revoked.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p style={{ fontSize: 11.5, color: 'var(--w-ink-4)', lineHeight: 1.6, margin: 0 }}>
        Everything the extension can see, and why. Nothing here reads your browsing history or all websites. Optional rows are asked only when you turn the feature on.
      </p>

      <div style={{
        display: 'flex', flexDirection: 'column',
        borderRadius: 12,
        border: '1px solid var(--card-border)',
        overflow: 'hidden',
      }}>
        {PERMISSIONS.map((p, i) => {
          const isLast = i === PERMISSIONS.length - 1;
          const revoked = p.revocable && mcpRevoked;
          return (
            <div
              key={p.id}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '11px 12px',
                background: 'var(--panel-bg)',
                borderBottom: isLast ? 'none' : '1.5px solid var(--w-divider)',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{
                  fontSize: 11.5, fontWeight: 600, lineHeight: 1.3,
                  color: 'var(--w-ink-2)', margin: 0,
                }}>
                  {p.name}
                </p>
                <p style={{ fontSize: 10, color: 'var(--w-ink-5)', marginTop: 1, lineHeight: 1.3 }}>
                  {p.why}
                </p>
              </div>

              {p.revocable ? (
                revoked ? (
                  <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--w-ink-4)' }}>Revoked</span>
                ) : (
                  <Button variant="secondary" size="sm" onClick={revokeMcp}>Revoke</Button>
                )
              ) : (
                <span style={{
                  fontSize: 10, fontWeight: 600, flexShrink: 0,
                  color: p.required ? 'var(--w-ink-4)' : 'var(--w-success)',
                }}>
                  {p.required ? 'Required' : 'Optional'}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
