/**
 * Settings that lock each other: when one decides about another, the other stays on
 * screen behind a lock that says why (components/ui/Locked.jsx).
 *
 *   const lock = useSettingsLock();
 *   <SettingsRow {...rowProps(rows, 'accent')} locked={style === 'retro' && lock(rows.accent, 'retro')} />
 *
 * The words are `locked` in the row's copy, a string or one per reason, and `needs`
 * names the setting that decides, which is where a click on the lock goes. A whole
 * group has the same two under its tab's `text`, for <Locked block>.
 */
import { createContext, useCallback, useContext } from 'react';
import { SETTINGS_LOCK } from '../../constants/copy';
import { COPY } from './copy';

/** (anchor) => void: lands on one setting, whatever tab it is on. Settings.jsx gives it. */
export const SettingsJump = createContext(null);

/** @returns {[string, object] | []} the tab a setting is on, and its copy */
export const whereIs = (anchor) => {
  const tab = Object.keys(COPY).find((id) => COPY[id].rows?.[anchor]);
  return tab ? [tab, COPY[tab].rows[anchor]] : [];
};

export function useSettingsLock() {
  const jump = useContext(SettingsJump);
  return useCallback((row, reason) => {
    const why = typeof row.locked === 'object' ? row.locked[reason] : row.locked;
    const [, decides] = whereIs(row.needs);
    return {
      why,
      go: jump && decides ? { label: SETTINGS_LOCK.go(decides.title ?? decides.label), run: () => jump(row.needs) } : undefined,
    };
  }, [jump]);
}
