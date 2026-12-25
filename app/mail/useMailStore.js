/**
 * Unread mail for the UI: the counts, turning it on and off and the hooks.
 *
 * Nothing is read until `load()` is called, and nothing calls it on a new tab
 * while there is one profile and it is off.
 */
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { useOnline } from '../hooks/useOnline';
import { isStale } from '../profiles/fence';
import { useProfilesStore } from '../profiles/useProfilesStore';
import { GOOGLE_ACCOUNT_CHANGED, useGoogleAccountStore } from '../store/useGoogleAccountStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { askDataConsent } from '../utilities/dataConsent';
import { isOnline, tryAgain } from '../utilities/online';
import {
  PARKED_FRESH_MS, countLive, forgetMail, readCounts, refreshMail, saveLive, subscribeCounts,
} from './counts';

const activeId = () => useProfilesStore.getState().activeId;
let listening = false;

export const useMailStore = create((set, get) => {
  /** Counts written by this page, another one or the worker. */
  const listen = () => {
    if (listening) return;
    listening = true;
    subscribeCounts((counts) => set({ counts }));
    globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
      const change = area === 'local' && changes[STORAGE_KEYS.MAIL_UNREAD];
      if (change) set({ counts: change.newValue ?? {} });
    });
  };

  return {
    counts: {},
    busy: false,
    /** A code: `offline`, `failed`, `no_permission`, `signed_out` or one from signInErrorCode(). */
    error: null,

    load: async () => {
      listen();
      set({ counts: await readCounts() });
    },

    refresh: async (options) => {
      try {
        const counted = await refreshMail(options);
        if (counted) set({ error: counted.error ?? null });
      } catch {
        set({ error: 'failed' });
      }
    },

    /**
     * Turn the count on, or change what it counts. Google's page shows only when
     * the permission is missing. Without it the setting stays as it was.
     */
    turnOn: async (scope) => {
      if (get().busy) return false;
      // Firefox only asks while the click is fresh, and a count comes first.
      const consent = askDataConsent('authenticationInfo');
      set({ busy: true, error: null });
      listen();
      const id = activeId();
      const settings = useSettingsStore.getState();
      const wasOn = settings.mailUnread !== 'off';
      try {
        if (!isOnline() && !(await tryAgain())) {
          if (wasOn) settings.setMailUnread(scope);
          set({ error: 'offline' });
          return false;
        }
        let counted = await countLive(id, scope);
        if (counted.state === 'no_permission') {
          await consent;
          await useGoogleAccountStore.getState().connect({ mail: true });
          const { error, other, clearError } = useGoogleAccountStore.getState();
          if (error) {
            clearError(); // said at the mail row, not twice
            set({ error });
            return false;
          }
          if (other) return false; // the dialog about the other account is open
          counted = await countLive(id, scope);
        }
        const ok = counted.state === 'ok';
        if (ok || wasOn) {
          settings.setMailUnread(scope);
          if (!counted.error) await saveLive(id, scope, counted);
        }
        set({ error: ok ? null : counted.error ?? counted.state });
        return ok;
      } catch {
        set({ error: 'failed' });
        return false;
      } finally {
        set({ busy: false });
      }
    },

    turnOff: async () => {
      useSettingsStore.getState().setMailUnread('off');
      set({ error: null });
      await forgetMail(activeId());
    },

    clearError: () => set({ error: null }),
  };
});

/**
 * The number to show next to a profile, or null. It counts conversations, which
 * is what Gmail shows next to Inbox.
 */
export function useUnread(profileId) {
  const setting = useSettingsStore((s) => s.mailUnread);
  const inUse = useProfilesStore((s) => s.activeId === profileId);
  return useMailStore((s) => {
    const known = s.counts[profileId];
    // A parked profile has an entry only while it is on there.
    if (known?.state !== 'ok' || (inUse && known.scope !== setting)) return null;
    return known.threads;
  });
}

/** The worker counts the other profiles, when what is stored is old. */
function askForParked() {
  const { counts } = useMailStore.getState();
  const old = useProfilesStore.getState().profiles.some(
    ({ id }) => id !== activeId() && counts[id] && Date.now() - counts[id].at > PARKED_FRESH_MS,
  );
  if (old) globalThis.chrome?.runtime?.sendMessage?.({ type: 'MAIL_REFRESH_PARKED' })?.catch?.(() => {});
}

/** Keeps the counts fresh while a page is open. Mount it once. */
export function useMailSync() {
  const scope = useSettingsStore((s) => s.mailUnread);
  const several = useProfilesStore((s) => s.profiles.length > 1);
  const online = useOnline();
  const on = scope !== 'off';

  // Turned off here, in another tab or by sync: the count goes. A page left
  // behind by a profile switch also sees the setting change: it deletes nothing.
  const wasOn = useRef(on);
  useEffect(() => {
    if (wasOn.current && !on && !isStale()) forgetMail(activeId()).catch(() => {});
    wasOn.current = on;
  }, [on]);

  useEffect(() => {
    if (!on) return undefined;
    const { load, refresh } = useMailStore.getState();
    load();
    if (online) refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    const onAccount = (e) => { if (e.detail?.connected) refresh({ maxAge: 0 }); };
    document.addEventListener('visibilitychange', onVisible);
    globalThis.addEventListener(GOOGLE_ACCOUNT_CHANGED, onAccount);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      globalThis.removeEventListener(GOOGLE_ACCOUNT_CHANGED, onAccount);
    };
  }, [on, scope, online]);

  useEffect(() => {
    if (several) useMailStore.getState().load().then(askForParked).catch(() => {});
  }, [several]);
}
