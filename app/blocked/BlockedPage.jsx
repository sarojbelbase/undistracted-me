import { useState, useEffect, useMemo } from 'react';
import { FALLBACK_MESSAGES, loadLookawayMessages } from '../data/lookawayMessagesClient';
import { ORB_PALETTES } from '../constants/orbPalettes';
import { shorthandFromUrl } from '../utilities/index';
import { computeAutoMode } from '../utilities/sunTime';
import { initTelemetry, track, TELEMETRY_EVENTS } from '../utilities/telemetry';
import { getBlockSource } from '../utilities/dailyLimits';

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
    if (!raw) return { mode: 'light' };
    const parsed = JSON.parse(raw);
    const state = parsed.state || parsed;
    return { mode: state.mode || 'light' };
  } catch {
    return { mode: 'light' };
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
  const blockedDomain = BLOCKED_DOMAIN;
  const {
    remainingMs: initialRemaining,
    notFound,
    daily: initialDaily,
    dailyAnchor: initialDailyAnchor,
  } = BLOCK_INFO;
  // State, because a block that is only in the mirror resolves after mount.
  const [{ totalDurationMs, deadline, infinite }, setTiming] = useState(BLOCK_INFO);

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

  // ── Block state ────────────────────────────────────────────────────────
  // The synchronous read only sees this page's own list. A block made while no
  // page was open is only in the mirror, so `getBlockSource` has the last word.
  const [blockSource, setBlockSource] = useState(() =>
    notFound ? 'resolving' : 'manual',
  );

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

  // Resolve the true block source (the list, a daily limit, else none).
  useEffect(() => {
    let mounted = true;
    getBlockSource(blockedDomain)
      .then((res) => {
        if (!mounted) return;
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
      })
      .catch(() => {
        if (mounted) setBlockSource(notFound ? 'none' : 'manual');
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockedDomain]);

  // Countdown tick: only for a timed manual block. Not-found sites redirect
  // separately.
  // Daily-limit blocks use their own reset countdown (see below), not this tick.
  const tick = blockSource === 'manual' && !infinite && !daily;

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

  // Reached zero → remove the block entry and show "Redirecting now".
  useEffect(() => {
    if (!tick || redirecting || remainingMs > 0) return;
    if (isNowInfinite(blockedDomain)) return;

    removeBlockedEntry(blockedDomain);
    setRedirecting(true);
  }, [tick, redirecting, remainingMs, blockedDomain]);

  // ── Auto-redirect when the site is not blocked (resolved source none) ──
  useEffect(() => {
    if (blockSource === 'none' && blockedDomain) setRedirecting(true);
  }, [blockSource, blockedDomain]);

  // Show it for 5 seconds, then navigate. An effect of its own: next to the
  // checks above, the re-run that follows setRedirecting cancelled the timer.
  useEffect(() => {
    if (!redirecting) return;
    const t = setTimeout(() => {
      if (blockedDomain) {
        globalThis.location.href = 'https://' + blockedDomain;
      } else {
        globalThis.location.reload();
      }
    }, 5000);
    return () => clearTimeout(t);
  }, [redirecting, blockedDomain]);

  // ── Computed values ────────────────────────────────────────────────────
  // Progress of total block duration (0→1), not just time since page load
  const elapsed = totalDurationMs > 0 ? 1 - remainingMs / totalDurationMs : 1;
  const progress = Math.min(1, Math.max(0, elapsed));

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
