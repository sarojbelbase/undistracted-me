import { create } from 'zustand';

/**
 * What the sync line in Settings, the switcher and the popup say.
 *
 * `state`: `off` (no account), `idle`, `syncing`, `offline`, `signed_out`,
 * `no_access` (Drive was not allowed), `full` (Drive is full), `newer` (another
 * device runs a newer version) or `failed`.
 */
export const useSyncStore = create(() => ({
  state: 'off',
  lastAt: 0,
  /** True while an account's setup is on its way in for the first time. */
  joining: false,
}));
