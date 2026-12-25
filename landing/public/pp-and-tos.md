# Privacy Policy & Terms of Service: Undistracted Me

Undistracted Me is a free, open-source new-tab extension for Chrome and Firefox. This is a machine-readable summary; the full legal text is at https://undistracted.me/pp-and-tos.

## What we collect

Nothing personal. We do not operate a user database, do not collect your name or email and do not track your browsing history. All widget configuration stays in your browser's local storage. Apart from the requests a feature makes to get its content (weather, photos and the hostname of a site so its icon can be shown), the only data that leaves your device is anonymous, aggregate usage analytics sent to PostHog (US-hosted): which widgets you add and use, and a random install id (generated on your device, not derived from personal data) used to count installs and understand feature retention. Never your notes, tasks or browsing history.

On first install the extension loads a welcome page on undistracted.me in a background tab and links that visit to your install id. If the site already knows which link brought you there, the tab closes on its own; otherwise it comes to the front and asks, optionally, where you found us. Links from the website into the web app carry the website's anonymous analytics id so both count as one visitor. When you uninstall, your browser opens undistracted.me/uninstalled with your install id, extension version, browser, days since install, number of app opens, widget count and Quick Tour outcome, plus an optional survey on why you left. The undistracted.me website uses the same PostHog service for anonymous page-view and link-click analytics, and records which site or campaign referred a visitor (UTM tags and the referrer host only).

No names, emails, browsing history, notes or widget content are collected, and data is never sold or used for ads. On Firefox, all of this respects your "technical and interaction data" choice: turning it off disables it.

## Data storage

- Sensitive data (Google events, contacts and OAuth tokens) is sandboxed in `chrome.storage.local`, inaccessible to other websites.
- Less sensitive UI preferences use standard `localStorage`.
- Everything stays on your device unless you enable a feature that talks to a third-party service.

## Optional browser history permission

Off until you turn on "Browser history" in Settings, Focus Mode, when your browser asks you. It is used to show pages from the last 90 days that match what you type in search. They are read on your device and never stored or sent. Turning it off gives the permission back.

## Unread mail (off by default)

Off until you turn it on for a profile in Settings, Profiles. Google is asked for the "See and edit your email labels" permission only then, never when you sign in. We read only the number of unread conversations in your inbox or in all mail, never a mail, a sender or a subject. The number stays in your browser's local storage, one entry per profile, and is never synced. Turning it off, signing out or removing the profile deletes it. If you remove the permission on Google's page, it stays off.

## Third-party services

- Google (Calendar, Contacts, Tasks, Drive and, for unread mail, Gmail) and Spotify are contacted only when you enable and use the corresponding feature.
- A location fallback (`ipapi.co`) and weather/photo/stock providers may be contacted for specific widgets.
- The remote MCP server at mcp.undistracted.me logs only tool-call counts, never the arguments or results. When a tool needs data from an upstream it may call a third party: a Nepali calendar data source, a holidays dataset or a NEPSE provider. The opt-in local bridge runs entirely on your device, pairs with a token generated locally at `~/.undistracted-me/token`, connects only to localhost and sends nothing to our servers.

## Contact

Questions, concerns or data requests: hello@undistracted.me
