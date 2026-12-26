/**
 * The profiles on this browser, for the UI.
 *
 * Storage holds the truth (registry.js). The list without accounts is there on
 * the first paint, the accounts follow a moment later.
 */
import { create } from 'zustand';
import { resolveAccentHex } from '../constants/accents';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { forgetMail } from '../mail/counts';
import { edited, hasUnsent, syncNow } from '../sync/engine';
import { signInErrorCode } from '../utilities/index';
import { mirrorState } from '../utilities/mirrorStorage';
import { signInToGoogle } from '../utilities/googleAuth';
import { track, TELEMETRY_EVENTS } from '../utilities/telemetry';
import { accountId, lookFromDrive, suggestLook } from './account';
import { VIEW_KEY } from './keys';
import {
  HOME_ID, MAX_PROFILES, activeOf, cleanProfile, readRegistry, readView, sameAccount, writeRegistry,
} from './registry';
import { dropParked, parkNew, switchWorkspace, withProfileLock } from './workspace';

/** How long a switch waits for the last edits to reach Drive. They are kept either way. */
const LAST_SYNC_MS = 1_200;

/** Accounts need the extension: a web page cannot stay signed in to several. */
export const canAddProfiles = () => typeof globalThis.chrome?.identity?.launchWebAuthFlow === 'function';

/**
 * The id for a new profile. It comes from the address, but a profile keeps its
 * id when it is given to another account, so it may be taken.
 */
async function freeId(account) {
  const base = await accountId(account.email);
  const { items } = await readRegistry();
  const taken = (id) => items.some((p) => p.id === id && !sameAccount(p.account, account));
  let id = base;
  for (let n = 2; taken(id); n += 1) id = `${base}-${n}`;
  return id;
}

const view = readView();

export const useProfilesStore = create((set, get) => {
  const show = (registry) => set({ profiles: registry.items, activeId: registry.activeId });

  /** Change the stored list, one tab at a time. */
  const update = (change) =>
    withProfileLock(async () => {
      const next = change(await readRegistry());
      if (next) show(await writeRegistry(next));
    });

  return {
    profiles: view.items,
    activeId: view.activeId,
    /** The id of the profile on its way in, while a switch runs. */
    switchingTo: null,
    /** A code: `switch`, `limit` or one from signInErrorCode(). */
    error: null,

    load: async () => {
      const registry = await readRegistry();
      show(registry);
      const active = activeOf(registry);
      mirrorState({
        [STORAGE_KEYS.PROFILE_ACTIVE_META]: {
          id: active.id, name: active.name, accent: resolveAccentHex(active.color), isDefault: active.home,
        },
      });
      return registry;
    },

    /** Bring in another profile. Every open page starts over with it. */
    switchTo: async (id, { source = 'manual', forget = false } = {}) => {
      const { activeId, switchingTo, profiles } = get();
      if (switchingTo || id === activeId || !profiles.some((p) => p.id === id)) return false;
      set({ switchingTo: id, error: null });
      try {
        globalThis.dispatchEvent(new Event('um:flush'));
        if (hasUnsent()) {
          await Promise.race([syncNow(), new Promise((resolve) => setTimeout(resolve, LAST_SYNC_MS))]);
        }
        track(TELEMETRY_EVENTS.PROFILE_SWITCHED, { source });
        await switchWorkspace(id, { forget });
        return true;
      } catch (err) {
        console.error('[profiles] switch failed:', err);
        set({ switchingTo: null, error: 'switch' });
        return false;
      }
    },

    /**
     * Sign in with another account. Nothing is stored yet.
     * @returns {Promise<{ draft: Object } | { existing: Object } | { error: string }>}
     */
    signInToAdd: async () => {
      if (get().profiles.length >= MAX_PROFILES) return { error: 'limit' };
      try {
        return await get().draftFor(await signInToGoogle({ pick: true }));
      } catch (err) {
        return { error: signInErrorCode(err) };
      }
    },

    /** What a new sign-in would become. */
    draftFor: async ({ tokens, account }) => {
      if (!account?.email) return { error: 'interrupted' };
      const { profiles } = get();
      const existing = profiles.find((p) => sameAccount(p.account, account));
      if (existing) return { existing };
      const known = await lookFromDrive(tokens);
      const look = { ...suggestLook(account, profiles), ...known };
      return { draft: { tokens, account, ...look, suggested: known.name ? null : look } };
    },

    /** Make the profile and switch to it. */
    add: async ({ tokens, account, name, color, icon, suggested = null }) => {
      const id = await freeId(account);
      // Our own guess must not replace the name the account has elsewhere.
      const guessed = !!suggested
        && suggested.name === name && suggested.color === color && suggested.icon === icon;
      await parkNew(id, { cl: { google_tokens: tokens } });
      await update((registry) => {
        const items = registry.items.filter((p) => p.id !== id);
        const profile = cleanProfile({ id, name, color, icon, guessed, account, createdAt: Date.now() });
        return { ...registry, items: [...items, profile] };
      });
      track(TELEMETRY_EVENTS.ACCOUNT_CONNECTED, { service: 'google' });
      return get().switchTo(id, { source: 'added' });
    },

    /** Change the name, colour or icon. */
    edit: async (id, look) => {
      await update((registry) => ({
        ...registry,
        items: registry.items.map((p, i) => (p.id === id ? cleanProfile({ ...p, ...look, guessed: false }, i) : p)),
      }));
      if (id === get().activeId) edited();
    },

    /** Remove a profile from this browser. Its Google Drive copy stays. */
    remove: async (id) => {
      if (id === HOME_ID) return false;
      if (id === get().activeId) {
        await forgetMail(id); // the switch reloads the page
        return get().switchTo(HOME_ID, { source: 'removed', forget: true });
      }
      await update((registry) => ({ ...registry, items: registry.items.filter((p) => p.id !== id) }));
      await dropParked(id);
      await forgetMail(id);
      return true;
    },

    /** Remember whose the profile in use is. */
    setAccount: (account) =>
      update((registry) => ({
        ...registry,
        items: registry.items.map((p) => (p.id === registry.activeId ? { ...p, account } : p)),
      })),

    clearError: () => set({ error: null }),
  };
});

export const useActiveProfile = () =>
  useProfilesStore((s) => s.profiles.find((p) => p.id === s.activeId) ?? s.profiles[0]);

export const activeProfile = () => {
  const { profiles, activeId } = useProfilesStore.getState();
  return profiles.find((p) => p.id === activeId) ?? profiles[0];
};

// A name changed in another tab, or arrived with sync.
globalThis.addEventListener?.('um:profiles_changed', () => useProfilesStore.getState().load());
globalThis.addEventListener?.('storage', (e) => {
  if (e.key === VIEW_KEY) useProfilesStore.getState().load();
});
