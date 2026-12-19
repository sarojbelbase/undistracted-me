/**
 * Privacy: what the extension can see, and why.
 * Static, honest list that mirrors the install dialog. Host access is required
 * for the blocker; the local AI connection is a loopback path within it, not a
 * separate optional permission.
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { SettingsRow } from '../ui/SettingsRow';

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

export const Privacy = () => (
  <div className="settings-stack">
    <p className="settings-intro">
      Permissions are granted at install unless a row says Asks first. Nothing reads page content on its own.
    </p>

    <div className="settings-rows">
      {PERMISSIONS.map((p) => (
        <SettingsRow key={p.id} label={p.name} description={p.why}>
          <span className="w-caption" data-prompt={p.prompt || undefined}>
            {p.prompt ? 'Asks first' : 'At install'}
          </span>
        </SettingsRow>
      ))}
    </div>

    <p className="settings-intro">
      AI access uses the host access above, loopback only. It is off until you turn it on.
    </p>
  </div>
);
