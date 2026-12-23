/**
 * The privacy half of the About & privacy tab: what the extension can see and
 * why. Static list of what public/manifest.json asks for, all granted at
 * install. Host access is required for the blocker; the local AI connection is
 * a loopback path within it, not a separate optional permission.
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { SettingsSection } from '../ui/SettingsSection';
import { about } from './copy/about';

const { rows, text } = about;
const permissions = rows.permissions;

export const Privacy = () => (
  <SettingsSection anchor="permissions" title={permissions.label}>
    <p className="settings-intro">{permissions.readsFact}</p>
    <p className="settings-intro">{permissions.aiFact}</p>
    <dl className="settings-facts">
      {Object.entries(text.grants).map(([id, { name, why }]) => (
        <div key={id}>
          <dt>{name}</dt>
          <dd>{why}</dd>
        </div>
      ))}
    </dl>
  </SettingsSection>
);
