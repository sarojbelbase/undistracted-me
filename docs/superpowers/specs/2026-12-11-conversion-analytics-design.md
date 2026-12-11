# Conversion + retention analytics: design

Date: 2026-12-11. Status: approved direction (option A: welcome tab on first install).

## Why

Extension users fell from 122 to 111 and we cannot say why. PostHog is in place but
is wired so it cannot answer the questions that matter:

| Gap found in the audit | Evidence |
|---|---|
| Landing sends nothing | `deploy-landing.yml` never passes `PUBLIC_POSTHOG_KEY`: zero landing `$pageview` in 90 days |
| Web app / demo blocked | app `_headers` CSP `connect-src` lacks `us.i.posthog.com`: 1 web user in PostHog |
| No landing → install link | store strips referrer; extension mints its own random id |
| No uninstall signal | `setUninstallURL` never called |
| Firefox consent ignored | `technicalAndInteraction` is optional in the manifest but never checked |
| `widget_removed` is polluted | `commitTour()` bulk-removes ~21 widgets: 20+ users "removed everything" in one minute |
| Onboarding blind spot | 71 saw the Quick Tour, 14 finished, 4 skipped, 53 vanished; no step data |

## Goals

1. Know the acquisition source of every visitor and install (UTM, referrer, AI
   assistants, Product Hunt, Reddit, LinkedIn, Instagram, stores) plus a
   self-reported "where did you find us?".
2. One anonymous person in PostHog spans landing visit → install → in-app usage →
   uninstall (+ reason).
3. Know what a person tried before leaving (events carry version, browser,
   days since install).
4. Store dashboards (CWS, AMO) get UTM-tagged inbound links for free per-source
   install counts.

## Non-goals / anti-goals

- No PII: no email, no names, no URLs visited, no widget content. Ids stay random.
- No new vendor, no new runtime dependency. PostHog stays the single tool;
  Cloudflare Web Analytics stays as a cookieless sanity counter.
- No session recording in the extension. No tracking when Firefox consent is off.
- Never break the app: every telemetry path is try/catch, best effort.

## Approaches considered

- **A. Welcome tab on install (chosen).** SW opens `undistracted.me/welcome?iid=…`
  once on `reason === 'install'`. Same browser, so the landing's PostHog
  anonymous person is merged into the install id via `posthog.identify(iid)`.
  Full journey per person, plus a self-reported source question.
- B. In-extension "where did you find us?" only: no stitching to the landing visit.
- C. Swap PostHog for GA4/Mixpanel/Umami: does not fix the wiring, loses history.

## Shared contract (both sides MUST match exactly)

### Install id
- Canonical in the extension: `chrome.storage.local["um_install_id"]`.
  Created by the service worker in `onInstalled` if missing; the page reads it
  from there first, falls back to / migrates the existing localStorage
  `um_install_id` (existing installs already have one in localStorage: if
  chrome.storage has none, copy localStorage's into chrome.storage).
- Web app: localStorage `um_install_id` as today.
- Format unchanged: `${Date.now().toString(36)}-${random8}`.

### Install date
- `chrome.storage.local["um_install_date"]` = epoch ms, set once on install
  (for existing installs: set on first SW start if missing, flagged
  `um_install_date_estimated: true`).

### Browser code
`chrome | brave | edge | opera | vivaldi | firefox | other`
(Brave via `navigator.brave`, else UA-CH brands, else UA string).

### Welcome URL (opened once, reason === 'install' only)
`https://undistracted.me/welcome?iid=<id>&v=<version>&b=<browser>`
On Firefox without `technicalAndInteraction` consent: open
`https://undistracted.me/welcome?b=firefox&v=<version>` (no iid).

Revision (owner request): show the welcome tab only when the source is unknown.
Chromium opens it in the background with `x=<extension id>`; the page replies
`UM_WELCOME { known }` via `externally_connectable` and the SW closes it (known)
or focuses it (unknown, or no reply within 30s). Firefox: foreground, question
hidden when known. Landing links into the web app add `ph_did` so the web app
adopts the landing's anonymous id.

### Uninstall URL (`chrome.runtime.setUninstallURL`, max 1023 chars)
`https://undistracted.me/uninstalled?iid=<id>&v=<version>&b=<browser>&d=<daysSinceInstall>&o=<opens>&w=<widgetCount>&t=<tour>`
- `t` = `done | skip | seen | none` (Quick Tour outcome).
- `o`, `w` come from `chrome.storage.local["um_usage_snapshot"]` =
  `{ opens, widgets, tour, lastOpen }`, written by the page on each app open
  (debounced, cheap). The SW recomputes and re-sets the URL on startup, on
  install/update and on `chrome.storage.onChanged` for that key.
- Firefox without consent: no `iid`, `o`, `w`, `t` (only `v`, `b`, `d`).

### Events (PostHog)
Extension / web app (all events get super properties `app_version`, `browser`,
`platform`, `days_since_install`, `install_week` (ISO `YYYY-Www` of install date)):
- `app_opened` (existing)
- `widget_added|removed|duplicated` + new `source: 'user' | 'tour'`
- `quick_tour_step_viewed { variant, step, index }` (new)
- `quick_tour_completed|skipped` (existing)

Landing (`undistracted.me`):
- `$pageview` (default) with first-touch super props
  `ft_source, ft_medium, ft_campaign, ft_referrer, ft_landing_path`
  (register_once + `$set_once` on the person).
- `install_cta_clicked { store: chrome|firefox|edge|brave|opera|vivaldi|web, placement, ft_source }`
- `/welcome`: `extension_installed { version, browser }` after `identify(iid)`;
  `install_source_reported { answer, other_text? }` + person `$set_once`
  `self_reported_source`.
- `/uninstalled`: `extension_uninstalled { version, browser, days, opens, widgets, tour }`
  after `identify(iid)` when iid present; `uninstall_survey_submitted
  { reasons: string[], competitor?, details? }` (details trimmed to 500 chars).

### First-touch source classification (landing)
Priority: `utm_source` → known referrer host → `direct`.
Referrer map: `chatgpt.com|chat.openai.com → chatgpt`, `perplexity.ai → perplexity`,
`gemini.google.com → gemini`, `claude.ai → claude`, `copilot.microsoft.com → copilot`,
`producthunt.com → producthunt`, `reddit.com → reddit`, `linkedin.com|lnkd.in → linkedin`,
`instagram.com|l.instagram.com → instagram`, `facebook.com|l.facebook.com → facebook`,
`t.co|x.com|twitter.com → x`, `news.ycombinator.com → hackernews`,
`google.* → google`, `bing.com → bing`, `duckduckgo.com → duckduckgo`,
`chromewebstore.google.com → chrome_web_store`, `addons.mozilla.org → amo`,
`github.com → github`, `alternativeto.net → alternativeto`, else the bare host.
Medium: utm_medium, else `ai` for assistants, `social`, `search`, `referral`, `none`.

### Store link decoration
Every landing link to Chrome Web Store / AMO / app.undistracted.me gets
`utm_source=<ft_source>&utm_medium=<ft_medium>&utm_campaign=landing_<placement>`
(each value ≤ 40 chars: AMO limit). Existing utm on the link is kept.

## Ownership (parallel work, disjoint files)

- **App/extension (Sonnet):** `app/utilities/telemetry/*`, `app/bg.js`,
  `app/constants/storageKeys.js`, `app/store/useWidgetInstancesStore.js`,
  `app/components/QuickTour/*`, `app/App.jsx` (snapshot write only),
  `tests/unit/*` for these.
- **Landing (Sonnet):** `landing/src/layouts/BaseLayout.astro`,
  `landing/src/pages/welcome.astro`, `landing/src/pages/uninstalled.astro`,
  `landing/src/lib/attribution.js` (+ tests if landing has a runner), sitemap/robots
  exclusion, landing install CTAs.
- **Mechanical (Haiku):** `.github/workflows/deploy-landing.yml` env, app
  `_headers` CSP, privacy policy text (`publish/PRIVACY.md`,
  `landing/public/pp-and-tos.*`, `landing/src/components/Privacy.astro`),
  `.env.example`, `.docs/CONTEXT.md`, `.docs/MARKETING-NEXT-STEPS.md`.

## Left to the builder
Visual layout of `/welcome` and `/uninstalled` (must use the landing's existing
design tokens and components, light + dark, keyboard accessible).
