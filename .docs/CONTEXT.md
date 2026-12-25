# Undistracted Me: Context

## Overview
React 19 browser extension (Chrome + Firefox, Manifest V3) replacing the new tab page. Two modes:
1. **Focus Mode** (`showWidgets=false`): Cinematic fullscreen view: Unsplash/orb/custom background with text-behind-image clock, ambient context panels (Pomodoro, Events, Stocks, Spotify, Weather, World Clocks)
2. **Dashboard** (`showWidgets=true`): Themed bg via `--w-page-bg`, draggable widget grid
3. **LookAway**: Eye-break fullscreen overlay, triggered by scheduled `chrome.alarm`, shown over whichever mode is active

## Tech Stack
- **React 19**, **Vite v8**, **@crxjs/vite-plugin**
- **Tailwind CSS v4**: `@import "tailwindcss"` in App.css (NOT `@tailwind base/components/utilities`)
- **Zustand** + `persist` middleware: global settings & widget instances stores
- **react-grid-layout**: `Responsive` + `useContainerWidth()` (NOT WidthProvider: Vite CJS incompatibility)
- **react-bootstrap-icons**: default icon library; use fill variants (e.g. `GearFill`, `ClockFill`)
- **Custom SVG icons**: stored in `app/assets/svg/` as named `.jsx` exports (e.g. `SearchIcon`, `RainNoiseIcon`). Use stroke-based SVGs here when bootstrap-icons fill style doesn't fit. Props: `size`, `color`.
- **dayjs** + timezone plugin (Asia/Kathmandu)

## State Management (Zustand)

### `useSettingsStore` (`app/store/useSettingsStore.js`)
Persistence key: `undistracted_settings`
Fields: `language`, `accent`, `mode` (`'light'|'dark'|'auto'`), `defaultView`, `dateFormat`, `clockFormat` (`'24h'|'12h'`), `lookAwayEnabled`, `lookAwayInterval` (default 20 min), `lookAwayNotify`, `canvasBg` (`{ type: 'solid'|'orb'|'default'|'photo'|'custom', url, photoId?, thumb?, orbId? }`), `focusBg` (the same for Focus Mode, or `type: 'same'` to follow the widgets, which is how it starts), `cardStyle` (`'paper'|'glass'|'retro'|'solid'`), `palette` (Solid, default `nord`), `modePrefs` (`{ light: { cardStyle }, dark: { cardStyle } }`), `focusSearchBar` (bool, default true), `focusTasks` (bool, default true), `focusSearchTopSites`, `focusSearchWeb`
Actions: `setLanguage`, `setAccent`, `setMode`, `setDefaultView`, `setDateFormat`, `setClockFormat`, `setLookAwayEnabled`, `setLookAwayInterval`, `setLookAwayNotify`, `setCanvasBg`, `setCardStyle`, `setFocusSearchBar`, `setFocusTasks`, `setFocusSearchTopSites`, `setFocusSearchWeb`
- `setAccent` / `setMode` call `applyTheme()` immediately (skipped when `mode='auto'`: `useAutoTheme` applies theme after mount)
- `onRehydrateStorage` re-applies theme CSS vars after hydration (prevents FOUC)
- First-run migration: reads legacy per-key localStorage entries if `undistracted_settings` absent
- **`mode='auto'`**: resolved to light/dark by `useAutoTheme` using sunrise/sunset; falls back to OS `prefers-color-scheme` when location is unavailable
- **Constraint**: `'Default'` accent is incompatible with `'dark'` or `'auto'` mode: auto-switches to Blueberry

### `useWidgetInstancesStore` (`app/store/useWidgetInstancesStore.js`)
Persistence key: `widget_instances`
Fields: `instances: [{ id, type }]`, `widgetSettings: { [widgetId]: {...} }` (per-widget settings map, migrated from legacy `widgetSettings_*` localStorage keys on first hydration)
Actions: `addInstance`, `removeInstance`, `restoreInstances`, `updateWidgetSetting(widgetId, key, value)`
- `updateWidgetSetting` writes to Zustand and mirrors to legacy `widgetSettings_${widgetId}` localStorage key (Playwright test compat)
- Falls back to `widget_enabled_ids` legacy key, then WIDGET_REGISTRY defaults

### `useLocationStore` (`app/store/useLocationStore.js`)
Persistence key: `location_state`
Fields: `lat`, `lon`, `city`, `timezone`, `source` (`'browser'|'ip'|'default'|null`), `sunrise`, `sunset`, `isDay`, `status` (`'idle'|'loading'|'ready'|'error'`), `lastUpdated`
Actions: `refresh` (full 3-tier pipeline), `refreshSunTimes` (no-network sun recalculation)
- Resolution pipeline: `navigator.geolocation` → IP (free.freeipapi.com / ipapi.co) → Kathmandu hardcoded
- Reverse-geocodes city name via **Nominatim** (`nominatim.openstreetmap.org`)
- VPN detection: if IP coords shift >100 km from previous, dispatches `location_changed` window event
- `source='browser'` TTL: 6 h; `source='ip'` TTL: 30 min; managed by `useLocation` hook in `app/hooks/useLocation.js`

### `useGoogleAccountStore` (`app/store/useGoogleAccountStore.js`)
Not persisted: in-memory only.
Fields: `connected`, `profile` (`{ name, email, picture }|null`), `connecting`, `disconnecting`, `error`, `initialized`
Actions: `init` (silent token check on mount), `connect` (interactive OAuth UI), `disconnect` (signs out from Calendar + Contacts + Tasks)
- Dispatches `google_account_changed` window event on connect/disconnect so hooks can react without prop-drilling
- `USER_DISCONNECTED_KEY` (`localStorage`) prevents auto-reconnect after explicit user sign-out

### `useUIStore` (`app/store/useUIStore.js`)
Not persisted: in-memory only.
Fields: `accountsDialogOpen`
Actions: `openAccountsDialog`, `closeAccountsDialog`
- Allows any nested component to open the Accounts dialog without prop-drilling

## Theme System (`app/theme.js`)
- `ACCENT_COLORS`: 13 colors ordered by spectrum: Matte Black, Strawberry, Rose, Orange, Banana, Lime, Emerald, Mint, Cyan, Blueberry, Indigo, Grape, Cocoa
- `LIGHT_TOKENS` / `DARK_TOKENS`: full CSS var maps applied to `:root` via `applyTheme(accent, mode)`
- CSS vars set: `--w-accent`, `--w-accent-fg`, `--w-accent-rgb`, `--w-ink-1..6`, `--w-surface`, `--w-surface-2`, `--w-border`, `--w-page-bg`
- `data-mode` attribute on `<html>` drives `[data-mode="dark"]` overrides in `App.css`
- **Constraint**: `"Default"` accent is incompatible with dark mode. Switching to dark auto-selects Blueberry.
- `applyTheme` called on import (before React mounts) to prevent FOUC

## Design System (`App.css`)
- Tokens: `--w-ink-1` (#111827) → `--w-ink-6` (#d1d5db) for light; inverted for dark
- Classes: `w-display`, `w-heading`, `w-title-soft/bold`, `w-sub-soft/bold`, `w-period`, `w-body`, `w-caption`, `w-label`, `w-muted`, `w-dot`/`w-dot-active`
- `w-title-bold` and `w-sub-bold` use `var(--w-accent)` for accent-tinted text
- Keyboard accessibility: global `button:focus-visible` ring using `var(--w-accent)`
- Dark mode overrides: `[data-mode="dark"]` selectors patch hardcoded Tailwind classes
- Drag CSS (arrange mode): no handle, the whole card drags with `cursor: move`; grips `.um-resize-handle` on edges and corners. Opacity or a filter goes on the card or inside it, never around it, or its glass turns flat

## Key Files
```
app/
  App.jsx             : root, mode toggle, LookAway scheduler, settings overlay
  App.css             : design tokens, typography classes, grid overrides, dark mode patches
  theme.js            : ACCENT_COLORS, applyTheme(), useTheme()
  bg.js               : background service worker: event reminders, Pomodoro done
                         notification, LookAway chrome.alarm (UM_LOOKAWAY)
                         SW messages: POMODORO_DONE, EVENTS_UPDATED, COUNTDOWN_DONE,
                         LOOKAWAY_SYNC, LOOKAWAY_FIRE, MEDIA_SESSION_UPDATE,
                         MEDIA_SESSION_CLEAR, GET_CHROME_MEDIA, CHROME_MEDIA_ACTION
                         chromeSessions: in-memory map of up to 3 browser media sessions
  store/
    useSettingsStore.js       : Zustand persist: all app settings incl. LookAway fields
    useWidgetInstancesStore.js: Zustand persist: active widget instances
    useLocationStore.js       : Zustand persist: centralized coords + sun times + city
    useGoogleAccountStore.js  : in-memory: Google OAuth connected/profile state; connect/disconnect actions
    useUIStore.js             : in-memory: accountsDialogOpen (avoids prop-drilling into Accounts dialog)
  hooks/
    useLocation.js      : called once in App root; drives useLocationStore lifecycle (TTL, VPN re-check, sun tick)
    useEvents.js        : canonical: useEvents, useGoogleCalendar, useGoogleProfile, formatEventTime
    useAutoTheme.js     : reads useLocationStore; drives light/dark via sunrise/sunset
    useArrangeMode.js   : widget arrange/edit mode state
    useSettingsPanel.js : settings overlay open/close
    useCanvasBg.js      : the painted backgrounds: plain mesh and orb colors
    useAgeLabel.js      : age string formatting helper
    useFocusMode.js     : Focus Mode toggle + keyboard shortcut (Alt+Shift+F)
  utilities/
    index.js          : convertEnglishToNepali, getTimeZoneAwareDayJsInstance
    photos.js         : the list of photos to pick from
    wallpaper.js      : which background each mode shows, wallpaperFile.js: gets the file (see Backgrounds below)
    googleAuth.js     : Unified Google OAuth2: single "Web application" client + PKCE
                         via launchWebAuthFlow (all browsers) or popup (web), server-side exchange
    googleCalendar.js : Google Calendar OAuth integration + event cache
    googleContacts.js : Google People API: contacts birthdays/anniversaries, pagination,
                         chrome.storage.local cache, manual birthdays localStorage
    googleTasks.js    : Google Tasks API v1 wrapper: fetchGoogleTaskLists, fetchGoogleTasks,
                         createTask, updateTask, deleteTask: all with auto-retry on 401/403
    sharedClock.js    : leader-election shared clock tick (Web Locks API + BroadcastChannel
                         "um:clock"); one tab holds lock and broadcasts second-aligned ticks
                         to all others; falls back to per-tab aligned interval;
                         API: `onClockTick(fn) → unsubscribeFn`: used by zones + clock widget
    chrome.js         : Chrome extension API helpers
    telemetry.js      : PostHog anonymous usage tracking (gated on VITE_POSTHOG_KEY;
                          tracks app_opened, widget_added/removed/duplicated (with source),
                          quick_tour_* and widget_rendered/settings_opened; see "Analytics and attribution")
    media.js          : media session content script (injected into SoundCloud pages) +
                         SW utility; detects playback via navigator.mediaSession + audio/video fallback
  pen/                : the pen lines of the Paper style (pen.js draws, PenOutline.jsx is one card)
  components/
    FocusMode/
      index.jsx       : Cinematic focus mode root (see Focus Mode section below)
      config.js       : ZONES: single source of truth for all zone/item enable flags + order
      theme.jsx       : Focus Mode design tokens (FM_CARD_SURFACE, FM_FLOAT_SURFACE, FM_INK_1..4,
                         FM_SURFACE, FM_BORDER) + AnimatedCard, getPhotoTokens, getFMCardVars
      hooks.js        : useFocusWeather, useFocusStocks (re-export of widgets/stock/useStocks),
                         useCenterOnDark, useFocusSpotify, useChromeMedia, useFocusTasks,
                         useWakeLock, useCenterOnDark (returns { clock, search, greet }),
                         useFocusTimezones + search utilities (fetchSuggestions, suggestUrl,
                         getHistory, pushHistory)
      Settings.jsx    : wrapper that lazy-loads dialog/Settings.jsx
      zones/
        TopZone.jsx   : NavBar (canvas/fullscreen/settings buttons) + InfoStrip
                         (weatherIcon + weatherTemp + date + year)
        CenterZone.jsx: Clock (digit roller odometer) + SearchBar pill (if focusSearchBar)
        LeftZone.jsx  : Glass panel cards: Pomodoro, Event, Occasion, Stock, Spotify
        RightZone.jsx : World clocks ambient panel
        BottomZone.jsx: Greeting text
        BottomRightZone.jsx: Google Tasks collapsible pill (if focusTasks, bottom-right)
      panels/
        Clock.jsx     : Digit roller clock (odometer animation)
        Greetings.jsx : Greeting text
        Event.jsx, Pomodoro.jsx, Occasion.jsx, Stock.jsx, Spotify.jsx, Tasks.jsx, SearchBar.jsx
      dialog/
        Settings.jsx  : Glass settings panel: dateFormat, clockFormat, focusSearchBar toggle,
                         focusTasks toggle, "Backgrounds" button
        SearchBar.jsx : Full-screen search dialog: web autocomplete (Google/DDG), top sites, search history (fm_search_history, max 12)
        Tasks.jsx     : Google Tasks account dialog
        shared.jsx    : shared dialog primitives
    LookAway/
      index.jsx       : Fullscreen eye-break overlay: 70+ messages, 7 orb color palettes,
                         ring progress timer, dismiss / snooze
      hooks.js        : useLookAwayScheduler: syncs chrome.alarm via SW LOOKAWAY_SYNC
                         message; falls back to setInterval in dev; stale-break detection
    Settings.jsx      : Dashboard global settings overlay, tabs grouped by purpose
                         (settings/settingsTabs.js):
                         New tab: General, Appearance, Widgets, Focus Mode.
                         While browsing: Blocked sites, Notch, Notifications.
                         Automation: Routines, Flows, AI access.
                         Profiles: one per Google account.
                         Accounts & data: Google and Spotify accounts, sync status
                         and earlier versions, Backup & Restore (Export/Import
                         .json), Reset (ConfirmButton with 4s hold).
                         About & privacy.
                         Words: settings/copy/<tab>.js exports { tab, rows, text },
                         rows keyed by each row's data-setting anchor. Routines and
                         Flows keep their own copy.js, a widget's panel
                         app/widgets/<name>/copy.js and the Widget place
                         app/widgets/catalog/copy.js. Voice rules are tested in
                         tests/unit/settings/copy.test.js.
                         Website and phones: `tab.elsewhere` { title, text, locked? }
                         puts a NeedsExtension box above the page, and `locked` makes
                         the page inert. A row's own `elsewhere` takes the place of
                         its hint. Tested in tests/unit/settings/worksWhere.test.jsx.
                         Search (settings/SettingsSearch.jsx, searchIndex.js, built
                         from the copy rows): "/" or
                         Cmd/Ctrl+F, arrows, Enter jumps to the row (revealSetting.js).
  ui/                 : shared UI components (see app/components/ui/ section below)
  widgets/
    WidgetGrid.jsx    : Responsive grid, per-breakpoint layout persistence
    BaseWidget.jsx    : forwardRef card, GearWide settings popover, cardStyle prop
    BaseSettingsModal.jsx: role="dialog", aria-modal, shared settings modal shell
    useWidgetSettings.js: backed by Zustand `useWidgetInstancesStore.widgetSettings`;
                           mirrored to `widgetSettings_${id}` localStorage for legacy compat
    useEvents.js      : @deprecated re-export stub; canonical path is app/hooks/useEvents.js
    WidgetCatalog.jsx : widget picker drawer with categories (import/export/reset live in Settings, Accounts & data)
    settingsIO.js     : settings import/export helpers
    index.js          : WIDGET_TYPES, WIDGET_REGISTRY (15 widgets), all exports
    clock/            : live 1s clock, 24h/12h, extra timezone rows, time-aware greetings
    dateToday/        : weekday + date, BS/AD toggle
    progress/         : day progress (type: 'progress'); visual bar for day elapsed
    events/           : AddEvent form (Today/Tomorrow/Custom chips), ExpandedView
                         (Local + Calendar source rail), Google Calendar sync
    countdown/        : own dedicated event store (COUNTDOWN_EVENTS); supports repeating countdowns;
                         per-instance pinned event (COUNTDOWN_PINNED_${id}); notification dedup (CD_NOTIFIED);
                          ExpandedView (Countdown + Since mode rail)
    calendar/         : BS/AD, event dots + tooltip portal, today = accent fill + white text
    weather/          : **Open-Meteo API** (free, no API key); reads coords from useLocationStore;
                         current + 12h hourly forecast; °C/°F toggle; Expressive has a 3D sky (weather/sky/)
                         component; geocoding via geocoding-api.open-meteo.com for manual location
    notes/            : textarea, localStorage, accent color picker, hide/expand/collapse
    bookmarks/        : Google Favicon API, chrome.topSites + manual Pinned, AddModal
    quickAccess/      : Top 6 chrome.topSites dock: favicon tiles with color extraction,
                         letter fallback, hover scale animation
    pomodoro/         : enriched focus timer: pick (preset pills) → timer; Web Audio chime;
                         auto-break (5/10/15 min); session notes; rain sounds; session history with stats.
                         TWO storage keys: (1) `pomodoro_timer_state_${id}`: full state incl.
                         `endTime`, `sessionType` for elapsed-time recovery on tab restore; (2) `fm_pomodoro`
                        : written ONLY while timer is running (for Focus Mode PanelCard);
                         removed when paused or in pick phase. Settings panel with chime/rain/break toggles,
                         break duration selector, and stats (sessions, streak, today minutes, weekly chart).
    spotify/          : PKCE OAuth2 via chrome.identity.launchWebAuthFlow, album art Canvas
                         color extraction, 5s polling + local tick between polls.
                         Multi-player: ChromeMediaStrip for browser media sessions (YouTube,
                         SoundCloud, etc.) via getChromeMedia / sendChromeMediaAction.
                         Tokens stored in chrome.storage.local (not localStorage).
                         NOTE: token refresh failure does NOT clear tokens -
                         only disconnectSpotify() wipes them. not_authenticated → setTrack(null)
                         NOT setConnected(false), to avoid re-showing the onboarding screen.
    facts/            : daily interesting fact widget
    rss/              : RSS news headlines: Spotlight + Digest layouts; OPML import/export;
                         pure DOMParser parser (zero deps). `sources.js` says which feeds are on:
                         ready-made ones by topic and your own, one list (older settings still read).
    stock/            : NEPSE stock tickers (see Stock Widget section)
    occasions/        : Birthdays, anniversaries, special days widget.
                         Sources: Google Contacts (People API) + manual entries.
                         Shows 3 next upcoming, sorted by daysAway.
                         Types: birthday (balloon), anniversary (heart), other (star).
                         Deduplicates between Google Contacts and manual entries.
```

## Analytics and attribution

- **Install id and date:** `um_install_id` and `um_install_date` live in `chrome.storage.local` (see Storage Keys). Super properties on every extension and web app event: `app_version`, `browser`, `platform`, `days_since_install`, `install_week`.
- **Welcome tab on install:** the SW opens `https://undistracted.me/welcome?iid=<id>&v=<version>&b=<browser>` once, only when `reason === 'install'`. The landing page identifies the PostHog person as the install id, so the landing visit and the install are one person. On Firefox without `technicalAndInteraction` consent it opens `/welcome?b=firefox&v=<version>` with no id.
- **Quiet welcome (Chromium):** the tab opens with `active: false` and an extra `x=<extension id>`. `/welcome` links the visit, then messages the SW (`externally_connectable` for `https://undistracted.me/*`, `UM_WELCOME { known }`). Known first touch (UTM or referrer) closes the tab; unknown brings it to the front to ask the source question. No answer within 30s (alarm `UM_WELCOME_FALLBACK`) shows it. Firefox has no `externally_connectable` (the patch script strips it): the tab opens in front and hides the question when the source is known.
- **Landing to web app:** landing links into app.undistracted.me carry `ph_did` (the visitor's PostHog anonymous id); the web app adopts it as its install id on first visit and strips it from the URL, so both are one person.
- **Uninstall URL:** `chrome.runtime.setUninstallURL` points to `https://undistracted.me/uninstalled?iid=&v=&b=&d=&o=&w=&t=` (limit 1023 chars). `o` and `w` come from `um_usage_snapshot`, `t` is `done | skip | seen | none`. The SW re-sets the URL on startup, on install/update and when the snapshot changes. Firefox without consent gets only `v`, `b` and `d`.
- **Landing first touch:** `ft_source`, `ft_medium`, `ft_campaign`, `ft_referrer`, `ft_landing_path` are registered once and `$set_once` on the person. Source priority: `utm_source`, then known referrer host, then `direct`.
- **Store link decoration:** every landing link to the Chrome Web Store, AMO or app.undistracted.me gets `utm_source`, `utm_medium` and `utm_campaign=landing_<placement>` from first touch (existing UTM kept).
- **Events:** `app_opened`; `widget_added|removed|duplicated` with `source: 'user' | 'tour'`; `quick_tour_step_viewed`, `quick_tour_completed`, `quick_tour_skipped`; engagement (`app/utilities/telemetry/engagement.js`): `widget_interacted { widget_type }` (first use per type per page), `app_closed { visible_seconds, widgets_used, widget_types_used }` (pagehide, sendBeacon), `view_shown { view: dashboard|focus|note, initial }`, `settings_opened { tab }`. Landing: `$pageview`, `install_cta_clicked`, `extension_installed`, `install_source_reported`, `extension_uninstalled`, `uninstall_survey_submitted`.

## Building a New Widget

The authoritative playbook for adding a widget (workflow, bare minimum,
registration touchpoints, shared primitives, empty states, settings, spacing,
definition of done, and the anti-patterns that made the Pocket build costly) is
`.docs/WIDGET-BUILDING.md`. Read it before any "make a new widget" task.

## Widget Registry (16 widgets)
```
time:     clock, dateToday, progress, countdown
planning: events, calendar, pomodoro, notes, occasions (birthdays), expense
info:     weather, facts, stock, rss, dailys
tools:    bookmarks, quickAccess, media (spotify)
```

WIDGET_TYPES values (type strings in `widget_instances` store):
`clock`, `dateToday`, `progress`, `events`, `weather`, `calendar`, `countdown`, `notes`, `bookmark`, `quickAccess`, `pomodoro`, `media`, `facts`, `stock`, `occasions`, `dailys`, `rss`, `expense`

## LookAway Eye-Break System (`app/components/LookAway/`)

### Overview
Fullscreen overlay that interrupts work for 20-second eye breaks (20-20-20 rule and more).

### Scheduling (`hooks.js` → `useLookAwayScheduler`)
- **Extension**: syncs a `chrome.alarm` (`UM_LOOKAWAY`) via `LOOKAWAY_SYNC` message to service worker. Alarm fires even when the new tab page isn't open.
- **Dev (no extension)**: falls back to plain `setInterval`.
- **Stale-break detection**: skips firing if the alarm fired while laptop was asleep (page was hidden for most of the interval).
- SW writes `lookaway_due` timestamp to `chrome.storage.local` when alarm fires. New tab reacts via `chrome.storage.onChanged`.
- Settings: `lookAwayEnabled`, `lookAwayInterval` (min, default 20), `lookAwayNotify`: all in `useSettingsStore`.

### Overlay (`index.jsx`)
- Full-page portal over everything, dark or light depending on app mode
- 3 concentric animated orbs (slow orbital spin CSS keyframes)
- 7 color palettes (independent of accent color), picked randomly per overlay instance
- SVG ring progress timer
- 70+ message pool across categories: look far away, drink water, stretch, talk to a coworker, contact a friend, check your plant
- Dismiss button (Escape or click) clears `lookaway_due` from chrome.storage.local

### Arriving through fog
- A break comes in over `BREAK_FOG_MS` (7s). The first surface to show it stamps `lookaway_shown_at` that far ahead, so the minute starts once the screen has formed
- During the fog the page stays usable (no clicks or focus taken). Reduced motion: a plain fade, no fog
- The fog is CSS: soft gradients in the screen's own background and orb colours, closing in from below and both sides. No texture, no filter

### On websites (`content/breakScreen.js`)
- The content script frames `entries/lookaway.html` (`lookaway/BreakPage.jsx`) over the page, so websites show the same screen as the new tab. Independent of the notch settings
- Only the focused visible tab starts it, never while typing or in full screen video
- Once formed the rest of the page is `inert`. A page's own modal dialog holds the frame inside it
- Browser pages (`chrome://`) cannot be covered: the system notification is the fallback

### Service Worker Side (`bg.js`)
- `UM_LOOKAWAY` alarm with `periodInMinutes`
- On fire: sets `lookaway_due` in `chrome.storage.local`; if `lookaway_notify` is `true` and no website or new tab in front can show it, fires an OS notification
- `LOOKAWAY_SYNC` message: creates/clears alarm based on `enabled` + `intervalMins`
- `LOOKAWAY_FIRE` message: manual preview from Settings (fires immediately via `chrome.storage.local.set({ lookaway_due })`)

## Focus Mode Architecture (`app/components/FocusMode/`)

Zone-based layout driven by `config.js` ZONES object. Each zone is a separate component in `zones/`.

### Zone Layout
```
┌────────────────────── TOP (z31) ────────────────────────┐
│  [← Canvas]     weatherIcon temp · date year   [⛶][⚙] │
├──────────────────────────────────────────────────────────┤
│  LEFT (z22)     CENTER (z25)         RIGHT (z22)         │
│  panel cards    clock + search bar   world clocks        │
├────────────────────── BOTTOM (z20) ─────────────────────┤
│                      greeting                            │
└──────────────────── BOTTOM-RIGHT (z22) ─────────────────┘
                       Tasks pill
```

| z | Zone/Layer | Notes |
|---|---|---|
| below | `Wallpaper` (mounted by App) | See Backgrounds |
| 2 | Cinematic vignette | Radial + vertical gradient |
| 20 | BottomZone | Greeting text + photo attribution |
| 22 | LeftZone + RightZone + BottomRightZone | Cards |
| 25 | CenterZone | Clock digits + Search bar |
| 31 | TopZone | NavBar + InfoStrip; auto-hides after 3s idle in fullscreen |

### TopZone (`zones/TopZone.jsx`)
- **NavBar**: Canvas-mode button, fullscreen toggle, rain/noise audio toggle, settings button
- **Rain audio**: Ambient rain & white-noise audio powered by `useRainStream`. Uses the Web Audio API to stream segments dynamically from the media R2 store (`audio/rain.js` proxy returns the URL). The hook prefetches segments to ensure gapless playback and handles a 3-second ease-in-out master GainNode volume crossfade. Playback position is persisted to `localStorage['rain_seg_pos']` and resumes exactly where left off. The toggle button is a custom inline SVG component (`RainNoiseIcon.jsx`) styled dynamically via React state, evading browser `:active` bugs.
- **InfoStrip**: weatherIcon (SVG) + temp + `·` + date + year (smaller): item-based rendering driven by ZONES.top
- Reads weather from Zustand `useWidgetInstancesStore`; falls back to `useLocationStore` coords
- Polls **Open-Meteo** via `useFocusWeather()`: NOT OpenWeatherMap

### CenterZone (`zones/CenterZone.jsx`)
- Clock digit roller (odometer animation) via `panels/Clock.jsx`
- Search bar pill (below clock) when `focusSearchBar=true`: opens `dialog/SearchBar.jsx`

### LeftZone (`zones/LeftZone.jsx`)
Glass panel cards (order driven by ZONES.left.items):
- `PomodoroPanel`: reads `fm_pomodoro` localStorage; shows timer + drain bar + sessionType
- `EventPanel`: active event (priority) or soonest upcoming; title + time-until
- `OccasionPanel`: next upcoming birthday/anniversary from occasions widget
- `StockPanel`: reads from Zustand `useWidgetInstancesStore`, polls every 5min; symbol + price + ↑↓%
- `SpotifyPanel`: album art, progress bar, prev/play/next; local 1s tick between 5s polls

### RightZone (`zones/RightZone.jsx`)
- World clocks ambient panel: city name + time, 1s tick via `onClockTick`
- Reads timezones from Zustand `useWidgetInstancesStore` (clock widget settings) via `useFocusTimezones()`
- Staggered spring entrance animation (`worldClockIn` keyframe)

### BottomZone (`zones/BottomZone.jsx`)
- Greeting text (`panels/Greetings.jsx`)

### BottomRightZone (`zones/BottomRightZone.jsx`)
- Google Tasks collapsible pill: bottom-right corner, z22
- Visible when `focusTasks=true` in `useSettingsStore`
- Full CRUD via `useFocusTasks()` hook (optimistic add/toggle/edit/delete)
- Opens `dialog/Tasks.jsx` for account management

### Focus Mode Search Bar (`dialog/SearchBar.jsx`)
- Full-screen search dialog triggered from CenterZone search pill
- Features: web autocomplete (Google `suggestqueries.google.com` / DDG `ac.duckduckgo.com`),
  Chrome top sites in empty state, search history
- History key: `fm_search_history` (localStorage, max 12 entries)
- Autocomplete controlled by `focusSearchTopSites`, `focusSearchWeb` settings

### Focus Mode Settings (`dialog/Settings.jsx`)
- Date Calendar: CE / BS
- Clock Format: 24h / 12h
- Search Bar: on/off (`focusSearchBar`)
- Tasks: on/off (`focusTasks`)

### Data Hooks (`hooks.js`)
- `useFocusWeather()`: reads weather widget from Zustand `useWidgetInstancesStore`; fetches **Open-Meteo**
- `useFocusStocks()`: re-export of `widgets/stock/useStocks`
- `useFocusSpotify()`: alias of shared `useSpotify` hook
- `useChromeMedia()`: reads SW-cached browser media sessions (YouTube, SoundCloud, etc.)
- `useFocusTasks()`: Google Tasks CRUD + loading state for BottomRightZone
- `useWakeLock()`: Wake Lock API while in fullscreen
- `useCenterOnDark()`: Canvas pixel-sample; returns `{ clock, search, greet }` booleans
- `useFocusTimezones()`: reads clock widget timezones from Zustand `useWidgetInstancesStore`

## Backgrounds
- **Solid** (`cardStyle: 'solid'`) paints the whole page, the cards, Focus Mode and notes with one of twelve palettes in `app/theme/palettes.js`, each with a light and a dark tone, picked by `palette`. It has its own accent, so Accent and Background step aside. The old `canvasBg.type 'theme'` is gone: `cleanLook` in `app/theme/look.js` moves it to Solid with its palette. A new palette is one entry there plus its name in the `background` keywords of `copy/appearance.js`. The tests check its contrast. In dark tones keep the cards clearly lighter than the ground, the grain lifts the ground a little.
- **The choice** is two settings, `canvasBg` and `focusBg`, and `sceneFor()` in `app/utilities/wallpaper.js` is the only place that decides what a mode shows. The photo itself is stored (url, id, thumb), never only an id. Because it is a setting, other tabs, sync and profiles need nothing extra.
- **On screen**: `Wallpaper` (`app/components/wallpaper/`), mounted once by App below both modes. `stage.js` keeps the present layer until the next picture is decoded, fades it in above and then removes the old one: at most two layers, the last pick wins.
- **The file**: `openWallpaper(url)` (`app/utilities/wallpaperFile.js`) downloads with progress, scales down to the screen (max 2560 px), saves a copy in Cache Storage (`um_wallpapers`, last 10) and shares one download between everyone who asks. Always `close()` it.
- **Retries and hand-off**: a busy or broken server is asked twice more (after 1 s and 3 s). A download still unfinished when its tab closes is handed to the service worker on `pagehide` (`wallpaper-save` message), which finishes and saves it (`handleWallpaperSave` in `app/bg.js`).
- **What it is doing** is in `useWallpaperStore`: the pill at the top and the tile in Settings both read it.
- **The list**: `/photos/curated` on api.undistracted.me, kept in `fm_photos_cache` (`app/utilities/photos.js`). The picker is `app/components/settings/CanvasBackgroundPicker.jsx`, for both modes.

## Locked settings
A setting that another one decides about stays on screen: greyed, keeping its value, behind `app/components/ui/Locked.jsx`. Pointing at it (or Tab, or a first tap) says why, a click goes to the deciding setting. The words are `locked` and `needs` in the tab's copy file, read by `app/components/settings/settingsLock.js`. Rows that need the extension keep their `elsewhere` line instead.

## Card styles
- Four styles, `paper`, `glass`, `retro` and `solid`, are sets of the same CSS variables in `app/theme/profiles.js`. A unit test keeps the names equal, because a missing one keeps the value of the last style. Stored values are read through `app/theme/look.js` (`cleanLook`, `styleOf`): the old `comic` is renamed to `retro` there and nowhere else.
- **Paper**: one grain tile per theme (`scripts/make-paper-texture.mjs`) and pen lines, one pixel thicker than before. Ideas and parts of `app/pen/pen.js` come from Looseleaf (MIT, `public/licenses/looseleaf.txt`).
- **Glass**: cards paint their part of one frosted 480 px copy of the background, see `app/components/wallpaper/glass.js`. No live blur on a card.
- **Retro**: flat blocks of one of twelve print colors, `app/theme/retro.js`, with black or white ink by contrast. Each widget has its color from its type (`BY_TYPE`) or picked in its menu (Color, `RetroColorItem.jsx`). The 12 are widget colors, never an accent: what is on or picked keeps the accent used last, with black or white on it (`--w-pick`), and the accent row is shown locked. Focus Mode panels take their widget's color through `PanelTone.jsx`. Styles are in `app/styles/_retro.scss`.
- **Solid**: see Backgrounds above. Its palette is also the page, Focus Mode and notes.

## Google Auth (`app/utilities/googleAuth.js`)
Single "Web application" OAuth client + PKCE, works in every environment:
- **Extension (Chrome, Brave, Edge, Opera, Vivaldi, Firefox)**: PKCE authorization-code
  flow via `chrome.identity.launchWebAuthFlow()`, then server-side token exchange against
  `/auth/google/token` (api.undistracted.me). Client ID is a public value (it is not a secret)
  and allows only the registered `redirect_uri`s.
- **Web (website mode)**: popup + PKCE + `/auth/google/token` server-side exchange.

Scopes: `calendar.readonly`, `contacts.readonly`, `tasks`, `userinfo.profile`, `userinfo.email`, `drive.appdata`

Token storage:
- Extension (all browsers): `chrome.storage.local` under key `google_tokens`
- Web mode: `sessionStorage` under key `google_tokens` (session-scoped; cleared on tab close)

High-level connect/disconnect managed via `useGoogleAccountStore`: do NOT call `getGoogleAuthToken` directly from UI components; go through the store.

## Google Contacts (`app/utilities/googleContacts.js`)
- **API**: `https://people.googleapis.com/v1/people/me/connections` with `personFields=names,birthdays,events`
- Paginated fetch: up to 2000 contacts
- Cache: `contacts_birthdays_cache` in `chrome.storage.local` (migrated from localStorage)
- Synced-at: `contacts_birthdays_synced_at` in localStorage
- Manual entries: `manual_birthdays` in localStorage: `[{ id, name, type, month, day }]`
- Exports: `getContactBirthdays`, `loadCachedContacts`, `loadContactsSyncedAt`, `isContactsConnected`, `disconnectContacts`, `loadManualBirthdays`, `addManualBirthday`, `removeManualBirthday`, `clearContactsDisconnectedFlag`

## Profiles (`app/profiles/`) and sync (`app/sync/`)
- A profile is one Google account with its own whole setup. The live storage keys belong to the profile in use, the others are parked in `um_ws:<id>`. See `DESIGN-PROFILES.md`.
- Sync runs by itself through Google Drive `appDataFolder` (scope `drive.appdata`, part of the normal Google sign-in). Each device writes only its own files. See `sync-architecture.md`.
- A new storage key is parked with its profile by default (`keys.js` lists the exceptions). It syncs only when added to `app/sync/map.js`.
- Code that caches storage in memory must listen for the events in `app/sync/bridge.js`, and save unsaved input on `um:flush`.

## Media Session / Browser Media Integration
- `app/utilities/media.js`: serves as both the SoundCloud/YouTube content script (injected into `*://*.soundcloud.com/*` and `*://*.youtube.com/*`) and a shared utility module
- Detects playback via `navigator.mediaSession` + `<audio>/<video>` element fallback
- Reports to background SW via `chrome.runtime.sendMessage({ type: 'MEDIA_SESSION_UPDATE', ... })`
- SW manages `chromeSessions` in-memory map (keyed by tabId, max 3 entries ordered by activity)
- `GET_CHROME_MEDIA` → SW returns ordered sessions array to requester
- `CHROME_MEDIA_ACTION` → SW sends play/pause/next/prev to the source tab
- `Spotify widget: getChromeMedia()` reads SW-cached sessions; `sendChromeMediaAction()` sends commands
- `ChromeMediaStrip` in Spotify widget: compact strip for non-promoted browser sessions (YouTube, SoundCloud, Apple Music, etc.)

## Notch (content script)
- The notch is an always-on content script (`app/content/notch.js`):
  - `notch.js`: boot only (storage read, `chrome.storage.onChanged` subscription, tick scheduling, fullscreen handling, what each action does).
  - `notchView.js`: `createNotchView`, the controller: views, hover and keyboard, panels, answers. Loaded only where the notch shows.
  - `notchModel.js`: the pure model (item registry, `packRows`, `segText`). No DOM.
  - `notchPanels.js` the panel of each button, `notchDom.js` node helpers, `notchStyles.js` the look and its two color sets.
- What you do goes to the worker as `NOTCH_ACTION`, which answers `{ ok, reason, ...facts }`. The notch shows the answer where you pressed, so the worker shows no notice of its own.
- It reads `chrome.storage.local` once at mount and sends no message on load.

## Stock Widget (`app/widgets/stock/`)

### Data Source
- **API**: `https://www.merolagani.com/handlers/TechnicalChartHandler.ashx`
- **Range**: 90 days rolling, dynamic Unix timestamps
- **Response**: `{ t, o, h, l, c, v, s }`: OHLCV arrays; `s === "ok"` on success
- `c[n-1]` → LTP, `c[n-2]` → prevClose; OHL at `[n-1]`
- Company list: `https://nepalipaisa.com/api/GetCompanies` (POST)

### UI Modes
- **Single** (1 stock): large LTP + change + O/H/L + sparkline bleeds edge-to-edge
- **Multi** (2–3 stocks): 2-line rows (symbol / price | % change)

### Utilities (`utils.js`)
`fetchChart`, `fetchCompanies`, `buildSparklinePaths` (LTTB + Catmull-Rom), `priceStats`, `fmtPrice`, `fmtOHL`, `fmtVolume`, `humanizeAge`

## Drag System (WidgetGrid.jsx)
- `dragConfig = { enabled: arrangeMode, cancel: ".um-resize-handle" }`: no handle, the whole card drags in arrange mode; the focused card also moves with the arrow keys and resizes with Shift (`arrangeKeys.js`); removing is in the card's menu, with Undo; free placement with no gravity via `createFreeCompactor` (`app/widgets/freeLayout.js`)
- `LAYOUT_VERSION = ACTIVE_WIDGETS.length`: auto-busts saved layout when widget count changes
- `document.addEventListener('mouseup', clearDragging)` safety net prevents grid freeze

## Google Calendar / Profile Integration
- OAuth via unified `googleAuth.js` (single client + PKCE, every browser)
- Scopes: `calendar.readonly`, `contacts.readonly`, `tasks`, `userinfo.profile`, `userinfo.email`, `drive.appdata`. Plus `gmail.labels` only once unread mail is turned on for a profile (see Unread mail below)
- Calendar events (PII) stored in **`chrome.storage.local`** under `gcal_events_cache`; one-time migration from legacy localStorage on first load
- **Unread mail** (`app/mail/`) is off until it is turned on per profile in Settings, Profiles. Only then is `gmail.labels` asked for (`GMAIL_SCOPE`, never at sign-in). Only the number of unread conversations is read (`users/me/labels`), never a mail. The counts live in `chrome.storage.local` under `um_mail_unread`, one entry per profile; the renewed tokens in `chrome.storage.session` (`um_mail_tokens`). The entry is deleted when it is turned off, on sign-out and with the profile.
- `gcal_has_cache`: localStorage boolean flag for synchronous cache-existence checks
- `gcal_synced_at`: localStorage timestamp of last sync
- `useGoogleCalendar()` returns `{ gcalEvents, loading, connected, error, syncedAt, refresh, connect }`
- `useGoogleProfile()`: avatar + name + email; exported from `app/hooks/useEvents.js`

## Shared UI Components (`app/components/ui/`)
Key shared components:
- `AccountsDialog`: Google + Spotify account connect/disconnect sheet (opened via `useUIStore.openAccountsDialog()`)
- `AccountCard`: single service row within AccountsDialog
- `AccountRow`: the service behind a widget, who is signed in and Connect or Manage
- `OrbBackground`: pure CSS 3-orb animation (used in LookAway + Wallpaper)
- `PillButton`: pill-shaped toggle button (design system primitive)
- `SegmentedControl`: multi-option radio-style control
- `SegmentedDateTime`: date/time segment picker
- `TypedDateInput`, `TitleWithDate`: dates written in words (`utilities/typedDate.js`), in the pickers and in names
- `ControlCluster`: grouped settings controls
- `Modal`: generic portal modal shell
- `Popup`: lightweight anchor-positioned floating panel
- `TabRow`: tabbed navigation row
- `FaviconIcon`, `RefreshIcon`, `TooltipBtn`, `ConfirmButton`, `Input`, `RadioGroup`, `TintedChip`, `EventRow`, `FocusModeButton`, `SettingsInput`

## Accessibility
- BaseWidget: `aria-label`, `aria-haspopup`, `aria-expanded`, `role="menu"`, `role="menuitem"`
- BaseSettingsModal: `role="dialog"`, `aria-modal`, `aria-label` on close
- Global `button:focus-visible` ring using `var(--w-accent)`

## Manifest v3 (`public/manifest.json`): version 4.0.0
```json
"permissions": ["identity", "storage", "unlimitedStorage", "geolocation", "topSites", "notifications",
                 "alarms", "idle", "tabs", "scripting", "declarativeNetRequest"]
"host_permissions": [
  "<all_urls>"
]
```
`host_permissions` is `<all_urls>`, which is **required by the site blocker**:
`declarativeNetRequest` **dynamic** rules only modify requests for URLs the
extension has host access to. Only **session** rules are exempt from that
requirement, and the blocker deliberately uses dynamic rules so blocks persist
across restarts. Without `<all_urls>` the blocker silently fails on sites not
otherwise listed in `host_permissions`. `tabs` is kept for the media relay
(enumerating audible tabs). `favicon` was dropped; the favicon proxy endpoint is
a plain HTTPS fetch to `api.undistracted.me`.
Content scripts: `app/utilities/media.js` injected into **SoundCloud and YouTube**
(`*://*.soundcloud.com/*`, `*://*.youtube.com/*`).
`scripting` permission: `bg.js` uses `chrome.scripting.executeScript` to inject media.js into SoundCloud/YouTube tabs already open when the extension installs.
Firefox-specific: `scripts/patch-manifest-firefox.mjs` clones `dist/` → `dist-firefox/` and patches the clone (strips `key`, `oauth2`, `use_dynamic_url`,
`data_collection_permissions`, and re-bundles the background worker as a classic `bg-ff.js` script). `dist/` is left untouched so the Chrome `key`/extension-ID survives a Firefox build.

## Backend API (`api/` → api.undistracted.me)
- **Access control**: every endpoint checks the request `Origin` against
  `ALLOWED_ORIGINS` (`chrome-extension://`, `moz-extension://`,
  `https://undistracted.me`, `https://app.undistracted.me`, `http://localhost:*`).
  Fetch-based endpoints use `assertStrictOrigin` (rejects a missing `Origin`, so
  bare `curl` is refused); `/favicon` uses the relaxed `assertOrigin` because an
  `<img>` request carries no `Origin`. No API key is shipped to clients.
- **Rate limiting**: `api/_ratelimit.js`: fixed-window limiter on the Cache
  API (`caches.default`, per data center, no KV writes) keyed on
  `CF-Connecting-IP` + pathname (30 req/min for the OAuth token endpoint, 120
  req/min elsewhere). Fails open if the cache is unavailable. It is an
  approximate (non-atomic) counter; real bot protection is Cloudflare's job
  (Bot Fight Mode: **Managed Challenge must stay OFF**, it breaks extension
  fetch traffic because no browser challenge can be solved there).
- `photos/curated.js`: Lists photos from the media R2 store (`backgrounds/` prefix).
- `auth/google/token.js`: Server-side Google OAuth token exchange (authorization_code + refresh_token grant types). Client secret never sent to browser.
- `favicon.js`: Favicon proxy helper (SSRF-guarded via `PRIVATE_HOST_RE`).

## MCP Bridge (Beta)
- **Remote MCP server** (`mcp/worker`): Cloudflare Worker at
  `https://mcp.undistracted.me/mcp`, stateless streamable HTTP, 6 read-only
  Nepal tools (the two NEPSE tools are gated by `NEPSE_ENABLED`), 120 req/min
  per IP on the Workers Rate Limiting binding (no KV writes), Origin/413/429 guards, logs only tool-call counts.
- **Local bridge** (`mcp/bridge`, npm `undistracted-me-mcp`, Node 20+): MCP
  over stdio plus a WebSocket on `127.0.0.1` (ports 47821-47825). A 256-bit
  pairing token lives at `~/.undistracted-me/token` (mode 0600), and the 8
  local tools are forwarded to the extension.
- **Extension side** (`app/mcp/`): service-worker-only WebSocket client,
  WebCrypto HMAC handshake (challenge → auth → ready, ping every 20 s), pure
  guards in `guard.js` and a 50-entry activity ring.
- **Manifest**: `mcp/shared/tools.js` is the single source of truth for both
  scopes. The loopback WebSocket is covered by the required `<all_urls>` host
  permission, so it is not declared as a separate optional permission.
- **Key rule**: the MCP SDK (`@modelcontextprotocol/*`) never enters `app/`.
  It lives only in `mcp/worker` and `mcp/bridge`. Full detail: `.docs/MCP.md`.

## Dev Proxy (`vite.config.ts`)
```js
'/np-api' → 'https://nepalipaisa.com/api'
'/ml-api' → 'https://www.merolagani.com/handlers/TechnicalChartHandler.ashx'
```

## Storage Keys

### localStorage (via `STORAGE_KEYS` constants in `app/constants/storageKeys.js`)
| Key (constant) | Key string | Contents |
|---|---|---|
| `SETTINGS` | `undistracted_settings` | Zustand: language, accent, mode, defaultView, dateFormat, clockFormat, lookAwayEnabled, lookAwayInterval, lookAwayNotify |
| `WIDGET_INSTANCES` | `widget_instances` | Zustand: `[{ id, type }]` |
| `widgetSettings(id)` | `widgetSettings_${id}` | Per-widget settings |
| `WIDGET_LAYOUT` | `widget_grid_layouts` | `{ lg: [...], md: [...], ... }` per-breakpoint |
| `EVENTS` | `widget_events` | Events array `[{ id, title, startDate, startTime, endDate, endTime }]` |
| `COUNTDOWN_EVENTS` | `countdown_events` | Countdown widget's own event list |
| `countdownPinned(id)` | `countdown_pinned_${id}` | Per-instance pinned countdown event |
| `COUNTDOWN_NOTIFIED` | `cd_notified` | `{ [eventId]: 'YYYY-MM-DD' }`: per-day dedup; old dates pruned on read |
| `POMODORO` | `fm_pomodoro` | `{ running, remaining, total, preset, sessionType }` written ONLY while timer is running |
| `pomodoroTimerState(id)` | `pomodoro_timer_state_${id}` | Full per-instance timer state incl. `endTime`, `sessionType` for recovery on tab restore |
| `pomodoro_history` |: | `[{ id, preset, duration, completedAt, note, type }]`: max 500 entries, oldest trimmed |
| `LOCATION_STATE` | `location_state` | Zustand persist for useLocationStore (`{ lat, lon, city, timezone, source, sunrise, sunset, isDay, status, lastUpdated }`) |
| : | `fm_photos_cache` | The list of photos to pick from. A device key |
| : | `um_photo_looks` | Frosted 480 px copies of the last 6 backgrounds, for the glass cards (`components/wallpaper/glass.js`) and the Focus Mode placeholder (`utilities/wallpaperLook.js`). A device key |
| `FOCUS_TIMEZONES` | `fm_world_clocks` | Legacy key: defined in STORAGE_KEYS but not actively used; RightZone reads from Zustand directly |
| : | `fm_bg_source`, `fm_custom_bg_url`, `fm_selected_photo_id` | Up to 5.3 only: read once to fill `focusBg` |
|: | `gcal_has_cache` | Boolean flag `'1'`: GCal events cache exists in chrome.storage.local |
|: | `gcal_synced_at` | Timestamp of last Google Calendar sync |
| `GCAL_ACCESS_TOKEN` | `gcal_access_token` | Unused legacy constant (never written by current code) |
| `contacts_birthdays_synced_at` |: | Timestamp of last Google Contacts sync |
| `contacts_has_cache` |: | Boolean flag: contacts cache exists in chrome.storage.local |
| `contacts_disconnected` |: | Flag set when user disconnects Google Contacts |
| `manual_birthdays` |: | `[{ id, name, type, month, day }]` manual occasion entries |
| `AUTO_THEME_COORDS` | `auto_theme_coords` | Legacy coords; superseded by `location_state` |
| `AUTO_THEME_COORDS_SOURCE` | `auto_theme_coords_source` | Legacy source flag; superseded by `location_state` |
| `INSTALL_ID` | `um_install_id` | Legacy copy of the anonymous install id. Canonical value is `chrome.storage.local["um_install_id"]`; the web app still reads it here, and the page migrates it into chrome.storage when that is empty. Not PII. |

### chrome.storage.local
| Key (constant) | Key string | Contents |
|---|---|---|
| `SPOTIFY_TOKENS` | `spotify_tokens` | `{ access_token, refresh_token, expires_at }`: Spotify OAuth tokens |
| `SPOTIFY_PROFILE` | `spotify_profile` | Cached Spotify user profile `{ name, avatar }` |
| `GCAL_CACHE` | `gcal_events_cache` | Cached Google Calendar events (PII; migrated from localStorage) |
| `GCAL_PROFILE_CACHE` | `gcal_profile_cache` | Cached Google user profile (migrated from localStorage) |
|: | `contacts_birthdays_cache` | `[{ id, name, type, month, day }]` from Google People API |
|: | `um_profiles` | The profiles on this browser, with their accounts |
|: | `um_ws:<id>` | The parked setup of a profile that is not in use |
|: | `um_sync_record`, `um_sync_points` | What this device last synced, and earlier versions |
|: | `google_tokens` | Google OAuth tokens (unified PKCE: extension + web) |
|: | `um_mail_unread` | Unread conversation counts by profile id: `{ messages, threads, at, state, scope }`. Numbers only |
|: | `um_mail_tokens` | Renewed Gmail access tokens by profile id. `chrome.storage.session` (RAM only) |
|: | `lookaway_due` | Timestamp when LookAway break is due (written by SW) |
|: | `lookaway_notify` | Boolean: whether to fire OS notification on break |
|: | `um_notch_tasks` | `{ pending, dueSoon, overdue, top }`. `top` is up to 3 pending tasks (overdue first, then earliest due), titles trimmed to 80 characters |
|: | `um_notch_events` | `[{ id, title, startMs, endMs, allDay, link, join }]`: next 3 events including any in progress |
|: | `um_notch_feed` | `[{ id, type, title, message, at, target? }]`: newest first, cap 5. `target` is what a press opens |
|: | `um_notch_feed_seen` | Epoch ms of the last time the notch was opened (read by the content script) |
|: | `um_notch_ambient` | `{ at, weather, topSites, date }`: ambient data computed by `bg.js`, not per tab |
|: | `um_notch_countdown` | `{ title, targetMs }` or null: the next countdown, written by the app |
|: | `notch_settings` | `{ enabled, position, modules, options, behavior }`: the notch config mirror written by `_syncNotch` in the settings store |
|: | `notch_hidden_hosts` | `string[]`: hosts the user hid the notch on (device-local, written by the content script) |
|: | `um_profile_active_meta` | `{ id, name, accent, isDefault }`: active profile identity for the notch |
|: | `um_notch_pomodoro` | `{ running, endTime, duration, sessionType }`: running focus/break timer mirror |
|: | `um_notch_bookmarks` | `[{ url, title }]`: latest saved pages mirror |
|: | `um_install_id` | Canonical anonymous install id (`${Date.now().toString(36)}-${random8}`), created by the SW in `onInstalled` if missing. Not PII |
|: | `um_install_date` | Epoch ms when the extension was installed (set once; for existing installs, set on first SW start) |
|: | `um_install_date_estimated` | Boolean `true` when `um_install_date` was backfilled for an existing install rather than recorded at install |
|: | `um_usage_snapshot` | `{ opens, widgets, tour, lastOpen }`: usage counts written by the app on open (debounced), read by the SW to build the uninstall URL |

### sessionStorage
| Key | Contents |
|---|---|
| `google_tokens` | Google OAuth tokens `{ access_token, refresh_token, expires_at }`: `chrome.storage.local` (extension) or `sessionStorage` (web) |

### Other localStorage keys (not in STORAGE_KEYS constants)
| Key | Contents |
|---|---|
| `fm_search_history` | Last 12 Focus Mode search queries (array of strings) |

## Event Shape
`{ id, title, startDate, startTime, endDate, endTime }`: dates `YYYY-MM-DD`, times `HH:MM` 24h

## ENV Variables
| Variable | Used by |
|---|---|
| `VITE_PHOTOS_API_URL` | Curated photos proxy URL (default: production URL) |
| `VITE_GOOGLE_CLIENT_ID` | Single Google "Web application" OAuth client ID: used by the extension (Chrome/Brave/Edge/Firefox via launchWebAuthFlow) and website |
| `VITE_WEBSITE_MODE` | Set to `'true'` for the hosted website (disables extension-only features) |
| `GOOGLE_CLIENT_ID` | Server-side Google OAuth client ID: same value as `VITE_GOOGLE_CLIENT_ID` (Cloudflare env var, not bundled) |
| `GOOGLE_CLIENT_SECRET` | Server-side Google OAuth client secret (Cloudflare env var, never in bundle) |
| `VITE_POSTHOG_KEY` | Anonymous widget-usage telemetry: PostHog public (client) key; telemetry is a no-op when unset |
| `VITE_POSTHOG_HOST` | PostHog ingestion host (default `https://us.i.posthog.com`) |

> No client-side API key exists any more: the old `VITE_API_KEY` / `API_KEY`
> pair (and the `obscureEnvKeys` XOR pilot) was removed. Endpoint access is
> gated by `Origin` + Cloudflare bot protection instead. If a deployment still
> defines `VITE_API_KEY`/`API_KEY`, they are simply unused and can be deleted.

> Weather uses **Open-Meteo** (free, no API key required).

## Key Patterns & Gotchas
- **Events double-add bug**: NEVER mutate state inside `setX(prev => ...)` when calling `dispatchEvent`: StrictMode calls updaters twice. Use module-level cache + direct mutation.
- **Modal portals**: MUST use `createPortal(…, document.body)`: CSS `transform` in react-grid-layout breaks `position:fixed` stacking context
- **Cross-widget sync**: `window.dispatchEvent(new Event('widget_events_changed'))` same-page; `storage` event cross-tab
- **Per-breakpoint layout**: save `allLayouts` (2nd arg of `onLayoutChange`), not `currentLayout`
- **Drag stopPropagation**: `onMouseDown={e => e.stopPropagation()}` on buttons inside widgets
- **Spotify re-auth loop**: refresh token failure must NOT clear `chrome.storage.local` tokens. Only `disconnectSpotify()` wipes them. `not_authenticated` in fetchPlayback → `setTrack(null)`, NOT `setConnected(false)`
- **LookAway stale break**: skip if page was hidden (laptop asleep) for most of the interval: `lastHiddenAt` tracked via `document.visibilitychange`
- **Token security**: Spotify tokens + Google Calendar/Contacts cache stored in `chrome.storage.local`, not `localStorage`: prevents other extensions from reading them
- **Key obfuscation**: removed. The old `obscureEnvKeys` Vite plugin (XOR-encoded `VITE_GOOGLE_CLIENT_ID`) was deleted: a public OAuth client ID is not a secret, and the XOR value was trivially recoverable.
- **Widget settings**: `useWidgetSettings` is backed by Zustand `useWidgetInstancesStore.widgetSettings`: do NOT read `widgetSettings_${id}` from localStorage directly in new code; call `useWidgetSettings(id)` instead
- **Shared clock**: use `onClockTick(fn)` from `sharedClock.js` instead of per-component `setInterval(fn, 1000)`: only one tab runs the real timer. This applies to settings popovers and the extension popup too; the blocked interstitial (`blocked/BlockedPage.jsx`) is the only exception and it derives its countdown from the stored `blockedUntil` wall-clock deadline (not a decrement) so background-tab throttling can't stretch the block.
- **`useGoogleAccountStore.connect()`**: call this to trigger interactive Google OAuth: do NOT call `getGoogleAuthToken(true)` from UI components directly
- **`mode='auto'`**: `setMode('auto')` does NOT call `applyTheme` directly: `useAutoTheme` does it after mount once sunrise/sunset is resolved
- **Accounts & data tab**: Settings → Accounts & data hosts sync status, Earlier versions, Backup & Restore (Export/Import .json) and Reset. Import/export/reset were migrated here from WidgetCatalog to reduce tab-bar clutter.
- **OPML import/export**: RSS widget only supports OPML (no JSON). Uses native `DOMParser` for parsing. A file adds the feeds that are new right away (the first 10 of them switched on), with an undo; nested folders are flattened and addresses kept once. Export generates valid OPML with proper XML escaping.
- **Web Audio chime**: `pomodoro/chime.js` uses the Web Audio API (`OscillatorNode` + `GainNode`) for a D4→G4 completion chime: zero external audio files, works offline. The `AudioContext` is a module-level singleton and is deliberately **not** closed after each chime (browsers cap concurrent contexts at ~6; oscillators self-disconnect after `stop()`). A context closed by the platform is recreated on the next call.
- **CSS-only bar charts**: Pomodoro's week (`.pom-week`, in its one expanded view, where a bar also picks the day of the list under it) and the Expense widget use CSS-only bars (no Chart.js).

## Data (`app/data/`)
- `bikramSambatCalendar.js`: BS calendar data (used by Nepali date conversion utilities)
- `facts.js`: daily facts pool for the Facts widget
- `greetings.js`: time-aware greeting messages for Focus Mode BottomZone
- `lookawayMessages.js`: 70+ message pool for LookAway overlay (by category)
- `timezones.js`: timezone list for world clock picker in clock widget settings

## Commands
- `bun run dev`: Vite dev server
- `bun run build`: Chrome extension build (outputs to `dist/`)
- `bun run build:chrome`: Chrome Web Store zip (`builds/chrome.zip`)
- `bun run build:firefox`: Firefox Addons zip (`builds/*.zip`); patches an isolated `dist-firefox/` clone
- `bun run start:firefox`: run Firefox build locally via web-ext
- `bun run test`: Playwright E2E tests
- `bun run test:unit`: Vitest unit tests

