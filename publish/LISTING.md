# Store Listing: Undistracted Me

Copy-paste reference for the Chrome Web Store and Firefox AMO dashboards.
The package is uploaded via CLI (`bun run publish:chrome` / `publish:firefox`);
**these text fields are entered manually in each store's developer dashboard** -
the store APIs do not set name / description / category / screenshots.

---

## Chrome Web Store (developer dashboard)

| Field | Value |
|---|---|
| Name | `Undistracted Me: Focus New Tab & Site Blocker` |
| Category | **Productivity** |
| Developer website | `https://undistracted.me` |
| Privacy policy URL | `https://undistracted.me/pp-and-tos` |
| Short description | `Block distracting sites, clip what you find and focus. A free, open-source new tab. No account.` (96 chars) |

### Detailed description

```
Undistracted Me replaces your new tab with a calm, distraction-free dashboard: so the first thing you see is quiet, not noise. Block the sites that pull you in, clip the text worth keeping, then start a Pomodoro timer or drop into Focus Mode, a full-screen cinematic clock built for deep work: with your Google Tasks right there.

✦ Block what distracts you
• Site blocking: block any site for a set time or permanently, from Settings
• Your blocklist is never synced. To show a site's icon, its name is sent to an icon service
• The extension asks for access to all websites at install. Blocking, the Notch (a small bar on the sites you visit), page watching and Flows need it

✦ Clip what you find
• Web clipper: select text on any page, right-click "Save to Pocket" and it lands on your new tab
• Auto-sorted by type and website, with folders, search and offline access

✦ Repeat what you do
• Flows: press record, do a task in a tab and run it again later
• A recording keeps your clicks, the text you type and your passwords. Saved flows are encrypted on your device and never synced or sent to us
• Fields it recognizes as card numbers or one-time codes are not recorded

✦ What's inside
• Focus Mode: a full-screen cinematic clock with optional rain and ambient sounds
• Pomodoro timer: focus and break sessions that keep you in a rhythm
• Google Tasks: see and check off your to-dos without leaving the new tab
• Quiet widgets: notes, weather, calendar, world clock, media controls, RSS news, daily quote and more, all optional and drag-and-drop
• Themes: light, dark and auto modes with accent colors
• Quick access: your top sites and bookmarks, one click away

✦ Private by design
• No account required and no ads
• Anonymous usage analytics: which features you use, with a random install id. Never your notes, tasks or browsing history
• Google and Spotify tokens are stored on your device. Google sign-in passes through our server, which does not store them
• Free and open source (MIT)

✦ For Nepali users
• Bikram Sambat (Nepali) calendar with festivals and tithis alongside the Gregorian date
• NEPSE stock watchlist

✦ AI connections (Beta)
• Connect AI apps like Claude or Cursor to Undistracted Me with MCP
• Remote tools read Nepali dates and holidays
• Local tools for blocked sites, Pocket, events, profiles and subscriptions are off by default
• What they read goes only to the AI app you connect, which may send it to its own servers

Undistracted Me → https://undistracted.me
Web app → https://app.undistracted.me
Source code → https://github.com/sarojbelbase/undistracted-me
Feedback → https://forms.gle/7vf4VGrB9Loz8hB76
```

### Screenshots + promo tiles

| Field | File (in `chrome/`) |
|---|---|
| Screenshot 1 | `screenshots/01_site_blocking.png` |
| Screenshot 2 | `screenshots/02_web_clipper.png` |
| Screenshot 3 | `screenshots/03_focus_mode.png` |
| Screenshot 4 | `screenshots/04_dashboard_light.png` |
| Screenshot 5 | `screenshots/05_dashboard_dark.png` |
| Small promo tile (440×280) | `promo/small_promo_440x280.png` |
| Marquee (1400×560, optional) | `promo/marquee_1400x560.png` |

All screenshots are exactly **1280×800, 24-bit PNG, no alpha** (meets CWS
requirement). Promo tiles are **440×280** and **1400×560**.

---

## Firefox AMO (addons.mozilla.org)

Category → **Productivity**.

### Summary (short description)

```
Block distracting sites, clip what you find and focus. A free, open-source new tab. No account.
```

### Description

```
Undistracted Me replaces your new tab with a calm, distraction-free dashboard: the first thing you see is quiet, not noise. Block the sites that pull you in, clip the text worth keeping, then start a Pomodoro timer or drop into Focus Mode, a full-screen cinematic clock built for deep work: with your Google Tasks right there.

✦ Block what distracts you
• Site blocking: block any site for a set time or permanently, from Settings
• Your blocklist is never synced. To show a site's icon, its name is sent to an icon service
• The extension asks for access to all websites at install. Blocking, the Notch (a small bar on the sites you visit), page watching and Flows need it

✦ Clip what you find
• Web clipper: select text on any page, right-click "Save to Pocket" and it lands on your new tab
• Auto-sorted by type and website, with folders, search and offline access

✦ Repeat what you do
• Flows: press record, do a task in a tab and run it again later
• A recording keeps your clicks, the text you type and your passwords. Saved flows are encrypted on your device and never synced or sent to us
• Fields it recognizes as card numbers or one-time codes are not recorded

✦ What's inside
• Focus Mode: a full-screen cinematic clock with optional ambient sounds
• Pomodoro timer: focus and break sessions that keep you in a rhythm
• Google Tasks: check off to-dos without leaving the new tab
• Quiet widgets: notes, weather, calendar, world clock, media controls and more, all optional and drag-and-drop
• Themes: light, dark and auto modes with accent colors
• Quick access: top sites and bookmarks

✦ Private by design
• No account required and no ads
• Anonymous usage analytics, only if you allow technical and interaction data. Never your notes, tasks or browsing history
• Google and Spotify tokens are stored on your device. Google sign-in passes through our server, which does not store them
• Free and open source (MIT)

✦ For Nepali users
• Bikram Sambat (Nepali) calendar with festivals and tithis
• NEPSE stock watchlist

✦ AI connections (Beta)
• Connect AI apps like Claude or Cursor with MCP
• Remote tools read Nepali dates and holidays
• Local tools for blocked sites, Pocket, events, profiles and subscriptions are opt-in and off by default
• What they read goes only to the AI app you connect, which may send it to its own servers

Undistracted Me → https://undistracted.me
Web app → https://app.undistracted.me
Source code → https://github.com/sarojbelbase/undistracted-me
Feedback → https://forms.gle/7vf4VGrB9Loz8hB76
```

### Screenshots

| Field | File (in `firefox/`) |
|---|---|
| Screenshot 1 | `screenshots/01_site_blocking.png` |
| Screenshot 2 | `screenshots/02_web_clipper.png` |
| Screenshot 3 | `screenshots/03_focus_mode.png` |
| Screenshot 4 | `screenshots/04_dashboard_light.png` |
| Screenshot 5 | `screenshots/05_dashboard_dark.png` |

- Extension ID (gecko): `{1071d037-0f17-4c92-b06c-704050d2e2c3}`: pinned in
  `public/manifest.json` `browser_specific_settings.gecko.id`, so uploads land
  as version updates to this same listing.
- AMO does not use the Chrome promo tiles; screenshots only.

---

## Screenshot captions

Five themed captions (max 8 words each) for the store screenshot slots, leading
with the two headline features. Captured via
`tests/playwright/specs/store-screenshots.spec.js`.

| Theme | Caption |
|---|---|
| Site blocking | Block any site for a timer or always |
| Web clipper | Clip and save text from any page |
| Focus Mode | Full-screen cinematic clock for deep focus |
| Dashboard (light) | A calm dashboard of quiet widgets |
| Dashboard (dark) | Light, dark and auto themes |
