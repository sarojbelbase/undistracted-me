# Privacy Policy & Terms of Service: Undistracted Me

Undistracted Me is a free, open-source new-tab extension for Chrome and Firefox. This is a machine-readable summary; the full legal text is at https://undistracted.me/pp-and-tos.

## What we collect

Nothing personal. We do not operate a user database, do not collect your name or email and do not track your browsing history. All widget configuration stays in your browser's local storage. The only data that leaves your device is anonymous, aggregate widget-usage analytics (which widgets you add and use) to help towards feature retention which is sent to PostHog (US-hosted): a random install id plus the widget type, never your notes, tasks or browsing history. The undistracted.me website uses the same PostHog service for anonymous page-view and link-click analytics.

## Data storage

- Sensitive data (Google events, contacts and OAuth tokens) is sandboxed in `chrome.storage.local`, inaccessible to other websites.
- Less sensitive UI preferences use standard `localStorage`.
- Everything stays on your device unless you enable a feature that talks to a third-party service.

## Third-party services

- Google (Calendar, Contacts, Tasks, Drive) and Spotify are contacted only when you enable and use the corresponding feature.
- A location fallback (`ipapi.co`) and weather/photo/stock providers may be contacted for specific widgets.
- The remote MCP server at mcp.undistracted.me logs only tool-call counts, never the arguments or results. When a tool needs data from an upstream it may call a third party: a Nepali calendar data source, a holidays dataset or a NEPSE provider. The opt-in local bridge runs entirely on your device, pairs with a token generated locally at `~/.undistracted-me/token`, connects only to localhost and sends nothing to our servers.

## Contact

Questions, concerns or data requests: hello@undistracted.me
