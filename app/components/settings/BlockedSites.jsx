/**
 * BlockedSites: settings tab for managing blocked domains.
 *
 * Features:
 *   - Strict blocking toggle (when on, sites cannot be unblocked)
 *   - Per-site list with duration + expiry detail and a remove action
 *   - Add domain in one of three modes: timed, block forever, or a daily time
 *     limit (the site is blocked once its tracked time for the rolling 24h
 *     window passes the cap, then unblocked when the window rolls over)
 *   - Clear all
 */

import { useState, useEffect } from 'react';
import { Trash3Fill, PlusLg, ClockFill, ShieldLockFill, XLg } from '../../icons';
import { getBlockedSites, blockSite, unblockSite, clearBlockedSites, setDailyLimit, isDailyLimitEntry } from '../../utilities/siteBlocker';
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

const TIMER_PRESETS = [
  { label: '30m', mins: 30 },
  { label: '1h', mins: 60 },
  { label: '2h', mins: 120 },
  { label: '4h', mins: 240 },
  { label: '8h', mins: 480 },
];

const DAILY_PRESETS = [
  { label: '15m', mins: 15 },
  { label: '30m', mins: 30 },
  { label: '1h', mins: 60 },
  { label: '2h', mins: 120 },
];

const MODE_OPTIONS = [
  { label: 'Timed', value: 'timed' },
  { label: 'Forever', value: 'forever' },
  { label: 'Daily limit', value: 'daily' },
];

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

  // Daily-limit entries carry their "used today" from the SW's usage mirror.
  const hasDaily = sites.some(isDailyLimitEntry);
  useEffect(() => {
    if (!hasDaily || typeof chrome === 'undefined' || !chrome.storage?.local) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const r = await chrome.storage.local.get('um_daily_usage');
        if (!cancelled) setUsage(r.um_daily_usage || {});
      } catch { /* ignore */ }
    };
    refresh();
    const iv = setInterval(refresh, 30000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [hasDaily]);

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
    else handleTimed(TIMER_PRESETS[1].mins);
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

  const fmtRemaining = (site) => {
    if (site.infinite) return null; // no countdown for infinite blocks
    if (isDailyLimitEntry(site)) return null; // no expiry countdown; see detail line
    if (site.blockedUntil == null) return null;
    const ms = site.blockedUntil - now;
    if (ms <= 0) return 'Expired';
    return fmtDuration(ms);
  };

  // Per-site detail line: the chosen mode plus expiry / usage context.
  const detailFor = (site) => {
    if (site.infinite) return 'Blocked forever';
    if (isDailyLimitEntry(site)) {
      const limitMs = site.dailyLimitMinutes * 60000;
      const used = usage[site.domain]?.usedMs || 0;
      let out = `Daily limit ${fmtDuration(limitMs)}/day`;
      if (used > 0) out += ` · used ${fmtDuration(used)} today`;
      if (used >= limitMs) out += ' · limit reached';
      return out;
    }
    const parts = [];
    if (site.totalDurationMs) parts.push(`Blocked ${fmtDuration(site.totalDurationMs)}`);
    if (site.blockedUntil) {
      const until = new Date(site.blockedUntil).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      });
      parts.push(`until ${until}`);
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  };

  const hasInput = input.trim().length > 0;

  return (
    <div className="settings-stack">

      {/* ── Strict blocking ── */}
      <div className="settings-rows">
        <SettingsRow
          label="Strict blocking"
          description="Blocked sites cannot be removed while this is on"
        >
          <Toggle checked={strictBlocking} onChange={setStrictBlocking} ariaLabel="Strict blocking" />
        </SettingsRow>
      </div>

      {/* ── Blocked sites list ── */}
      <SettingsSection title="Blocked">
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
                    <span className="w-caption settings-countdown" data-expired={remaining === 'Expired' || undefined}>
                      <ClockFill size={10} aria-hidden="true" />
                      {remaining}
                    </span>
                  )}
                  {!strictBlocking && (
                    <IconButton
                      size="sm"
                      className="um-icon-btn--danger"
                      label={`Unblock ${site.domain}`}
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
            title="No blocked sites"
            text="Add a site to block it."
          />
        )}

        {/* ── Add site ── */}
        {adding ? (
          <div className="settings-inline-form">
            <Input
              pill
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') { closeAdd(); }
                if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && hasInput) handleEnter();
              }}
              placeholder="twitter.com"
              aria-label="Site to block"
              autoFocus
            />

            <SegmentedControl
              options={MODE_OPTIONS}
              value={mode}
              onChange={setMode}
              size="sm"
              inline
              ariaLabel="Block mode"
            />

            <div className="flex flex-wrap gap-1.5">
              {mode === 'forever' ? (
                <Button
                  variant="soft"
                  size="sm"
                  onClick={handleForever}
                  disabled={!hasInput}
                >
                  Block forever
                </Button>
              ) : mode === 'daily' ? (
                DAILY_PRESETS.map((p) => (
                  <Button
                    key={p.mins}
                    variant="soft"
                    size="sm"
                    onClick={() => handleDaily(p.mins)}
                    disabled={!hasInput}
                  >
                    {p.label}/day
                  </Button>
                ))
              ) : (
                TIMER_PRESETS.map((p) => (
                  <Button
                    key={p.mins}
                    variant="soft"
                    size="sm"
                    onClick={() => handleTimed(p.mins)}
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
            <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
              <PlusLg size={10} aria-hidden="true" /> Add site
            </Button>
          </div>
        )}

        {/* ── Clear all: hidden while strict blocking is on ── */}
        {!strictBlocking && sites.length > 0 && (
          <div>
            <ConfirmButton
              variant="ghost"
              size="sm"
              danger
              label="Clear all blocked sites"
              onConfirm={handleClearAll}
            >
              <Trash3Fill size={11} aria-hidden="true" />
              Clear all
            </ConfirmButton>
          </div>
        )}
      </SettingsSection>
    </div>
  );
};

export default BlockedSites;
