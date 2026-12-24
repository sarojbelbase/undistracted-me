/**
 * The Google account of the profile in use.
 *
 * One sign-in covers Calendar, Contacts, Tasks and sync. Adding a second account
 * makes a second profile: see useProfilesStore.js.
 */
import { create } from 'zustand';
import {
  getGoogleTokenState,
  getGoogleUserProfile,
  isGoogleAuthAvailable,
  signInToGoogle,
  signOutGoogle,
  storeGoogleTokens,
} from '../utilities/googleAuth';
import { disconnectCalendar } from '../utilities/googleCalendar';
import { disconnectContacts } from '../utilities/googleContacts';
import { signInErrorCode } from '../utilities/index';
import { track, TELEMETRY_EVENTS } from '../utilities/telemetry';
import { accountId } from '../profiles/account';
import { sameAccount } from '../profiles/registry';
import { isOnline } from '../utilities/online';
import { GMAIL_SCOPE } from '../constants/urls';
import { forgetMail } from '../mail/counts';
import { useSettingsStore } from './useSettingsStore';
import { activeProfile, canAddProfiles, useProfilesStore } from '../profiles/useProfilesStore';
import { startSync, stopSync } from '../sync/engine';

/** Dispatched on connect/disconnect so hooks can react without prop-drilling. */
export const GOOGLE_ACCOUNT_CHANGED = 'google_account_changed';

/** Set after signing out by hand, so the next tab does not sign in again. */
const USER_DISCONNECTED_KEY = 'google_user_disconnected';

const announce = (connected, profile) =>
  globalThis.dispatchEvent(new CustomEvent(GOOGLE_ACCOUNT_CHANGED, { detail: { connected, profile } }));

/** Only the extension syncs: a web page loses its sign-in with the tab. */
async function sync(account) {
  if (canAddProfiles()) startSync(await accountId(account.email));
}

export const useGoogleAccountStore = create((set, get) => {
  /** Use this sign-in for the profile in use. */
  const take = async ({ tokens, account }) => {
    localStorage.removeItem(USER_DISCONNECTED_KEY);
    await storeGoogleTokens(tokens);
    await useProfilesStore.getState().setAccount(account);
    set({ connected: true, profile: account, connecting: false, expired: false, other: null });
    track(TELEMETRY_EVENTS.ACCOUNT_CONNECTED, { service: 'google' });
    announce(true, account);
    await sync(account);
  };

  return {
    connected: false,
    profile: null, // { name, email, picture } | null
    connecting: false,
    error: null, // a sign-in error code, see signInErrorCode()
    /** Google ended the sign-in: the setup is still here, sync is not running. */
    expired: false,
    /**
     * A sign-in with another account than this profile belongs to, waiting for
     * the user to decide: `{ tokens, account, existing }`.
     */
    other: null,
    initialized: false,

    /** Pick up the stored sign-in, without showing anything. Called once per page. */
    init: async () => {
      if (get().initialized) return;
      set({ initialized: true });
      const registry = await useProfilesStore.getState().load();
      if (!isGoogleAuthAvailable() || localStorage.getItem(USER_DISCONNECTED_KEY) === '1') return;
      const known = registry.items.find((p) => p.id === registry.activeId)?.account ?? null;
      const { token, reason } = await getGoogleTokenState().catch(() => ({ reason: 'offline' }));
      if (!token && reason === 'signed_out') {
        set({ expired: !!known });
        stopSync(known ? 'signed_out' : 'off');
        return;
      }
      const account = known ?? (token ? await getGoogleUserProfile() : null);
      if (!account?.email) {
        set({ connected: !!token });
        return;
      }
      if (!known) await useProfilesStore.getState().setAccount(account);
      set({ connected: true, profile: account });
      await sync(account);
    },

    /**
     * Show Google's sign-in for the profile in use. `{ mail: true }` also asks
     * for the mail permission, and so does a profile that counts its mail.
     * Buttons pass their click event, which asks for nothing more.
     */
    connect: async (options) => {
      if (!isGoogleAuthAvailable()) {
        set({ error: 'unavailable' });
        return;
      }
      if (!isOnline()) {
        set({ error: 'offline' });
        return;
      }
      set({ connecting: true, error: null, other: null });
      try {
        const known = activeProfile().account;
        const mail = options?.mail === true || useSettingsStore.getState().mailUnread !== 'off';
        const signIn = await signInToGoogle({ email: known?.email, ...(mail && { extra: [GMAIL_SCOPE] }) });
        const { account } = signIn;
        if (!account?.email) throw new Error('Sign-in interrupted');
        const existing = useProfilesStore.getState().profiles.find(
          (p) => p.id !== activeProfile().id && sameAccount(p.account, account),
        );
        if (existing || (known && !sameAccount(known, account))) {
          set({ connecting: false, other: { ...signIn, existing: existing ?? null } });
          return;
        }
        await take(signIn);
      } catch (err) {
        set({ connecting: false, error: signInErrorCode(err) });
      }
    },

    /** Give this profile to the other account after all. */
    useOther: async () => {
      const { other } = get();
      if (!other || other.existing) return;
      await forgetMail(activeProfile().id); // counted with the account before
      await take(other);
    },
    dismissOther: () => set({ other: null }),

    /** Sign out. The setup stays here and in Google Drive. */
    disconnect: async () => {
      localStorage.setItem(USER_DISCONNECTED_KEY, '1');
      const { id } = activeProfile();
      // At once: the clean-up below may take a while.
      set({ connected: false, profile: null, error: null, expired: false });
      stopSync('off');
      track(TELEMETRY_EVENTS.ACCOUNT_DISCONNECTED, { service: 'google' });
      announce(false, null);
      try { await signOutGoogle(); } catch { /* best-effort */ }
      // After the sign-in is gone, so a count on its way cannot come back.
      forgetMail(id).catch(() => { });
      Promise.resolve(disconnectCalendar()).catch(() => { });
      Promise.resolve(disconnectContacts()).catch(() => { });
    },

    clearError: () => set({ error: null }),
  };
});
