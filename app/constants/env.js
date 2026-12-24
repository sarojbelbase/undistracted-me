/**
 * Runtime environment & feature flags.
 *
 * Set VITE_WEBSITE_MODE=true when deploying as a regular website (e.g. Cloudflare Pages).
 * Leave unset (or false) for the Chrome / Firefox extension builds.
 *
 * What works where. Each feature says so itself, in words, for whoever reads it:
 *   Settings page   `elsewhere` in app/components/settings/copy/<tab>.js
 *   Settings row    `elsewhere` on the row in the same file
 *   Widget          `outside` in its config.js, words in app/widgets/catalog/copy.js
 *
 * ┌──────────────────────────────────────────────┬─────────────────┬───────────┐
 * │ Feature                                      │ Website, phones │ Extension │
 * ├──────────────────────────────────────────────┼─────────────────┼───────────┤
 * │ Date, clock and Nepali calendar              │ yes             │ yes       │
 * │ Widgets, except the ones below               │ yes             │ yes       │
 * │ Focus Mode, Note Mode and Look Away          │ yes             │ yes       │
 * │ Photo backgrounds                            │ yes             │ yes       │
 * │ Google and Spotify sign-in                   │ until tab closes│ yes       │
 * │ Unread mail count                            │ until tab closes│ yes       │
 * ├──────────────────────────────────────────────┼─────────────────┼───────────┤
 * │ Sync                                         │ no              │ yes       │
 * │ Notch                                        │ no              │ yes       │
 * │ Notifications                                │ no              │ yes       │
 * │ Blocked sites                                │ no              │ yes       │
 * │ Flows                                        │ no              │ yes       │
 * │ AI access (MCP)                              │ no              │ yes       │
 * │ Profiles, one per Google account             │ no              │ yes       │
 * │ Top sites, Page Watcher                      │ no              │ yes       │
 * │ Saving to Pocket from any page               │ no              │ yes       │
 * │ Controlling media in other tabs              │ no              │ yes       │
 * │ Routines while the page is closed            │ no              │ yes       │
 * └──────────────────────────────────────────────┴─────────────────┴───────────┘
 */

/** The canonical production base URL. */
export const PRODUCTION_BASE_URL = 'https://app.undistracted.me';

/** The backend API base URL (Cloudflare Pages Functions on api.undistracted.me). */
export const API_BASE_URL = 'https://api.undistracted.me';

/** The marketing / landing site base URL. */
export const LANDING_BASE_URL = 'https://undistracted.me';

export const PLATFORMS = {
  EXTENSION: 'extension',
  PHONE: 'phone',
  WEB: 'web'
};

/** Auto-detect current runtime platform */
export const getPlatform = () => {
  if (typeof globalThis.window === 'undefined') return PLATFORMS.WEB; // SSR fallback
  
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (isMobile) return PLATFORMS.PHONE;

  const isForcedWeb = import.meta.env.VITE_WEBSITE_MODE === 'true';
  if (isForcedWeb) return PLATFORMS.WEB;

  const isExtension = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;
  if (isExtension) return PLATFORMS.EXTENSION;
  
  return PLATFORMS.WEB;
};

export const CURRENT_PLATFORM = getPlatform();

// ─── Website-mode alternatives ────────────────────────────────────────────────


