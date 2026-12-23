import { useState, useEffect, useMemo, useRef } from 'react';
import { FALLBACK_MESSAGES, loadLookawayMessages } from '../data/lookawayMessagesClient';
import { ORB_PALETTES } from '../constants/orbPalettes';
import { shorthandFromUrl } from '../utilities/index';
import { computeAutoMode } from '../utilities/sunTime';
import { initTelemetry, track, TELEMETRY_EVENTS } from '../utilities/telemetry';
import { getBlockSource } from '../profiles/blocking';
import { getActiveProfileSync } from '../profiles/activeProfile';
import { getActiveProfileStrictFromStorage } from '../profiles/strict';
import { applyProfile, APPLY_SOURCES } from '../profiles/applier';
import { DEFAULT_PROFILE_ID } from '../profiles/defaults';
import { resolveAccentHex } from '../constants/accents';
import { HoldButton } from '../components/ui/HoldButton';

// ─── Module-level: read blocked domain + info once, before React mounts ──────

// The value is later used in `location.href = 'https://' + domain`, so it must
// be a bare hostname: no scheme, path, port, query or fragment. Reject
// anything else to prevent an open redirect via the web-accessible page.
const HOSTNAME_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const readDomain = () => {
  try {
    const raw = new URLSearchParams(globalThis.location.search).get('d') || '';
    return HOSTNAME_RE.test(raw) ? raw.toLowerCase() : '';
  }
  catch { return ''; }
};

const readBlockInfo = (domain) => {
  try {
    const raw = localStorage.getItem('blocked_sites');
    if (!raw) return { remainingMs: 0, totalDurationMs: 0, deadline: 0, infinite: false, notFound: true };
    const sites = JSON.parse(raw);
    if (!Array.isArray(sites)) return { remainingMs: 0, totalDurationMs: 0, deadline: 0, infinite: false, notFound: true };
    for (const s of sites) {
      if (s.domain === domain) {
        if (s.infinite) return { remainingMs: 0, totalDurationMs: 0, deadline: 0, infinite: true, notFound: false };
        // A running timed block wins over a daily limit on the same site.
        const remainingMs = Math.max(0, (s.blockedUntil ?? 0) - Date.now());
        if (!remainingMs && s.dailyLimitMinutes > 0) {
          return { remainingMs: 0, totalDurationMs: 0, deadline: 0, infinite: false, notFound: false, daily: true, dailyAnchor: s.dailyAnchor ?? null };
        }
        return {
          remainingMs,
          totalDurationMs: s.totalDurationMs || remainingMs,
          // Wall-clock deadline: the countdown is derived from this on every
          // tick instead of decrementing, so a throttled/backgrounded tab still
          // shows (and expires) the true remaining time.
          deadline: s.blockedUntil,
          infinite: false,
          notFound: false,
        };
      }
    }
  } catch { /* ignore */ }
  return { remainingMs: 0, totalDurationMs: 0, deadline: 0, infinite: false, notFound: true };
};

const BLOCKED_DOMAIN = readDomain();
const BLOCK_INFO = readBlockInfo(BLOCKED_DOMAIN);

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Format milliseconds → MM:SS or HH:MM:SS */
const fmtTime = (ms) => {
  if (ms <= 0) return '00:00';
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const ss = s % 60;
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  if (h > 0) return pad(h) + ':' + pad(mm) + ':' + pad(ss);
  return pad(mm) + ':' + pad(ss);
};

// ─── Read settings from localStorage (no Zustand dependency) ──────────────────

const readSettings = () => {
  try {
    const raw = localStorage.getItem('undistracted_settings');
    if (!raw) return { mode: 'light', accent: 'Blueberry' };
    const parsed = JSON.parse(raw);
    const state = parsed.state || parsed;
    return {
      mode: state.mode || 'light',
      accent: state.accent || 'Blueberry',
    };
  } catch {
    return { mode: 'light', accent: 'Blueberry' };
  }
};

/** Resolve 'auto' mode using sun-time math: same logic as themeInit + applyTheme. */
const resolveMode = (mode) => {
  if (mode === 'auto') return computeAutoMode();
  return mode === 'dark' ? 'dark' : 'light';
};

// ─── Theme colour tokens ─────────────────────────────────────────────────────

const getThemeTokens = (isDark, orbRgb) => ({
  bg: isDark ? '#060608' : '#f5f5f7',
  titleColor: isDark ? '#ffffff' : '#0a0a0c',
  msgColor: isDark ? 'rgba(255,255,255,0.36)' : 'rgba(0,0,0,0.38)',
  timerColor: isDark ? `rgba(${orbRgb},0.7)` : `rgba(${orbRgb},0.8)`,
  orbOpacity1: isDark ? 0.38 : 0.28,
  orbOpacity2: isDark ? 0.22 : 0.16,
  orbOpacity3: isDark ? 0.16 : 0.1,
  vignetteStart: isDark ? 'rgba(4,4,6,0.65)' : 'rgba(245,245,247,0.55)',
  vignetteEnd: isDark ? 'rgba(2,2,4,0.92)' : 'rgba(240,240,242,0.90)',
});

/** Check localStorage: is the current domain still blocked as infinite? */
const isNowInfinite = (blockedDomain) => {
  try {
    const raw = localStorage.getItem('blocked_sites');
    if (!raw) return false;
    const sites = JSON.parse(raw);
    if (!Array.isArray(sites)) return false;
    return sites.some(s => s.domain === blockedDomain && s.infinite);
  } catch { return false; }
};

/** Drop the ended block from localStorage, keeping the site's daily limit if it has one. */
const removeBlockedEntry = (blockedDomain) => {
  try {
    const raw = localStorage.getItem('blocked_sites');
    if (!raw) return;
    const sites = JSON.parse(raw);
    if (!Array.isArray(sites)) return;
    const kept = sites.flatMap((s) => {
      if (s.domain !== blockedDomain) return [s];
      const { domain, dailyLimitMinutes, dailyAnchor } = s;
      return dailyLimitMinutes > 0 ? [{ domain, dailyLimitMinutes, dailyAnchor }] : [];
    });
    localStorage.setItem('blocked_sites', JSON.stringify(kept));
  } catch { /* ignore */ }
};

// ─── Component ────────────────────────────────────────────────────────────────

/** Crypto-secure random integer in [0, max): replaces Math.random() for picks. */
const randomInt = (max) => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
};

const BlockedPage = () => {
  const settings = readSettings();
  const isDark = resolveMode(settings.mode) === 'dark';
  const accentHex = resolveAccentHex(settings.accent, isDark);
  const blockedDomain = BLOCKED_DOMAIN;
  const {
    remainingMs: initialRemaining,
    notFound,
    daily: initialDaily,
    dailyAnchor: initialDailyAnchor,
  } = BLOCK_INFO;
  // State, because a block that is only in the mirror resolves after mount.
  const [{ totalDurationMs, deadline, infinite }, setTiming] = useState(BLOCK_INFO);

  // Minimal `--w-*` tokens for the shared HoldButton primitive (the blocked page
  // does not import _tokens.scss / themeInit). Mirrors the app's light/dark
  // ink and surface values and the user's resolved accent.
  const holdTokens = isDark
    ? {
        '--w-ink-1': '#ffffff',
        '--w-ink-2': '#e8e8ec',
        '--w-surface': '#141417',
        '--w-divider': 'rgba(255,255,255,0.18)',
        '--w-accent': accentHex,
        '--w-accent-fg': '#0a0a0c',
      }
    : {
        '--w-ink-1': '#0a0a0c',
        '--w-ink-2': '#3d3d3d',
        '--w-surface': '#ffffff',
        '--w-divider': 'rgba(0,0,0,0.14)',
        '--w-accent': accentHex,
        '--w-accent-fg': '#ffffff',
      };

  // ── Telemetry: count one block-page impression per visit ───────────────────
  useEffect(() => {
    initTelemetry({ appOpened: false });
    track(TELEMETRY_EVENTS.BLOCK_PAGE_SHOWN);
  }, []);

  // ── Pick a random orb palette for visual variety (matching LookAway) ───
  const orbRgb = useMemo(
    () => ORB_PALETTES[randomInt(ORB_PALETTES.length)].rgb,
    [],
  );

  // ── Pick a random message (stable for the session) ─────────────────────
  const [msg, setMsg] = useState(() => FALLBACK_MESSAGES[randomInt(FALLBACK_MESSAGES.length)]);
  // Swap in a message from the full API catalog once it loads (offline keeps the fallback).
  useEffect(() => {
    let mounted = true;
    loadLookawayMessages().then((msgs) => {
      if (mounted) setMsg(msgs[randomInt(msgs.length)]);
    });
    return () => { mounted = false; };
  }, []);

  // ── Countdown state ────────────────────────────────────────────────────
  const [remainingMs, setRemainingMs] = useState(() => initialRemaining);
  const [redirecting, setRedirecting] = useState(false);

  // ── Profile block state ────────────────────────────────────────────────
  // The synchronous read only sees manual localStorage blocks. Profile blocks
  // are DNR rules mirrored to chrome.storage.local, so `getBlockSource` (async)
  // is the source of truth. Seed from the manual read so a manual timed block
  // counts down immediately; profile and not-found states resolve in an effect.
  const [blockSource, setBlockSource] = useState(() =>
    notFound ? 'resolving' : 'manual',
  );
  const [profileName, setProfileName] = useState(null);
  const [profileColor, setProfileColor] = useState(null);
  const [switching, setSwitching] = useState(false);
  const switchingRef = useRef(false);
  const [activeStrict, setActiveStrict] = useState(false);

  // ── Daily-limit state ───────────────────────────────────────────────────
  // Seeded from the synchronous localStorage read so a daily block does not
  // briefly fall into the timed-block path (whose "reached zero" effect would
  // otherwise remove the entry and redirect in a loop). The async getBlockSource
  // resolution refines `dailyUntil` with the SW's authoritative rolling-window
  // reset time.
  const [daily, setDaily] = useState(() => initialDaily === true);
  const [dailyUntil, setDailyUntil] = useState(() =>
    typeof initialDailyAnchor === 'number' ? initialDailyAnchor + 24 * 60 * 60 * 1000 : null,
  );
  const [dailyRemaining, setDailyRemaining] = useState(0);

  // Resolve the true block source (profile first, then manual, else none).
  useEffect(() => {
    let mounted = true;
    getBlockSource(blockedDomain)
      .then((res) => {
        if (!mounted) return;
        if (res.source === 'profile') {
          const profile = getActiveProfileSync();
          setProfileName(profile.name);
          setProfileColor(resolveAccentHex(profile.color, isDark));
          setBlockSource('profile');
        } else {
          // A block made while no page was open (the AI tool) is not in
          // localStorage yet: take its end from the mirror (null = forever).
          if (notFound && res.source === 'manual' && !res.daily) {
            const left = res.until ? Math.max(0, res.until - Date.now()) : 0;
            setTiming({ totalDurationMs: left, deadline: res.until ?? 0, infinite: !res.until });
            setRemainingMs(left);
          }
          setBlockSource(res.source === 'manual' ? 'manual' : 'none');
          setDaily(res.daily === true);
          if (typeof res.until === 'number') setDailyUntil(res.until);
        }
      })
      .catch(() => {
        if (mounted) setBlockSource(notFound ? 'none' : 'manual');
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockedDomain]);

  // Strict mode: the blocked page is a separate entry with no profiles store,
  // so read the strict flag from the chrome.storage.local mirrors. When strict
  // is on the "hold to switch" control is hidden (switching is refused anyway).
  useEffect(() => {
    let mounted = true;
    getActiveProfileStrictFromStorage().then((v) => {
      if (mounted) setActiveStrict(v);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Countdown tick: only for a timed manual block. Profile blocks have no end
  // time (until the profile switches) and not-found sites redirect separately.
  // Daily-limit blocks use their own reset countdown (see below), not this tick.
  const tick = blockSource === 'manual' && !infinite && !daily;

  // "Hold to switch": after a full hold, switch to the Default profile (which
  // blocks nothing) then redirect. The service worker clears the profile DNR
  // rule asynchronously, so wait a beat after the switch resolves before
  // navigating to avoid being instantly re-blocked. Guard against double-trigger.
  const handleHoldToSwitch = async () => {
    if (switchingRef.current) return;
    switchingRef.current = true;
    setSwitching(true);
    const result = applyProfile(DEFAULT_PROFILE_ID, { source: APPLY_SOURCES.MANUAL });
    if (!result.ok) {
      switchingRef.current = false;
      setSwitching(false);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    if (blockedDomain) {
      globalThis.location.href = 'https://' + blockedDomain;
    } else {
      globalThis.location.reload();
    }
  };

  // Stable 1s interval: recompute the countdown from the stored wall-clock
  // deadline rather than decrementing. A hidden/backgrounded tab is throttled
  // to ~1 tick/minute, so a decrementing counter would fall behind real time
  // and delay the redirect. Recomputing also makes focus/visibility jumps
  // instant. (`remainingMs` is deliberately NOT in the dep array.)
  useEffect(() => {
    if (!tick || redirecting || !deadline) return;
    const recompute = () => setRemainingMs(Math.max(0, deadline - Date.now()));
    recompute();
    const iv = setInterval(recompute, 1000);
    document.addEventListener('visibilitychange', recompute);
    globalThis.addEventListener('focus', recompute);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', recompute);
      globalThis.removeEventListener('focus', recompute);
    };
  }, [tick, redirecting, deadline]);

  // Daily limit: recompute the reset countdown from the rolling-window end.
  // Same wall-clock recompute strategy as the timed countdown (throttle-safe).
  useEffect(() => {
    if (!daily || !dailyUntil) return;
    const recompute = () => setDailyRemaining(Math.max(0, dailyUntil - Date.now()));
    recompute();
    const iv = setInterval(recompute, 1000);
    document.addEventListener('visibilitychange', recompute);
    globalThis.addEventListener('focus', recompute);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', recompute);
      globalThis.removeEventListener('focus', recompute);
    };
  }, [daily, dailyUntil]);

  // Reached zero → remove the block entry, show "Redirecting now…", then navigate.
  useEffect(() => {
    if (!tick || redirecting || remainingMs > 0) return;
    if (isNowInfinite(blockedDomain)) return;

    removeBlockedEntry(blockedDomain);

    // Show "Redirecting now..." for 5 seconds, then navigate
    setRedirecting(true);
    const t = setTimeout(() => {
      if (blockedDomain) {
        globalThis.location.href = 'https://' + blockedDomain;
      } else {
        globalThis.location.reload();
      }
    }, 5000);
    return () => clearTimeout(t);
  }, [tick, redirecting, remainingMs, blockedDomain]);

  // ── Auto-redirect when the site is not blocked (resolved source none) ──
  useEffect(() => {
    if (blockSource !== 'none' || !blockedDomain) return;
    setRedirecting(true);
    const t = setTimeout(() => {
      globalThis.location.href = 'https://' + blockedDomain;
    }, 5000);
    return () => clearTimeout(t);
  }, [blockSource, blockedDomain]);

  // ── Computed values ────────────────────────────────────────────────────
  // Progress of total block duration (0→1), not just time since page load
  const elapsed = totalDurationMs > 0 ? 1 - remainingMs / totalDurationMs : 1;
  const progress = Math.min(1, Math.max(0, elapsed));

  const isProfileBlock = blockSource === 'profile';
  const effectiveNotFound = blockSource === 'none';

  // Hero copy: daily-limit blocks get a dedicated message instead of the
  // random motivational fallback (which reads as a generic timed block).
  const heroTitle = daily ? 'Daily limit reached'
    : effectiveNotFound ? 'All clear'
    : msg.title;
  const heroSub = daily ? 'You used your daily allowance for this site. It resets soon.'
    : effectiveNotFound ? 'This site was unblocked. You can visit it now.'
    : msg.subtitle;

  const {
    bg, titleColor, msgColor, timerColor,
    orbOpacity1, orbOpacity2, orbOpacity3,
    vignetteStart, vignetteEnd,
  } = getThemeTokens(isDark, orbRgb);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: bg,
        overflow: 'hidden',
        ...holdTokens,
      }}
    >
      {/* ── Orb field ────────────────────────────────────────────────────── */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          animation: 'lookaway-orb-spin 48s linear infinite',
          pointerEvents: 'none',
          transformOrigin: '50% 50%',
        }}
      >
        {/* Primary orb: center bloom */}
        <div style={{
          position: 'absolute',
          width: '70vmin',
          height: '70vmin',
          top: 'calc(50vh - 35vmin)',
          left: 'calc(50vw - 35vmin)',
          borderRadius: '50%',
          background: `radial-gradient(circle at 50% 50%, rgba(${orbRgb},${orbOpacity1}) 0%, rgba(${orbRgb},0.08) 50%, transparent 72%)`,
          filter: 'blur(52px)',
          animation: 'lookaway-bloom 8s ease-in-out infinite',
        }} />
        {/* Secondary orb: top-right */}
        <div style={{
          position: 'absolute',
          width: '50vmin',
          height: '50vmin',
          top: 'calc(10vh - 5vmin)',
          right: 'calc(8vw - 5vmin)',
          borderRadius: '50%',
          background: `radial-gradient(circle at 50% 50%, rgba(${orbRgb},${orbOpacity2}) 0%, transparent 65%)`,
          filter: 'blur(64px)',
        }} />
        {/* Tertiary orb: bottom-left counter-rotation */}
        <div style={{
          position: 'absolute',
          width: '44vmin',
          height: '44vmin',
          bottom: 'calc(8vh - 5vmin)',
          left: 'calc(6vw - 5vmin)',
          borderRadius: '50%',
          background: `radial-gradient(circle at 50% 50%, rgba(${orbRgb},${orbOpacity3}) 0%, transparent 62%)`,
          filter: 'blur(80px)',
          animation: 'lookaway-orb-counter 32s linear infinite',
          transformOrigin: '50% 50%',
        }} />
      </div>

      {/* ── Vignette ─────────────────────────────────────────────────────── */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(ellipse 85% 80% at 50% 50%, transparent 28%, ${vignetteStart} 65%, ${vignetteEnd} 100%)`,
          pointerEvents: 'none',
        }}
      />

      {/* ── Center content ───────────────────────────────────────────────── */}
      <div className="blocked-center">
        {/* Domain label: clean, visible, shorthandFromUrl handles capitalization */}
        <p className="blocked-domain-label">
          <span style={{ color: isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.55)' }}>
            {shorthandFromUrl('https://' + blockedDomain)}
          </span>
          <span style={{ color: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)' }}>
            {effectiveNotFound ? ' is no longer blocked' : ' is blocked for now'}
          </span>
        </p>

        {/* Hero message: the focal point */}
        <h1 className="blocked-hero" style={{ color: titleColor }}>
          {heroTitle}
        </h1>

        {/* Supporting message: the depth */}
        <p className="blocked-sub" style={{ color: msgColor }}>
          {heroSub}
        </p>

        {/* Profile block: name + colour dot + "until you switch profiles" + hold to switch */}
        {isProfileBlock && (
          <div className="blocked-profile">
            <div className="blocked-profile__meta">
              <span
                className="blocked-profile__dot"
                style={{ backgroundColor: profileColor }}
                aria-hidden="true"
              />
              <span className="blocked-profile__name">{profileName}</span>
            </div>
            {activeStrict ? (
              <p className="blocked-profile__until">Strict mode is on</p>
            ) : (
              <>
                <p className="blocked-profile__until">until you switch profiles</p>
                {switching ? (
                  <div className="blocked-redirecting" style={{ color: timerColor }}>
                    Switching
                  </div>
                ) : (
                  <HoldButton
                    holdMs={3000}
                    label="Hold to switch to the Default profile"
                    onComplete={handleHoldToSwitch}
                  >
                    Hold to switch
                  </HoldButton>
                )}
              </>
            )}
          </div>
        )}

        {/* Daily limit: reset countdown (rolling 24h window) */}
        {daily && (
          <div className="blocked-timer" style={{ color: timerColor }}>
            {fmtTime(dailyRemaining)}
          </div>
        )}

        {/* Timer and progress: only for timed blocks, hidden for infinite / not-found */}
        {tick && (
          <>
            {redirecting ? (
              <div className="blocked-redirecting" style={{ color: timerColor }}>
                Redirecting now
              </div>
            ) : (
              <div className="blocked-timer" style={{ color: timerColor }}>
                {fmtTime(remainingMs)}
              </div>
            )}

            {!redirecting && (
              <div className="blocked-progress-track">
                <div
                  className="blocked-progress-fill"
                  style={{
                    width: Math.round(progress * 100) + '%',
                    background: `rgba(${orbRgb},0.6)`,
                  }}
                />
              </div>
            )}
          </>
        )}

        {/* Redirecting message for unblocked sites (resolved source none) */}
        {effectiveNotFound && (
          <div className="blocked-redirecting" style={{ color: timerColor }}>
            Redirecting now
          </div>
        )}
      </div>
    </div>
  );
};

export default BlockedPage;
