/**
 * BlockedSites: the sites you keep yourself away from.
 *
 * A list with each site's rule in words, how much is left and a button to change
 * or remove it. Adding and changing is one dialog (blocked/SiteDialog.jsx). While
 * the list is locked, sites can be added but not changed or removed.
 *
 * The words are in copy/blockedSites.js.
 */

import { useState, useEffect, useRef } from 'react';
import { PlusLg, PencilSquare, ShieldLockFill, Trash } from '../../icons';
import { getBlockedSites, unblockSite, clearBlockedSites, isDailyLimitEntry } from '../../utilities/siteBlocker';
import { getDailyBlockState } from '../../utilities/dailyLimits';
import { onClockTick } from '../../utilities/sharedClock';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { Toggle } from '../ui/Toggle';
import { SettingsRow, SettingsRows } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { IconTile } from '../ui/IconTile';
import { FaviconIcon } from '../ui/FaviconIcon';
import { EmptyState } from '../ui/EmptyState';
import { Locked } from '../ui/Locked';
import { snackbar } from '../ui/Snackbar';
import { useSettingsStore } from '../../store';
import { SiteDialog } from './blocked/SiteDialog';
import { fmtDuration, fmtWhen, isRunning, restore } from './blocked/rule';
import { rowProps } from './copy/read';
import { useSettingsLock } from './settingsLock';
import { blockedSites } from './copy/blockedSites';

const { rows, text } = blockedSites;
const { status } = text;
const list = rows['blocked-sites'];

/**
 * How a site is blocked and how much is left, in words. A running block outranks
 * the daily limit on the same site.
 * @param {{ blocked: boolean, usedMs: number, resetTs: number }} [used] of the limit
 */
function describeSite(site, now, used) {
  if (site.infinite) return { rule: status.forever };
  if (isRunning(site, now) || !isDailyLimitEntry(site)) {
    const ms = site.blockedUntil - now;
    return { rule: status.timed(fmtWhen(site.blockedUntil, now)), left: ms > 0 ? status.left(fmtDuration(ms)) : status.ended };
  }
  const limitMs = site.dailyLimitMinutes * 60_000;
  const limit = fmtDuration(limitMs);
  if (used?.blocked) return { rule: status.limitReached(fmtWhen(used.resetTs, now)) };
  if (used?.usedMs > 0) {
    return { rule: status.limitUsed(fmtDuration(used.usedMs), limit), left: status.left(fmtDuration(limitMs - used.usedMs)) };
  }
  return { rule: status.limit(limit) };
}

export const BlockedSites = () => {
  const lock = useSettingsLock();
  const strictBlocking = useSettingsStore((s) => s.strictBlocking);
  const setStrictBlocking = useSettingsStore((s) => s.setStrictBlocking);
  const [sites, setSites] = useState(() => getBlockedSites());
  const [dialog, setDialog] = useState(null); // 'add' | the entry to change
  const [now, setNow] = useState(() => Date.now());
  const [usage, setUsage] = useState({});

  // One shared clock drives every new tab, so no interval of our own, and only
  // while there is something that counts down.
  const hasCountdown = sites.some((s) => s.blockedUntil != null && !s.infinite);
  useEffect(() => {
    if (!hasCountdown) return undefined;
    return onClockTick(() => setNow(Date.now()));
  }, [hasCountdown]);

  // Daily-limit entries carry how much is used and when their 24 hours end,
  // worked out from the SW's usage mirror.
  useEffect(() => {
    const daily = sites.filter(isDailyLimitEntry);
    if (!daily.length || typeof chrome === 'undefined' || !chrome.storage?.local) return undefined;
    let cancelled = false;
    const refresh = async () => {
      const states = await Promise.all(daily.map(async (s) => [s.domain, await getDailyBlockState(s)]));
      if (!cancelled) setUsage(Object.fromEntries(states));
    };
    refresh();
    const iv = setInterval(refresh, 30000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [sites]);

  // The row of a removed site is gone, and the focus with it.
  const addButton = useRef(null);
  const removed = useRef(false);
  useEffect(() => {
    if (removed.current) addButton.current?.focus();
    removed.current = false;
  }, [sites]);

  const refresh = () => {
    setNow(Date.now());
    setSites(getBlockedSites());
  };
  const saved = (refused) => {
    setDialog(null);
    refresh();
    if (refused.length) snackbar(refused.length === 1 ? text.keptOne(refused[0]) : text.keptMany(refused.length));
  };
  const remove = async (site) => {
    await unblockSite(site.domain);
    removed.current = true;
    refresh();
    snackbar(text.unblock.done(site.domain), {
      action: text.unblock.undo,
      onAction: () => restore(site).then(refresh),
    });
  };
  const removeAll = async () => {
    await clearBlockedSites();
    removed.current = true;
    refresh();
  };

  const addSite = (
    <Button ref={addButton} variant="secondary" size="sm" onClick={() => setDialog('add')}>
      <PlusLg size={10} aria-hidden="true" /> {text.add.action}
    </Button>
  );

  return (
    <div className="settings-stack">
      <SettingsRows>
        <SettingsRow {...rowProps(rows, 'strict-blocking')}>
          <Toggle checked={strictBlocking} onChange={setStrictBlocking} ariaLabel={rows['strict-blocking'].label} />
        </SettingsRow>
      </SettingsRows>

      {/* While the list is locked, nothing on it can be changed or taken off. */}
      <SettingsSection
        anchor="blocked-sites"
        title={list.title}
        action={sites.length > 0 && (
          <Locked when={strictBlocking} name={list.action} {...lock(text.locked)}>
            <ConfirmButton variant="ghost" size="sm" danger label={list.actionAria} onConfirm={removeAll}>
              {list.action}
            </ConfirmButton>
          </Locked>
        )}
      >
        {sites.length > 0 ? (
          <>
            <SettingsRows>
              {sites.map((site) => {
                const { rule, left } = describeSite(site, now, usage[site.domain]);
                return (
                  <SettingsRow
                    key={site.domain}
                    icon={(
                      <IconTile size="md" tone="favicon">
                        <FaviconIcon url={`https://${site.domain}`} size={16} inTile />
                      </IconTile>
                    )}
                    label={site.domain}
                    description={rule}
                  >
                    {left && <span className="w-caption settings-countdown">{left}</span>}
                    <Locked when={strictBlocking} name={site.domain} {...lock(text.locked)}>
                      <span className="settings-row__tools">
                        <IconButton size="sm" label={text.edit.aria(site.domain)} onClick={() => setDialog(site)}>
                          <PencilSquare size={13} />
                        </IconButton>
                        <IconButton size="sm" label={text.unblock.aria(site.domain)} onClick={() => remove(site)}>
                          <Trash size={13} />
                        </IconButton>
                      </span>
                    </Locked>
                  </SettingsRow>
                );
              })}
            </SettingsRows>
            <div className="mt-2.5">{addSite}</div>
          </>
        ) : (
          <EmptyState
            size="sm"
            icon={<ShieldLockFill size={18} />}
            title={list.empty.title}
            text={list.empty.text}
            action={addSite}
          />
        )}
      </SettingsSection>

      {dialog && (
        <SiteDialog
          site={dialog === 'add' ? null : dialog}
          blocked={sites.map((s) => s.domain)}
          onDone={saved}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
};

export default BlockedSites;
