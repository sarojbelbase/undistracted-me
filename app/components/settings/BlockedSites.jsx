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
import { Trash3Fill, PlusLg, ClockFill, ShieldLockFill, XLg, HourglassSplit } from 'react-bootstrap-icons';
import { getBlockedSites, blockSite, unblockSite, clearBlockedSites, setDailyLimit, isDailyLimitEntry } from '../../utilities/siteBlocker';
import { onClockTick } from '../../utilities/sharedClock';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Toggle } from '../ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* ── Strict blocking ── */}
      <SettingsRow
        label="Strict blocking"
        description="While on, blocked sites cannot be removed. No password needed."
      >
        <Toggle checked={strictBlocking} onChange={setStrictBlocking} ariaLabel="Strict blocking" />
      </SettingsRow>

      {/* ── Blocked sites list ── */}
      {sites.length > 0 ? (
        <div style={{
          display: 'flex', flexDirection: 'column',
          borderRadius: 12,
          border: '1px solid var(--card-border)',
          overflow: 'hidden',
        }}>
          {sites.map((site, i) => {
            const isLast = i === sites.length - 1;
            const remaining = fmtRemaining(site);
            const detail = detailFor(site);
            const daily = isDailyLimitEntry(site);
            return (
              <div
                key={site.domain}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 12px',
                  background: 'var(--panel-bg)',
                  borderBottom: isLast ? 'none' : '1.5px solid var(--w-divider)',
                }}
              >
                <div style={{
                  width: 26, height: 26, borderRadius: 7, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'color-mix(in srgb, var(--w-accent) 12%, transparent)',
                  color: 'var(--w-accent)',
                }}>
                  {daily ? <HourglassSplit size={13} /> : <ShieldLockFill size={13} />}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--w-ink-2)', margin: 0, lineHeight: 1.25 }}>
                    {site.domain}
                  </p>
                  {detail && (
                    <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', margin: '2px 0 0', lineHeight: 1.3 }}>
                      {detail}
                    </p>
                  )}
                </div>

                {remaining && (
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 4,
                    fontSize: 10.5, fontWeight: 600,
                    color: remaining === 'Expired' ? 'var(--w-danger)' : 'var(--w-accent)',
                    flexShrink: 0,
                  }}>
                    <ClockFill size={10} />
                    <span>{remaining}</span>
                  </div>
                )}

                {!strictBlocking && (
                  <button
                    type="button"
                    onClick={() => handleRemove(site.domain)}
                    aria-label={`Unblock ${site.domain}`}
                    title={`Unblock ${site.domain}`}
                    style={{
                      flexShrink: 0, width: 22, height: 22,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: 'none', border: 'none', borderRadius: 6,
                      color: 'var(--w-ink-4)', cursor: 'pointer',
                      transition: 'background 0.14s, color 0.14s',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--card-bg)'; e.currentTarget.style.color = 'var(--w-danger)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = 'var(--w-ink-4)'; }}
                  >
                    <XLg size={11} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p style={{ fontSize: 11.5, color: 'var(--w-ink-5)', lineHeight: 1.5, margin: 0 }}>
          No sites blocked yet. Add a domain to start blocking distracting sites.
        </p>
      )}

      {/* ── Add domain ── */}
      {adding ? (
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 10,
          padding: 12, borderRadius: 12,
          background: 'var(--panel-bg)',
          border: '1px solid var(--card-border)',
        }}>
          <Input
            pill
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { closeAdd(); }
              if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && hasInput) handleEnter();
            }}
            placeholder="e.g. twitter.com"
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

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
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
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setAdding(true)}
          style={{ alignSelf: 'flex-start' }}
        >
          <PlusLg size={10} /> Add domain
        </Button>
      )}

      {/* ── Clear all: hidden while strict blocking is on ── */}
      {!strictBlocking && sites.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          <ConfirmButton
            onConfirm={handleClearAll}
            label="Clear all blocked sites"
            danger
            style={{
              fontSize: 10.5, fontWeight: 600,
              background: 'none', border: 'none', padding: 0,
              color: 'var(--w-ink-5)', cursor: 'pointer',
            }}
          >
            <Trash3Fill size={10} />
            <span style={{ marginLeft: 4 }}>Clear all blocked sites</span>
          </ConfirmButton>
        </div>
      )}
    </div>
  );
};

export default BlockedSites;
