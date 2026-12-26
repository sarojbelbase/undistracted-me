/**
 * A new permission with a warning switches the extension off for every current
 * user until they accept it. Ask Chrome what a new one warns about before adding
 * it here: chrome.management.getPermissionWarningsByManifest.
 */
import { describe, it, expect } from 'vitest';
import manifest from '../../public/manifest.json';

describe('the manifest', () => {
  it('asks for these permissions and no others', () => {
    expect([...manifest.permissions].sort()).toEqual([
      'activeTab', 'alarms', 'contextMenus', 'declarativeNetRequest', 'geolocation', 'identity', 'idle',
      'notifications', 'scripting', 'storage', 'tabs', 'topSites', 'unlimitedStorage',
    ]);
  });
});
