/**
 * Local MCP handler registration.
 *
 * Imports the four handler modules and registers each of the 8 local tools via
 * `registerHandler`, overwriting the "not implemented" placeholders that
 * `registry.js` installed at load. Imported once from `app/bg.js` so the
 * service worker registers the real handlers before any tool call resolves.
 *
 * @since 4.13.0
 */

import { registerHandler } from '../registry';
import { listBlockedSites, blockSite } from './blocking';
import { listPocketFolders, searchPocket, saveToPocket } from './pocket';
import { listUpcomingEvents } from './events';
import { listProfiles, activateProfile } from './profiles';
import { listSubscriptions, addSubscription } from './subscriptions';

registerHandler('list_blocked_sites', listBlockedSites);
registerHandler('block_site', blockSite);
registerHandler('list_pocket_folders', listPocketFolders);
registerHandler('search_pocket', searchPocket);
registerHandler('save_to_pocket', saveToPocket);
registerHandler('list_upcoming_events', listUpcomingEvents);
registerHandler('list_profiles', listProfiles);
registerHandler('activate_profile', activateProfile);
registerHandler('list_subscriptions', listSubscriptions);
registerHandler('add_subscription', addSubscription);
