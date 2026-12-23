/**
 * Local MCP handlers for the "profiles" tool group.
 *
 * Runs in the service worker (`app/bg.js` context), which cannot switch
 * profiles itself: `activate_profile` leaves a request that an open page, or
 * the next new tab, acts on. Nothing about a profile's account leaves here.
 *
 * @since 4.13.0
 */

import { readRegistry } from '../../profiles/registry';
import { REQUEST_KEY } from '../../profiles/keys';
import { chromeLocal } from './storage';

/** The switch reloads every page, so the answer gets out first. */
export const SWITCH_DELAY_MS = 500;

/** The registry as the MCP profile shape. Never the account. */
export function mapProfilesForMcp(registry) {
  return (registry?.items ?? []).map(({ id, name, color, icon }) => ({
    id, name, color, icon, active: id === registry.activeId,
  }));
}

/** Resolve a profile id-or-name to its id, or null. */
export function resolveProfileId(profiles, profile) {
  if (!Array.isArray(profiles) || typeof profile !== 'string') return null;
  const q = profile.trim();
  if (!q) return null;
  const found =
    profiles.find((p) => p?.id === q) ??
    profiles.find((p) => (p?.name ?? '').trim().toLowerCase() === q.toLowerCase());
  return found ? found.id : null;
}

/**
 * `list_profiles`: `{id,name,color,icon,active}` for each profile.
 * @since 4.13.0
 */
export async function listProfiles() {
  return mapProfilesForMcp(await readRegistry());
}

/**
 * `activate_profile`: ask for a switch by id or name. `pending` is true when a
 * switch was requested, false when the profile is already in use.
 * @since 4.13.0
 */
export async function activateProfile(args = {}) {
  const profile = args?.profile;
  if (typeof profile !== 'string' || !profile.trim()) {
    throw new Error('A profile to activate is required.');
  }

  const storage = chromeLocal();
  const registry = await readRegistry();
  const id = resolveProfileId(registry.items, profile);
  if (!id) throw new Error(`Unknown profile: ${profile}`);
  const { name } = registry.items.find((p) => p.id === id);

  if (id === registry.activeId) return { id, name, pending: false };

  setTimeout(() => {
    storage.set({ [REQUEST_KEY]: { id, at: Date.now(), source: 'mcp' } })?.catch(() => {});
  }, SWITCH_DELAY_MS);

  return { id, name, pending: true };
}
