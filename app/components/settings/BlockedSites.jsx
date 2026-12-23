/**
 * BlockedSites: settings tab for managing blocked domains.
 *
 * Features:
 *   - "Lock the list" toggle (strictBlocking: when on, sites cannot be removed)
 *   - Per-site list with a time left chip, a status line and a remove action
 *   - Add domain in one of three modes: for a while, forever or a daily time
 *     limit (the site is blocked once its tracked time for the rolling 24h
 *     window passes the cap, then unblocked when the window rolls over)
 *   - Unblock all
 *
 * The words are in copy/blockedSites.js.
 */

import { useState, useEffect, useRef } from 'react';
import { Trash3Fill, PlusLg, ClockFill, ShieldLockFill, XLg } from '../../icons';
import { getBlockedSites, blockSite, unblockSite, clearBlockedSites, setDailyLimit, isDailyLimitEntry } from '../../utilities/siteBlocker';
import { getDailyBlockState } from '../../utilities/dailyLimits';
import { onClockTick } from '../../utilities/sharedClock';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { IconButton } from '../ui/IconButton';
import { Toggle } from '../ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { IconTile } from '../ui/IconTile';
import { FaviconIcon } from '../ui/FaviconIcon';
import { EmptyState } from '../ui/EmptyState';
import { SegmentedControl } from '../ui/SegmentedControl';
import { useSettingsStore } from '../../store';
import { rowProps } from './copy/read';
import { blockedSites } from './copy/blockedSites';

const { rows, text } = blockedSites;
const list = rows['blocked-sites'];

/** A time of day, the way this device writes it. */
const fmtTime = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** Format a millisecond duration as a compact "2h 14m" / "45m" string. */
const fmtDuration = (ms) => {
  const mins = Math.round(ms / 60000);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const r = mins % 60;
    return r > 0 ? `${h}h ${r}m` : `${h}h`;
  }
  return `${mins}m`;
};

export const BlockedSites = () => {
  const strictBlocking = useSettingsStore((s) => s.strictBlocking);
  const setStrictBlocking = useSettingsStore((s) => s.setStrictBlocking);
  const [sites, setSites] = useState(() => getBlockedSites());
  const [input, setInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState('timed');
  const [now, setNow] = useState(Date.now());
  const [usage, setUsage] = useState({});

  // Tick `now` every second for countdown display: via the shared clock so we
  // never add a per-component 1s interval (one timer drives every new tab).
  // Only subscribe while there's at least one site with a finite countdown.
  const hasCountdown = sites.some((s) => s.blockedUntil != null && !s.infinite);
  useEffect(() => {
    if (!hasCountdown) return;
    return onClockTick(() => setNow(Date.now()));
  }, [hasCountdown]);

  // Refresh the site list once on mount.
  useEffect(() => {
    setSites(getBlockedSites());
  }, []);

  // Daily-limit entries carry how much is used and when their 24 hours end,
  // worked out from the SW's usage mirror.
  useEffect(() => {
    const daily = sites.filter(isDailyLimitEntry);
    if (!daily.length || typeof chrome === 'undefined' || !chrome.storage?.local) return;
    let cancelled = false;
    const refresh = async () => {
      const states = await Promise.all(daily.map(async (s) => [s.domain, await getDailyBlockState(s)]));
      if (!cancelled) setUsage(Object.fromEntries(states));
    };
    refresh();
    const iv = setInterval(refresh, 30000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [sites]);

  // The form replaces the Add button, so closing it hands focus back to that
  // button instead of dropping it to the page.
  const addButtonRef = useRef(null);
  const wasAdding = useRef(false);
  useEffect(() => {
    if (wasAdding.current && !adding) addButtonRef.current?.focus();
    wasAdding.current = adding;
  }, [adding]);

  const closeAdd = () => { setAdding(false); setInput(''); setMode('timed'); };
  const refreshSites = () => setSites(getBlockedSites());

  const handleTimed = async (mins) => {
    const domain = input.trim().toLowerCase();
    if (!domain) return;
    await blockSite(domain, mins);
    refreshSites();
    closeAdd();
  };

  const handleForever = async () => {
    const domain = input.trim().toLowerCase();
    if (!domain) return;
    await blockSite(domain, -1);
    refreshSites();
    closeAdd();
  };

  const handleDaily = async (mins) => {
    const domain = input.trim().toLowerCase();
    if (!domain) return;
    await setDailyLimit(domain, mins);
    refreshSites();
    closeAdd();
  };

  const handleEnter = () => {
    if (mode === 'forever') handleForever();
    else if (mode === 'daily') handleDaily(30);
    else handleTimed(text.timedPresets[1].value);
  };

  const handleRemove = async (domain) => {
    await unblockSite(domain);
    refreshSites();
  };

  const handleClearAll = async () => {
    await clearBlockedSites();
    setSites([]);
    setUsage({});
  };

  // A running timed block outranks the daily limit on the same site.
  const isDailyOnly = (site) => isDailyLimitEntry(site) && !(site.blockedUntil > now);

  const fmtRemaining = (site) => {
    if (site.infinite) return null; // no countdown for infinite blocks
    if (isDailyOnly(site)) return null; // no expiry countdown; see detail line
    if (site.blockedUntil == null) return null;
    const ms = site.blockedUntil - now;
    if (ms <= 0) return text.status.ended;
    return fmtDuration(ms);
  };

  // The line under a site: how it is blocked, until when or how much is used.
  const detailFor = (site) => {
    if (site.infinite) return text.status.forever;
    if (isDailyOnly(site)) {
      const limit = fmtDuration(site.dailyLimitMinutes * 60000);
      const state = usage[site.domain];
      if (state?.blocked) return text.status.limitReached(fmtTime(state.resetTs));
      if (state?.usedMs > 0) return text.status.limitUsed(fmtDuration(state.usedMs), limit);
      return text.status.limit(limit);
    }
    return site.blockedUntil ? text.status.timed(fmtTime(site.blockedUntil)) : null;
  };

  const hasInput = input.trim().length > 0;

  return (
    <div className="settings-stack">

      {/* ── Lock the list ── */}
      <div className="settings-rows">
        <SettingsRow {...rowProps(rows, 'strict-blocking')}>
          <Toggle checked={strictBlocking} onChange={setStrictBlocking} ariaLabel={rows['strict-blocking'].label} />
        </SettingsRow>
      </div>

      {/* ── Blocked sites list. Unblock all is gone while the list is locked. ── */}
      <SettingsSection
        anchor="blocked-sites"
        title={list.title}
        action={!strictBlocking && sites.length > 0 && (
          <ConfirmButton
            variant="ghost"
            size="sm"
            danger
            label={list.actionAria}
            onConfirm={handleClearAll}
          >
            <Trash3Fill size={11} aria-hidden="true" />
            {list.action}
          </ConfirmButton>
        )}
      >
        {sites.length > 0 ? (
          <div className="settings-rows">
            {sites.map((site) => {
              const remaining = fmtRemaining(site);
              return (
                <SettingsRow
                  key={site.domain}
                  icon={(
                    <IconTile size="md" tone="favicon">
                      <FaviconIcon url={`https://${site.domain}`} size={16} inTile />
                    </IconTile>
                  )}
                  label={site.domain}
                  description={detailFor(site)}
                >
                  {remaining && (
                    <span className="w-caption settings-countdown" data-expired={remaining === text.status.ended || undefined}>
                      <ClockFill size={10} aria-hidden="true" />
                      {remaining}
                    </span>
                  )}
                  {!strictBlocking && (
                    <IconButton
                      size="sm"
                      className="um-icon-btn--danger"
                      label={text.unblock.aria(site.domain)}
                      onClick={() => handleRemove(site.domain)}
                    >
                      <XLg size={11} />
                    </IconButton>
                  )}
                </SettingsRow>
              );
            })}
          </div>
        ) : (
          <EmptyState
            size="sm"
            icon={<ShieldLockFill size={18} />}
            title={list.empty.title}
          />
        )}

        {/* ── Add site ── */}
        {adding ? (
          <div
            role="group"
            aria-label={text.add.action}
            className="settings-inline-form"
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              // Escape backs out of this form only: without the stop it also
              // reached the dialog and closed Settings.
              e.stopPropagation();
              closeAdd();
            }}
          >
            <Input
              pill
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && hasInput) handleEnter();
              }}
              placeholder={text.add.placeholder}
              aria-label={text.add.aria}
              autoFocus
            />

            <SegmentedControl
              options={text.mode.options}
              value={mode}
              onChange={setMode}
              size="sm"
              inline
              ariaLabel={text.mode.aria}
            />

            <div className="flex flex-wrap gap-1.5">
              {mode === 'forever' ? (
                <Button
                  variant="soft"
                  size="sm"
                  onClick={handleForever}
                  disabled={!hasInput}
                >
                  {text.foreverAction}
                </Button>
              ) : mode === 'daily' ? (
                text.dailyPresets.map((p) => (
                  <Button
                    key={p.value}
                    variant="soft"
                    size="sm"
                    onClick={() => handleDaily(p.value)}
                    disabled={!hasInput}
                  >
                    {p.label}
                  </Button>
                ))
              ) : (
                text.timedPresets.map((p) => (
                  <Button
                    key={p.value}
                    variant="soft"
                    size="sm"
                    onClick={() => handleTimed(p.value)}
                    disabled={!hasInput}
                  >
                    {p.label}
                  </Button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div>
            <Button ref={addButtonRef} variant="secondary" size="sm" onClick={() => setAdding(true)}>
              <PlusLg size={10} aria-hidden="true" /> {text.add.action}
            </Button>
          </div>
        )}
      </SettingsSection>
    </div>
  );
};

export default BlockedSites;
