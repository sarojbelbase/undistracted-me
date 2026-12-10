/**
 * Privacy & Permissions: what the extension can see, and why.
 * Static, honest list that mirrors the install dialog. Host access is required
 * for the blocker; the local AI connection is a loopback path within it, not a
 * separate optional permission.
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

// `prompt` rows still ask in the browser the first time a feature needs them,
// even though the manifest permission itself is granted at install.
const PERMISSIONS = [
  { id: 'block', name: 'Block content on any page', why: 'Core of site blocking' },
  { id: 'contextMenus', name: 'Context menu', why: 'Right-click "Save to Pocket"' },
  { id: 'activeTab', name: 'Active tab', why: 'Clip the page you are on' },
  { id: 'storage', name: 'Storage', why: 'Save your settings and data locally' },
  { id: 'tabs', name: 'Tabs and scripting', why: 'Detect and block distracting sites' },
  { id: 'alarms', name: 'Alarms', why: 'Schedule auto-unblock and sync' },
  { id: 'identity', name: 'Sign-in', why: 'Connect Google or Spotify when you choose to' },
  { id: 'topSites', name: 'Top sites', why: 'Your most-visited sites row' },
  { id: 'idle', name: 'Idle state', why: 'Skip break reminders while you are away' },
  { id: 'tabGroups', name: 'Tab groups', why: 'Routines that group your tabs' },
  { id: 'notifications', name: 'Notifications', why: 'Timer and schedule alerts', prompt: true },
  { id: 'geolocation', name: 'Location', why: 'Weather for your city', prompt: true },
  { id: 'flows', name: 'Flows', why: 'Record steps in one tab, encrypted on this device' },
];

export const Privacy = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p style={{ fontSize: 11.5, color: 'var(--w-ink-4)', lineHeight: 1.6, margin: 0 }}>
        Everything the extension can see, and why. Permissions are granted at install unless the row says Asks first. Nothing reads page content on its own: the Notch only draws its own bar, and reads selected text only when you save or clip it.
      </p>

      <div style={{
        display: 'flex', flexDirection: 'column',
        borderRadius: 12,
        border: '1px solid var(--card-border)',
        overflow: 'hidden',
      }}>
        {PERMISSIONS.map((p, i) => {
          const isLast = i === PERMISSIONS.length - 1;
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

              <span style={{
                fontSize: 10, fontWeight: 600, flexShrink: 0,
                color: p.prompt ? 'var(--w-success)' : 'var(--w-ink-4)',
              }}>
                {p.prompt ? 'Asks first' : 'At install'}
              </span>
            </div>
          );
        })}
      </div>

      <p style={{ fontSize: 11, color: 'var(--w-ink-5)', lineHeight: 1.6, margin: 0 }}>
        AI connections run over the required host access above, loopback only, and stay off until you turn them on.
      </p>
    </div>
  );
};
