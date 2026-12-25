# Privacy practices: Chrome Web Store

Paste these into the **Privacy practices** tab of the CWS developer dashboard.
Each justification maps to a section of the live policy at
`https://undistracted.me/pp-and-tos` (source: `landing/public/pp-and-tos.html`).

---

## 1. Single purpose

> Undistracted Me is a new tab page that helps you focus. It replaces the
> browser's new tab with a Focus Mode clock and a dashboard of widgets, blocks
> the sites you choose and has tools to save, watch and repeat what you do on
> the web: a web clipper, a page watcher and Flows (record steps and run them
> again). Google (Calendar, Tasks, Contacts, Drive sync, unread mail count),
> Spotify and AI access are optional.

## 2. Permission justifications

**activeTab**
> Used when you pick an item from the extension's right-click menu, such as
> "Save to Pocket" or "Watch Selected Element". It matters when you have limited
> the extension's site access: the item you click still works, on that one tab.

**alarms**
> Wakes the service worker for timed work, only while there is such work:
> reminders and routines (every minute), checks of watched pages, daily limits,
> refreshes of weather, RSS and stocks (every 15 to 30 minutes), look-away
> breaks, the Focus timer and the end of a timed block.

**contextMenus**
> Adds the "Undistracted Me" right-click menu: Save to Pocket, Watch This Page,
> Watch Selected Element and Block This Site. Nothing is read until you pick an
> item.

**declarativeNetRequest**
> Blocks the sites on your block list. You add them in Settings, from the
> right-click menu or from the Notch. An AI app you allow to make changes can add
> them too. A dynamic rule redirects that site to the extension's own "blocked"
> page. Rules exist only for sites on your list.

**geolocation**
> Used for local weather and for sunrise and sunset times (automatic light and
> dark theme). The new tab reads your location when it needs a fresh one.
> Coordinates are rounded to 2 decimals (about 1 km) on your device, then sent
> to our API (api.undistracted.me), which passes them to Open-Meteo for the
> weather and to Nominatim (OpenStreetMap) for the place name. The last location
> is kept on your device. If the browser gives no location, a public IP location
> service (free.freeipapi.com) is asked instead.

**history** (optional)
> Not requested at install. Chrome asks only when the user turns on "Browser
> history" in Settings, Focus Mode, and turning it off gives the permission back.
> It lists pages from the last 90 days that match what the user types in the
> search bar. The results are displayed only: they are never stored, transmitted
> or used for any other purpose.

**host permission use**
> The extension requests `<all_urls>` at install. It needs it to:
>
> - block any site you choose (a redirect rule needs access to the blocked site)
> - show the Notch, a small bar on http and https pages. Its script runs on every
>   such page. When you use it, it reads the page address and title and the text
>   you have selected
> - record a Flow in one tab and run it again in a tab it opens
> - load the pages you ask it to watch, without your cookies
> - let you click the part of a page you want to watch
> - reach the local AI bridge on `127.0.0.1` when you turn on AI access
>
> A second content script on YouTube and SoundCloud reads what is playing for the
> media panel and passes play, pause, next and previous to the page. The services
> the extension contacts are listed in the privacy policy.

**identity**
> Used for the optional Google and Spotify sign-ins via OAuth 2.0
> (chrome.identity.launchWebAuthFlow). Tokens are stored on your device. The
> Google sign-in code and each token renewal pass through our API, which adds the
> client secret and does not store the tokens. Spotify tokens are exchanged with
> Spotify directly.

**idle**
> Used to check whether you are away or the screen is locked
> (chrome.idle.queryState), so look-away breaks do not fire and daily limits do
> not count time while nobody is there.

**notifications**
> Shows reminders and alerts: events, special days, countdowns, the Focus timer,
> look-away breaks, watched page changes, subscriptions and routine messages.
> They can be turned off in Settings.

**scripting**
> Runs the extension's own packaged scripts in a tab:
>
> - after install, update and browser start, puts the Notch and media scripts
>   back into open tabs
> - after you press record, the Flow recorder in the tab you record
> - when a flow runs (started by you or a routine you allowed), the Flow player
> - when you choose to pick a part of a page to watch, the picker
> - when you save selected text from the menu, a read of the selection and a
>   short notice with Undo (the notice also shows after "Block This Site")
>
> No remote code is loaded.

**storage**
> Keeps settings, widgets, notes, the block list, watched pages, Flows, caches
> and sign-in tokens on your device. If you turn on Google sync, your settings
> and your own content are also copied to a hidden app folder in your Google
> Drive.

**tabGroups**
> A routine can open several sites at once. This permission lets the extension
> put those tabs in one named group.

**tabs**
> Used to find open tabs (to put scripts back, to search open tabs from the
> search bar), to know the tab in front (daily limits, look-away breaks, the
> popup, Flow recording), to send media controls and Notch actions to the right
> tab and to open tabs for routines and Flows.

**topSites**
> Used to show your most-visited sites in the Top sites widget, in Focus Mode, in
> the Notch and as matches for what you type in search. The list is used on the
> device. What leaves the device is each site's hostname, to fetch its icon.

**unlimitedStorage**
> Room to keep the setup of each of your profiles (one per Google account) on the
> device while another one is in use.

## 3. Data usage

**Data types to tick in the dashboard:**

- **Authentication information:** passwords you type while recording a Flow (kept
  encrypted on the device) and Google and Spotify tokens.
- **Location:** rounded coordinates, for weather and sunrise times.
- **Web history:** site hostnames (for icons), top sites, the optional history
  search, watched pages and page addresses in Flows.
- **User activity:** clicks and typing during a Flow recording, and usage
  analytics.
- **Website content:** clips, watched pages and Flows.
- **Personally identifiable information:** your Google name, email and picture,
  shown in the app and kept on your device.

**How it is used:**

- **Kept on your device:** widget settings, notes, tasks, bookmarks, clips, the
  block list, watched pages, Flows, sign-in tokens and cached Google data.
- **Sent out to make a feature work:** rounded location; site hostnames (icons);
  what you type in search (suggestions from Google or DuckDuckGo); feed
  addresses, city names and stock symbols; Google sign-in codes and renewal
  tokens (through our API); your setup to your own Google Drive if sync is on.
- **Analytics:** which features are used, via PostHog, plus install and
  attribution analytics (see below).
- **Sold to third parties:** ❌ No
- **Used for targeted advertising / ad targeting:** ❌ No
- **Used for anything unrelated to the extension's core function:** ❌ No
  (usage analytics are used only to understand which features people find useful)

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

**Flows:** nothing is recorded until you press record. It then records one tab
until you stop. A recording keeps your clicks, the text you type, your passwords, your
choices and page addresses. Fields it recognizes as card numbers, one-time codes,
PINs or secret keys are not read. A saved flow's steps and details are encrypted
on your device. Until you save, the recording sits in the browser's memory-only
session storage. Flows are never synced and never sent to us, and an exported
flow file holds no passwords or typed text. To delete them: delete a flow in
Settings, Flows, use "Reset all settings" in Settings, Accounts & data or remove
the extension.

**Fonts:** the new tab and the popup load Google Sans from
`fonts.googleapis.com`.

**Local MCP bridge:** off by default. When the user turns on AI access
(Beta), the local bridge (`undistracted-me-mcp`, run by the user on their own
machine) offers tools to an AI app over a loopback WebSocket. It pairs with a
locally generated token, connects only to `localhost` and sends nothing to our
servers. What a tool reads goes to the AI app the user connected. The remote MCP
server at `mcp.undistracted.me/mcp` does not log tool arguments or results.

## 4. Limited Use

> Undistracted Me's use and transfer of information received from Google APIs to
> any other app adheres to the Google API Services User Data Policy, including
> the Limited Use requirements. Its handling of user data also adheres to the
> Chrome Web Store User Data Policy, including the Limited Use requirements.
