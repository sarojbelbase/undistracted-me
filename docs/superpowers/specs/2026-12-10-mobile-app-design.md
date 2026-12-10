# Undistracted Me Mobile: Ecosystem Architecture, Cost & Plan

**Design doc** · 2026-12-10 · Author: OpenCode (DeepSeek V4 Pro)
**Status:** Draft for review. Nothing here is built until you approve it.

---

## 1. Intent and why

Undistracted Me today lives only on the desktop: a Chrome/Firefox new-tab page
with Focus Mode and a draggable widget Dashboard. Its data already syncs across
desktop browsers through Google Drive's `appDataFolder`. The idea in this
proposal is to reach phones: a native mobile app that shows the same widgets,
synced with the desktop, so a user's clock, calendar, tasks, countdowns and
occasions follow them onto their home screen. That turns a single-browser
extension into an ecosystem.

The real product argument: **a "glanceable personal dashboard" is a mobile
idea.** People glance at their phone home screen dozens of times a day. The
desktop new-tab page is a niche distribution channel (only Chrome and Firefox
desktop users, only when they open a tab). Mobile, especially home-screen
widgets, is where this product concept is strongest.

## 2. Is it the right move?

**Verdict: yes, but sequence it and pick your battle.**

- **Mobile is where the audience is.** This is a Nepali-date product. Nepal is
  mobile-first; the desktop-extension audience is a thin slice. An ecosystem
  (same data, both surfaces) is a genuine, defensible advantage over any
  single-surface widget app.
- **Home-screen widgets fit the product.** A dashboard you glance at is exactly
  what iOS WidgetKit and Android App Widgets are for. This is the rare case
  where "native widgets" is the product, not a nice-to-have.
- **The honest risk: competition and cost.** Hamro Patro and Nepali Patro own
  the "Nepali calendar app" mindshare in Nepal (millions of installs). Going
  head-to-head on "Nepali date + calendar" is a losing fight. The winnable wedge
  is the **focus / undistracted + synced personal dashboard** positioning, not
  the calendar itself. And native home-screen widgets are the most expensive
  mobile form: roughly three to four months before you learn whether anyone
  wants it.
- **The tension you chose is real:** custom backend + free-to-users means you
  carry the infrastructure bill every month. That is fine at this scale, but it
  is a commitment, not a footnote. (Details in §9.)

**Recommendation.** Do it, in two acts:

1. **Act 1 (validate cheaply):** backend sync + Expo app + the in-app dashboard
   with sign-in. This proves demand and is the fastest way to a usable mobile
   app.
2. **Act 2 (differentiate):** native home-screen widgets on iOS and Android for
   a short list of glanceable widgets.

Do not port all 22 widgets to mobile on day one. Ship roughly six glanceable
widgets first, then expand.

## 3. Goals, non-goals, anti-goals

**Goals**

- A native iOS and Android app that signs in with Google and syncs widget data
  with the desktop extension through a custom backend.
- True home-screen widgets (iOS WidgetKit, Android App Widgets) for the most
  glanceable widgets.
- One data model, shared across extension, iOS and Android.

**Non-goals (for now)**

- A web/PWA version of the dashboard (the extension already covers desktop).
- Billing, subscriptions or premium tiers. Free, grow-users-first.
- Replacing the extension. It stays the desktop surface.

**Anti-goals (this would be a failure even if it technically works)**

- Two divergent data models (mobile drifting from the extension schema).
- A sync that needs the app open to keep widgets fresh, or that silently loses
  user data on merge.
- A Google sign-in that asks for scopes it does not use (store-review risk, and
  the user asked for this explicitly).

## 4. Constraints and realities

These shape every decision below.

1. **Home-screen widgets cannot do OAuth or arbitrary network calls.**
   iOS widgets render from an App Group container the host app fills; Android
   widgets are `RemoteViews` the host app pushes. The host app must do all
   auth and network work, write results to shared storage, and tell the OS to
   refresh. This is why the backend is the right long-term home for sync data:
   widgets will read a local snapshot, not hit the network.
2. **The sync model already exists.** `app/utilities/syncEngine.js` defines the
   data model, the merge rules and the divergence handling. Mobile should reuse
   the schema and merge semantics, not reinvent them.
3. **Google scopes must stay minimal.** Today the extension requests
   `calendar.readonly`, `contacts.readonly`, `tasks`, `userinfo.profile`,
   `userinfo.email` and `drive.appdata`. The mobile app adds a custom backend,
   so it needs `userinfo.email` + `userinfo.profile` for sign-in, plus any
   per-widget scope a widget actually uses. No more.
4. **The runtime is Preact, not React, and the codebase is web.** The mobile app
   cannot reuse the extension's UI components directly; it reuses the **data
   model, merge logic and design tokens**, ported to native.
5. **Cost discipline.** Free product, self-funded. Infrastructure must start at
   or near $0 and scale only with real usage.

## 5. Approaches considered

### 5.1 Mobile platform

| Approach | What it is | Tradeoff | Pick |
|---|---|---|---|
| **Expo (React Native)** | TypeScript/React Native via Expo, `expo prebuild` to drop into native | Reuses the JS/TS skills and design tokens; one codebase for iOS+Android; large ecosystem. Native widgets still need a small Swift and Kotlin layer. | **Pick** |
| Flutter | Dart, single codebase | Great, but a second language and no reuse of the team's TS/React thinking. | No |
| PWA / Capacitor | Web app wrapped native | Fastest and free, but home-screen widgets are weak or absent (iOS has no PWA widgets; Android is limited). Fails the core goal. | No |

**Call:** Expo (React Native) with `expo prebuild`. This keeps one TypeScript
codebase, reuses the team's skills and the `--w-*` design tokens, and still
lets us write real native widgets where the OS requires it.

### 5.2 Sync backend

| Approach | What it is | Tradeoff | Pick |
|---|---|---|---|
| **Cloudflare D1 + Workers** | A `users` table + shard store on D1, sync endpoints on Workers, Google ID-token verification | Stays on the infra you already run (`api.undistracted.me`); free tier (5 GB, 5M reads/day) is ample at launch; cheap beyond. You hand-build auth + sync. | **Pick** |
| Supabase | Postgres + Google OAuth + Realtime + Row-Level Security | Much less backend code, built-in auth and realtime push. But a new vendor, free tier pauses after a week of inactivity (bad for a public app), $25/mo at the next tier. | Alternative |
| Reuse Google Drive sync | The existing `appDataFolder` transport | Zero infra, zero signup beyond Google. But no shared "ecosystem" store, no future premium hooks, and it keeps the data model tied to a single vendor. | Fallback |

**Call:** Cloudflare D1 + Workers. It reuses the platform you already trust,
starts free, scales in pennies, and gives you the shared store an ecosystem
needs. Supabase is the faster-to-build alternative if you later want
realtime push and OAuth out of the box and are fine with $25/mo.

### 5.3 Auth

**Call:** Google Sign-In on both platforms, native SDKs
(`@react-native-google-signin/google-signin` on both iOS and Android). The SDK
returns an ID token; the backend verifies it against Google's token endpoint
and issues a short-lived session token. No passwords, no email+password flow.
This is the "custom signup mechanism" you asked for: Google is the identity
provider, the backend is the account record.

## 6. Target architecture

```
┌────────────────────┐        ┌────────────────────┐        ┌────────────────────┐
│  Desktop extension  │        │  iOS / Android app │        │  iOS / Android     │
│  (Preact, MV3)      │        │  (Expo / RN)       │        │  home-screen widget │
│                     │        │                    │        │  (SwiftUI / Remote)│
│  syncEngine.js      │        │  sync client (TS)  │        │                    │
└─────────┬───────────┘        └─────────┬───────────┘        └─────────┬───────────┘
          │  REST (session JWT)           │  REST (session JWT)           │  read local
          ▼                                ▼                               │  snapshot
┌──────────────────────────────────────────────────────────────────────────▼──────────┐
│  Cloudflare Workers / Pages Functions  (api.undistracted.me)                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐  │
│  │ auth/verify  │  │ sync/pull    │  │ sync/push    │  │ rate limit, CORS, logs   │  │
│  │ (Google ID   │  │  (merge)     │  │  (merge)     │  │                          │  │
│  │  token)      │  │              │  │              │  │                          │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────────────────────────┘  │
│         └─────────────────┴─────────────────┴──────────────────────────────────────┘  │
│  Cloudflare D1: users, shards (settings/layout/data/focus/pocket/profiles), devices   │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

**Data flow for a widget refresh:**

1. Host app (on launch, on a timer, or on push) calls `sync/pull` with its
   session token and last-seen state.
2. Backend merges shards (same merge semantics as `syncEngine.js`) and returns
   the reconciled snapshot.
3. Host app writes the snapshot to shared storage (iOS App Group /
   Android shared prefs or a file).
4. Host app triggers the OS widget refresh (iOS `WidgetCenter.reloadTimelines`,
   Android `AppWidgetManager.updateAppWidget`).
5. The widget renders from the local snapshot. It never touches the network or
   OAuth.

## 7. Data model and sync design

Reuse the extension's schema rather than invent a new one. The existing sync
engine (schema v4) shards state into six named shards:

- `settings` — user preferences
- `layout` — widget instances and their grid positions
- `data` — events, bookmarks, countdowns, notes index
- `focus` — Focus Mode state
- `pocket` — Pocket-like saved items
- `profiles` — user profiles

**On the backend (D1):**

- `users` — `google_sub` (PK), email, display name, created/updated.
- `shards` — `user_id`, `shard` (one of the six names), `version`, `data`
  (JSON), `updated_at`. One row per user per shard.
- `devices` — `user_id`, `device_id`, `platform` (chrome/firefox/ios/android),
  `last_seen` — for the device registry the sync engine already keeps.

**Merge semantics:** per-item, per-field last-write-wins on element sets, with
tombstones for deletions. Port the engine's merge functions
(`mergeElementSets`, `mergeArrayKey`, `mergeSettingsKey`,
`mergeWidgetInstancesKey`, etc.) to a shared, framework-free TypeScript module
so extension and mobile stay in lockstep. One canonical module, not two copies.

**Sync cadence:** not continuous. On the extension it is daily plus manual with
a 5-minute throttle. Mobile mirrors this: push on change, pull on app
foreground and on a light timer for widget refresh. This keeps D1 reads cheap.

**What does NOT sync** (stays device-local, same as the extension): pomodoro
history and active timers, weather cache, curated photo cache, RSS item cache,
location, auth tokens, the Google Calendar/contacts cache, expense. Only user
content syncs.

## 8. Mobile widget scope and Google scopes

Two surfaces: the **in-app dashboard** (host app, near-parity with the
extension) and the **home-screen widgets** (glanceable subset).

### 8.1 Home-screen widgets (Phase 1, six widgets)

1. Clock (Focus-Mode-style time, Nepali + Gregorian)
2. Date (today's Nepali + Gregorian date)
3. Calendar (next N events, from Google Calendar)
4. Tasks (next N overdue/due tasks)
5. Countdown (nearest countdown)
6. Occasions (next birthday / anniversary, from Google Contacts)

### 8.2 In-app dashboard (near-parity)

Clock, date, progress, events, calendar, countdown, notes, bookmarks,
quick access, media (Spotify), stock (NEPSE), occasions, daily content, RSS,
pocket, tasks. Expense, pomodoro, watcher and subscriptions follow later (they
are less glanceable and more stateful).

### 8.3 Google scopes per feature

| Feature / widget | Scope required | Notes |
|---|---|---|
| Sign-in (all users) | `userinfo.email`, `userinfo.profile` | identity only; no sensitive scope |
| Calendar, events widget | `calendar.readonly` | read events |
| Occasions widget | `contacts.readonly` | read birthdays/anniversaries |
| Tasks widget | `tasks` | read/write tasks |
| Sync (custom backend) | none extra | data lives on D1, not Drive |
| `drive.appdata` | **drop for mobile** | only the extension's Drive-sync transport needs it |

The backend issues its own session token after verifying the Google ID token;
per-widget Google scopes are requested only when that widget is enabled. This
keeps the OAuth consent screen minimal and reduces App Store / Play review
friction.

## 9. Cost model

### 9.1 One-time and fixed

| Item | Cost |
|---|---|
| Apple Developer Program | $99 / year |
| Google Play Console | $25 one-time |
| Domain (undistracted.me) | already held |

### 9.2 Infrastructure (custom backend, free product)

| Stage | Backend | Est. monthly cost |
|---|---|---|
| Launch (0–1k users) | Cloudflare D1 + Workers free tier | **$0** |
| Growth (1k–50k) | D1 paid ($5/DB) + Workers paid | **$5–15/mo** |
| Scale (50k+) | D1 + R2 + KV caching | $20–60/mo |

Alternative (Supabase): $0 at launch, then **$25/mo** at Pro. The Cloudflare
path is cheaper at every stage below 50k users and reuses existing infra.

The cost of "free to users" is therefore roughly **$0–15/mo for the first
year**, then ~$25/mo as you cross Supabase-tier scale. This is a modest,
predictable bill, but it is permanent while the product is free.

### 9.3 AI assistance: DeepSeek vs Claude $20

The honest take: **the model is not the cost driver.** Your time, the Apple
fee and infra dominate. Both options are cheap enough that the choice is about
quality-per-dollar, not survival.

DeepSeek API is metered (Dec 2026):

| Model | Input / M | Output / M |
|---|---|---|
| `deepseek-flash` (V4.1) | $0.30 (peak) | $1.20 (peak) |
| `deepseek-v4-pro` | $0.66 | $1.98 |

Worked example for a heavy month of agentic coding (~40M input + 4M output
tokens): flash ≈ $17, pro ≈ $34, a 90/10 mix ≈ $19. A typical month
(10–15M input + 1.5M output) lands at roughly **$5–15 on flash**.

**Recommendation:** a $20/mo Claude Pro subscription is **sufficient** for the
thinking-heavy work (architecture, the tricky native widget code, review),
and it pairs well with your existing DeepSeek routing for the mechanical bulk
(porting data models, wiring, tests) at near-zero marginal cost. Best-value
combo: **Claude for the hard 20%, DeepSeek for the mechanical 80%.** If budget
is the top priority, DeepSeek alone is entirely workable at $5–20/mo.

## 10. Time and roadmap

Solo developer, part-time. These are honest ranges, not optimistic ones.

| Phase | Work | Weeks |
|---|---|---|
| **0. Backend** | D1 schema, Google ID-token verify, `sync/pull` + `sync/push`, rate limit, the shared TS merge module | 1–2 |
| **1. App shell** | Expo scaffold, Google Sign-In, session handling, sync client | 2–3 |
| **2. In-app dashboard** | Port design tokens, grid, and the core widgets | 3–4 |
| **3. iOS widgets** | WidgetKit + App Group for the six Phase-1 widgets | 2–3 |
| **4. Android widgets** | App Widgets (`RemoteViews`) for the same six | 2–3 |
| **5. Store launch** | App Store review (widgets + Sign-In are finicky), Play listing | 1–2 |

**Total: roughly 11–17 weeks part-time (about 2.5–4 months).** Full-time, about
6–9 weeks. The in-app dashboard (Phases 0–2) is the first shippable milestone
at roughly 6–9 weeks; native widgets add the differentiation after.

## 11. Skills required

Available now (in this agent's registry), no install needed:

- `animate-expo` — React Native + Expo animation (Reanimated, Gesture Handler)
- `write-swift` — iOS WidgetKit and SwiftUI
- `mobile-native` — making the app feel native on the phone
- `gestures` — drag, swipe, sheet interactions
- `auth-implementation-patterns` — OAuth 2.0 / Google Sign-In
- `secrets-management` — Cloudflare secrets, .env handling
- `nodejs-backend-patterns` — Workers / Pages Functions
- `api-design-principles` — the sync REST API
- `gdpr-data-handling` — calendar/contacts PII handling
- `javascript-testing-patterns`, `e2e-testing-patterns` — the shared merge module

Recommended to install (mobile-specific, currently missing from the project's
`SKILLS.md` inventory):

- `react-native-architecture` — native app structure
- `react-native-design` — native UI / design tokens
- `mobile-android-design` — Android App Widgets (Kotlin / RemoteViews)
- `mobile-ios-design` — SwiftUI / WidgetKit idioms

## 12. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Widgets go stale if the app never opens | iOS timeline auto-refresh + Android periodic update + pull on app foreground |
| Merge bugs lose user data | Reuse the tested `syncEngine.js` semantics; property-based tests on the shared module |
| App Store / Play reject the OAuth or scopes | Minimal scopes (§8.3), no `drive.appdata`, standard Sign-In SDKs |
| Competing with Hamro Patro on "calendar" | Position on focus + synced dashboard, not the calendar |
| Free product + custom backend = permanent infra cost | Cloudflare free tier for as long as it holds; premium tier later if growth justifies |
| Two divergent data models drift apart | One shared, framework-free TS merge module used by extension and mobile |

## 13. Open questions

1. **Account / billing endgame:** free for now, but is a paid tier (sync
   history, more widgets, family sync) acceptable later? This changes the
   backend schema only slightly, but it is worth deciding early.
2. **Focus Mode on mobile:** does the cinematic Focus Mode clock come to the
   phone app, or is mobile dashboard-only? It affects Phase 2 scope.
3. **iOS-first or both platforms at launch?** Both is the plan; iOS has the
   more forgiving home-screen-widget model, so a lean iOS-first launch is
   worth considering if time is tight.

## 14. Plan (skeleton)

This becomes a full `writing-plans` plan once you approve the design:

1. Extract the sync schema + merge logic into a shared, framework-free TS
   module (`packages/sync-core`).
2. Stand up the D1 backend: schema, Google ID-token verification, sync
   endpoints, rate limiting.
3. Scaffold the Expo app, add Google Sign-In and a sync client that wraps
   `packages/sync-core`.
4. Port design tokens and build the in-app dashboard grid + core widgets.
5. Add iOS WidgetKit extension + App Group, then the Android App Widgets.
6. Store submission and a public landing update.

---

*Approval of this document covers the approach (Expo + Cloudflare D1 +
Google Sign-In) and the roadmap. Nothing is built until you approve it. The
next step after approval is `writing-plans` to turn §14 into an executable
task list.*
