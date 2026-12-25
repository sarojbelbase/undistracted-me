# Privacy Policy & Terms of Service: Undistracted Me

Undistracted Me is a free, open-source new-tab extension for Chrome and Firefox. This is a machine-readable summary; the full legal text is at https://undistracted.me/pp-and-tos.

## What we collect

We do not operate a user database, do not collect your name or email and do not track your browsing history. Your setup stays in your browser, or also in your own Google Drive if you turn on sync. Features send out what they need to work (see below). What we collect about your use is anonymous usage analytics sent to PostHog (US-hosted): which features you use, basic browser and screen details and a random install id (generated on your device, not derived from personal data) used to count installs and understand feature retention. Never your notes, tasks or browsing history.

On first install the extension loads a welcome page on undistracted.me in a background tab and links that visit to your install id. If the site already knows which link brought you there, the tab closes on its own; otherwise it comes to the front and asks, optionally, where you found us. Links from the website into the web app carry the website's anonymous analytics id so both count as one visitor. When you uninstall, your browser opens undistracted.me/uninstalled with your install id, extension version, browser, days since install, number of app opens, widget count and Quick Tour outcome, plus an optional survey on why you left. The undistracted.me website uses the same PostHog service for anonymous page-view and link-click analytics, and records which site or campaign referred a visitor (UTM tags and the referrer host only).

No names, emails, browsing history, notes or widget content are collected, and data is never sold or used for ads. On Firefox, all of this respects your "technical and interaction data" choice. With it off, no usage analytics or install id are sent, and the welcome and uninstall pages get only the extension version, your browser and, on uninstall, the days since install.

On Firefox, the add-on declares bookmarks, browsing activity, location and search terms as required data. Sign-in data (authentication information) is optional and Firefox asks for it when you click to sign in with Google or Spotify. Technical and interaction data is optional too.

## Data storage

- Google events, contacts and sign-in tokens are kept in `chrome.storage.local`, which other websites cannot reach. Google Tasks are cached in the browser's session storage.
- UI preferences use standard `localStorage`.
- Your data stays on your device unless a feature needs to send it, as listed here.

## Location

The new tab uses your location for local weather and for sunrise and sunset times. Coordinates are rounded to 2 decimals (about 1 km) on your device, then sent to our API (api.undistracted.me), which passes them to Open-Meteo for the weather and to Nominatim (OpenStreetMap) for the place name. The last location is kept on your device. If the browser gives no location, an IP location service is asked (free.freeipapi.com; on the website ipapi.co first).

## Search suggestions, fonts and site icons

- While you type in search, the text goes to Google or DuckDuckGo for suggestions. "Web suggestions" in Settings, Focus Mode turns this off for the Focus Mode search bar.
- The new tab and the popup load the Google Sans font from fonts.googleapis.com.
- To show a site's icon, its hostname is sent to our API, which asks Google, DuckDuckGo or Icon Horse. The toolbar popup asks Google directly and the extension asks Icon Horse directly if our API fails.

## Web pages you visit

The extension has access to all websites. A small bar (the Notch) runs on http and https pages and reads the page address and title and your selected text when you use it. The page watcher loads the pages you add, without your cookies. The watch list and the block list are never synced.

## Flows (recorded steps)

Flows records what you do in one tab, only after you press record and until you stop: clicks, the text you type, passwords, choices and page addresses. Fields it recognizes as card numbers, one-time codes, PINs or secret keys are not read. A saved flow's steps and details are encrypted on your device. Until you save, the recording sits in the browser's memory-only session storage. Flows are never synced and never sent to us. An exported flow file holds no passwords or typed text. To delete: delete a flow in Settings, Flows, use "Reset all settings" in Settings, Accounts & data or remove the extension.

## Optional browser history permission

Off until you turn on "Browser history" in Settings, Focus Mode, when your browser asks you. It is used to show pages from the last 90 days that match what you type in search. They are read on your device and never stored or sent. Turning it off gives the permission back.

## Unread mail (off by default)

Off until you turn it on for a profile in Settings, Profiles. Google is asked for the "See and edit your email labels" permission only then, never when you sign in. We read only the number of unread conversations in your inbox or in all mail, never a mail, a sender or a subject. The number stays in your browser's local storage, one entry per profile, and is never synced. Turning it off, signing out or removing the profile deletes it. If you remove the permission on Google's page, it stays off.

## Third-party services

- Your Google account data (Calendar, Contacts, Tasks, Drive and, for unread mail, Gmail) and Spotify are contacted only when you enable and use the corresponding feature. Google also serves the font, site icons and search suggestions, as above.
- Weather, city search, RSS feeds, stocks, jokes and photos go through our API or our media server. Stock symbols reach nepalipaisa.com, merolagani.com or Yahoo Finance.
- The remote MCP server at mcp.undistracted.me does not log tool arguments or results. When a tool needs data from an upstream it may call a third party: a Nepali calendar data source, a holidays dataset or a NEPSE provider. The opt-in local bridge runs on your device, pairs with a token generated locally at `~/.undistracted-me/token`, connects only to localhost and sends nothing to our servers. What it reads goes to the AI app you connect.

## Google user data (Limited Use)

Google user data is read from Google over HTTPS and is not sent to our servers. Google sign-in codes and renewal tokens pass through our API, which adds the client secret and does not store them. Undistracted Me's use and transfer of information received from Google APIs to any other app adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements. Its handling of user data also adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Contact

Questions, concerns or data requests: hello@undistracted.me
