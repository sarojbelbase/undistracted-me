# Privacy practices: Chrome Web Store

Paste these into the **Privacy practices** tab of the CWS developer dashboard.
Each justification maps to a section of the live policy at
`https://undistracted.me/pp-and-tos` (source: `landing/public/pp-and-tos.html`).

---

## 1. Single purpose

> Undistracted Me is a distraction-free new tab page. It replaces Chrome's
> default new tab with a calm Focus Mode (a cinematic full-screen clock) and a
> customizable dashboard of widgets: Nepali calendar, weather, to-dos, Pomodoro
> timer, notes and more: with optional Google (Calendar, Tasks, Contacts, Drive
> sync) and Spotify integrations so everything you need is in one quiet place.

## 2. Permission justifications

**activeTab**
> Used by the web clipper (Pocket). When the user right-clicks selected text, a
> link or the current page and chooses "Save to Pocket", the extension reads the
> selection and page title from the active tab so it can save the clip with line
> breaks and indentation intact (which matters for code snippets). `activeTab`
> grants this read only for the single tab the user is viewing, and only after
> the user explicitly invokes the extension, so the extension never reads page
> content on its own.

**alarms**
> Runs lightweight periodic background tasks in the MV3 service worker (which
> Chrome suspends when idle): a 1-minute tick to keep the clock and Focus Mode
> look-away timer accurate, 15–30 minute refreshes for the stock and RSS widgets,
> and scheduled reminders for Google Calendar events and Pomodoro breaks. Without
> alarms these reminders and refreshes stop whenever Chrome suspends the service
> worker.

**contextMenus**
> Used to add the "Save to Pocket" item to the browser's right-click menu. When
> the user selects text, right-clicks a link or right-clicks a page and chooses
> "Save to Pocket", the extension saves that clip to the user's Pocket widget (via
> a folder submenu). The menu exists only for this user-initiated save; nothing is
> read until the user clicks it.

**declarativeNetRequest**
> Used only by the optional Website Blocker in Focus Mode. When the user adds a
> distracting site to their block list, the extension creates a dynamic rule that
> redirects that site to the extension's own "blocked" page. Rules are added,
> edited, and removed only for sites the user explicitly blocks in Settings and
> only while the feature is enabled.

**geolocation**
> Used only by the Weather widget's optional auto-location. Chrome prompts the
> user for permission before any coordinates are read; coordinates are sent
> directly to Open-Meteo (a privacy-respecting weather API) to fetch local weather
> and are never stored or sent to our servers. The user can instead type a city
> name manually.

**history** (optional)
> Not requested at install. Chrome asks only when the user turns on "Browser
> history" in Settings, Focus Mode, and turning it off gives the permission back.
> It lists pages from the last 90 days that match what the user types in the
> search bar. The results are displayed only: they are never stored, transmitted
> or used for any other purpose.

**host permission use**
> The extension requests `<all_urls>` host access for three optional features.
> The Website Blocker needs it because `declarativeNetRequest` dynamic rules can
> only redirect a site the extension has host access to, and users may block any
> site they choose. The Notch strip runs a small content script on http(s) pages
> so it can show focus status and look-away breaks on any site; on its own it
> does not read page content and it never modifies pages. It reads selected
> text only when the user chooses Save or Clip. AI connections (Beta) use it to open a WebSocket to the
> user's own machine, where the local MCP bridge (`undistracted-me-mcp`) listens
> on `127.0.0.1`; the bridge is off until the user enables AI connections and it
> grants no access to any remote host. Network fetches remain narrowly scoped to
> the APIs each widget and feature calls: Google (Calendar/Tasks/Contacts/Drive
> app-data sync), Spotify (playback), Open-Meteo (weather), Nepali stock sources
> (nepalipaisa.com, merolagani.com), public IP-geolocation fallbacks (ipapi.co,
> free.freeipapi.com) and our own API at api.undistracted.me (weather, RSS
> proxying, favicons for Quick Access, Focus Mode sites and bookmarks, jokes and look-away
> messages; favicon requests include the site hostname and nothing else). The
> *.youtube.com and *.soundcloud.com content script powers an optional media
> panel that reads the currently-playing track and does not modify those pages or
> transmit data.

**identity**
> Used for the optional Google and Spotify sign-ins via OAuth 2.0
> (chrome.identity.launchWebAuthFlow). It lets the user connect Google
> Calendar/Tasks/Contacts and Spotify so those widgets can show their data.
> Nothing is signed in unless the user chooses it, and tokens are stored locally
> only.

**idle**
> Used by the look-away break reminder to check whether the computer is idle or
> locked (chrome.idle.queryState). If the user is away from the computer, the
> reminder is skipped so it never fires while they are not looking at the screen.

**notifications**
> Used to show optional reminders and break alerts: Google Calendar event
> reminders, Pomodoro timer completion and look-away break notifications. Each
> type is opt-in and can be turned off in Settings.

**scripting**
> Used to re-inject the extension's own content scripts into already-open tabs
> when the extension is installed, updated or the browser restarts, so they keep
> working without a page reload: the media panel on YouTube and SoundCloud tabs
> and the Notch strip on http(s) tabs. It injects only scripts declared in the
> manifest, into tabs matching those scripts' declared patterns.

**storage**
> Used to store widget settings, layout, theme and OAuth tokens locally on the
> device (chrome.storage.local) so the dashboard configuration persists across
> restarts. This data never leaves the browser except for the specific API calls
> described in the privacy policy.

**tabs**
> Used for three things: (a) finding already-open tabs that match a content
> script's declared patterns when re-injecting after an install, update or
> browser restart (see `scripting` above), (b) checking whether a new-tab page
> is currently active before showing a look-away reminder (so the reminder only
> appears when the user is looking at the dashboard), and (c) routing media
> playback commands (play/pause/next) and Notch actions to the correct tab.

**topSites**
> Used to show the user's most-visited sites: as shortcuts in the optional Quick
> Access widget, as tiles in Focus Mode and as matches for what the user types
> in the Focus Mode search and Cmd+K. The list is read from Chrome's topSites API
> and used on the device only. The one thing about it that leaves the device is
> each site's hostname, sent to our API to fetch that site's icon (see the
> favicon requests in section 2 above, under the network note).

## 3. Data usage

- **Data collected:** local user preferences / widget settings; authentication
  tokens for Google and Spotify (stored locally only); anonymous, aggregate
  widget-usage analytics (which widgets are added/used) via PostHog, plus
  install and attribution analytics (see below).
- **Sold to third parties:** ❌ No
- **Used for targeted advertising / ad targeting:** ❌ No
- **Used for anything unrelated to the extension's core function:** ❌ No
  (usage analytics are used only to understand which widgets people find useful)

**Install and attribution analytics (PostHog):** a random anonymous install id,
generated on your device and not derived from any personal data, is used to count
installs and to understand which features are used. On first install the extension
loads a welcome page on undistracted.me in a background tab and links that visit
to the install id. If the site already knows which link brought you there, the tab
closes on its own; otherwise it comes to the front and asks, optionally, where you
found us. When you uninstall, your
browser opens undistracted.me/uninstalled with the install id, the extension
version, your browser, the days since install, how many times you opened the app,
your widget count and whether you finished or skipped the Quick Tour. That page may
show an optional survey asking why you left. The undistracted.me website records
which site or campaign referred a visitor (UTM tags and the referrer host only).
No names, emails, browsing history, notes or widget content are collected, and this
data is never sold or used for ads. On Firefox, all of this respects your "technical
and interaction data" choice: if you turn that off, the install id and usage counts
are not sent, and the welcome and uninstall pages receive only basic fields (the
extension version, your browser and, on uninstall, the days since install) with no
install id.

**Local MCP bridge:** off by default. When the user turns on AI connections
(Beta), the local bridge (`undistracted-me-mcp`, run by the user on their own
machine) exposes focus tools to an AI app over a loopback WebSocket. It pairs
with a locally generated token, connects only to `localhost` and sends nothing
to our servers. The remote MCP server at `mcp.undistracted.me/mcp` logs only
tool-call counts, never arguments or results.
