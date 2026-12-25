import './profiles/boot'; // must be first: fences storage and finishes a switch that was cut short
import './themeInit.js'; // before React: sets data-mode & CSS vars before React renders
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { getPlatform, PLATFORMS, API_BASE_URL } from './constants/env';
import { Button } from './components/ui/Button';
import { loadGoogleSans } from './utilities/loadFontCss';
import { initSiteBlocker } from './utilities/siteBlocker';
import { netFetch } from './utilities/online';
import { wakeMcpBridge } from './mcp/wake';

// ── UI font (non-blocking) ─────────────────────────────────────────────────────
// Google Sans comes from Google Fonts. Adding its stylesheet from JS keeps it
// off the render-blocking path: first paint uses the fallback face and swaps.
loadGoogleSans();

// ── Remove the server-rendered fallback (web app only) ───────────────────────
// entries/index.html ships an SSR content block for crawlers/no-JS users. On the
// web app that block is made visible in raw HTML (by scripts/inject-seo.mjs) so
// AI agents can read it; we drop it as soon as JS runs so React mounts cleanly
// with no duplicate content. The extension never unhides it, so this is a no-op
// there.
if (getPlatform() !== PLATFORMS.EXTENSION) {
  document.getElementById('ssr-content')?.remove();
}

// ── Tab title ──────────────────────────────────────────────────────────────────
// The extension replaces the browser's native new-tab page, so its tab title
// reads "New Tab" (matching Chrome/Firefox). The web app keeps the
// "Undistracted Me" title already set in entries/index.html.
if (getPlatform() === PLATFORMS.EXTENSION) {
  document.title = 'New Tab';
}

// ── AI access: a new tab connects to the AI app at once ──────────────────────
wakeMcpBridge();

// ── Auto-hide scrollbars ──────────────────────────────────────────────────────
// Add .is-scrolling to any element while it's scrolling; remove 1s after it stops.
// CSS makes the thumb transparent by default and visible only with that class.
{
  const timers = new WeakMap();
  document.addEventListener('scroll', (e) => {
    const el = e.target;
    if (!(el instanceof Element)) return;
    el.classList.add('is-scrolling');
    if (timers.has(el)) clearTimeout(timers.get(el));
    timers.set(el, setTimeout(() => {
      el.classList.remove('is-scrolling');
      timers.delete(el);
    }, 1000));
  }, { capture: true, passive: true });
}

// ── Cloudflare Web Analytics (web app only) ───────────────────────────────────
// Only the hosted web app (app.undistracted.me) is tracked. The extension's
// CSP blocks third-party scripts anyway, but we skip explicitly so the
// extension build ships no tracker at all and never fires a CSP violation.
// Token comes from VITE_CF_BEACON_TOKEN; skipped when unset (local dev).
if (
  getPlatform() !== PLATFORMS.EXTENSION &&
  import.meta.env.VITE_CF_BEACON_TOKEN
) {
  const beacon = document.createElement('script');
  beacon.defer = true;
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.dataset.cfBeacon = JSON.stringify({
    token: import.meta.env.VITE_CF_BEACON_TOKEN,
  });
  document.head.appendChild(beacon);
}

// ── Count a web-app visit (hosted app only, once per browser session) ─────────
// Increments the /visits KV counter on api.undistracted.me. Strictly gated to
// app.undistracted.me so extension new-tab opens never fire it (and never trip
// the extension CSP). A session cookie dedupes across tabs and refreshes, and
// no identifier is sent: the counter is just a number.
if (location.hostname === 'app.undistracted.me') {
  try {
    if (!document.cookie.includes('um_visited=1')) {
      document.cookie = 'um_visited=1; path=/; samesite=lax';
      netFetch(`${API_BASE_URL}/visits`, { method: 'POST' }).catch(() => {});
    }
  } catch {
    // cookie or fetch blocked: never crash the app
  }
}

// Note: this app runs on Preact: `react`/`react-dom` are aliased to
// `preact/compat` in vite.config.ts. Preact's compat layer renders
// <StrictMode> as a passthrough (no double-invocation of updaters/effects), so
// the wrapper is omitted here to avoid implying a guarantee we don't get.
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <ErrorBoundary fallback={() => (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, background: 'var(--w-page-bg, #141414)', color: 'var(--w-ink-2, #eee)' }}>
      <p style={{ fontWeight: 700, fontSize: 15, margin: 0 }}>Something went wrong</p>
      <Button variant="bare"
        type="button"
        onClick={() => location.reload()}
        style={{ fontSize: 12, fontWeight: 600, padding: '8px 16px', borderRadius: 999, border: '1px solid var(--w-divider, #333)', background: 'var(--w-surface-2, #222)', color: 'inherit', cursor: 'pointer' }}
      >
        Reload
      </Button>
    </div>
  )}>
    <App />
  </ErrorBoundary>,
);

// ── Blocked sites (extension only) ────────────────────────────────────────────
// Adopt blocks made while no page was open (the AI tool) and re-sync the rules.
// The worker cannot do this: the list lives in localStorage. Nothing on screen
// waits for it, so it runs when the page is idle.
const whenIdle = globalThis.requestIdleCallback ?? ((fn) => setTimeout(fn, 1));
whenIdle(() => initSiteBlocker().catch(() => {}));

