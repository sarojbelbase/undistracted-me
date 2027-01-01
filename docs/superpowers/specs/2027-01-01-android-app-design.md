# Android app: design

**Date:** 2027-01-01. **Branch:** `feature-go-mobile`. **Code:** `mobile/`. **Package:** `me.undistracted.app`.

This replaces `2026-12-10-mobile-app-design.md`, an unapproved draft with Expo and a Cloudflare D1 backend. Kept from it: ask only for Google scopes a feature uses, never let the phone's data model drift from the extension's and build for Nepal first (phones are the main computer, many are mid range).

Read with:

- `mobile/docs/parity.md`: every feature, its data, its API calls and the checklist. **What** to build.
- `mobile/docs/design.md`: colors, type, icons and the widget drawing techniques. **How it looks.**
- This file: **how it is built.** Where the three disagree, this file wins. The known differences are in section 16.

Words used: **checked** means tried on 2027-01-01 in this repo's environment. **Assumed** means it still needs proof, and section 15 says how.

---

## 1. Goals

1. Every extension widget that can exist on Android is a home screen widget and looks right at any size the launcher gives it.
2. The app holds the records: expenses, events, tasks, notes, Pocket, subscriptions, countdowns, special days, routines, stocks and the rest. Add, edit and read them there, online or not.
3. What you change on the phone shows in the extension and the other way round, through the sync that exists today. No new backend.
4. Same look as the extension: Paper, Solid, Retro and a near Glass, the same accents, light, dark and auto.
5. Fast, and light on the battery. Section 9 has a budget we can measure.
6. A feature is done only when its tests, its pictures at all sizes and a QA pass agree (section 14).

### Not goals

- Notch, Flows, AI access and blocked sites. They need a browser. The app says so in plain words, as the extension does on the web.
- Writing events to Google Calendar. The extension only reads it.
- Arranging the desktop grid from the phone. The phone never writes the layout (`l/`).
- iOS, Wear OS, a web view of the extension, accounts of our own and usage tracking.
- Instant push from computer to phone. Drive cannot push to a phone without a server of ours. Section 9 says how late it can be.

### Must never happen

- A phone edit that deletes or overwrites something on the computer that the user did not touch.
- A field the phone does not know being dropped.
- A timer that wakes the phone to draw something.

---

## 2. Approaches considered

### App

| Way | Verdict |
|---|---|
| **Native Kotlin, Compose for the app, Glance for widgets** | **Chosen by the owner.** Best widgets, real background work and the smallest battery cost |
| Kotlin app that runs the extension's JS sync in a JS engine | Exact sync for free, but a JS engine in every widget refresh costs memory and start time. We keep the real JS as the test judge instead (section 13) |
| Expo, Capacitor or a Trusted Web Activity | Home screen widgets still need Kotlin, so two stacks for one app |

### Where synced data lives on the phone

| Way | Good | Bad |
|---|---|---|
| A. Copy the extension: text blobs per storage key, compared on each round (`recordEdits`, `toStorage`) | A line by line port | Rewrites whole lists for one edit, slow reads for widgets, and a broken read can look like a removal |
| **B. Store the sync registers themselves, one row each** | One edit is one row. Unknown fields and unknown tables stay by themselves. Nothing is ever found missing by mistake, a removal is always a real delete. Widgets read rows | The edit rules of `recordEdits` have to be written as operations and proven equal |

**Chosen: B.** The files in Drive are made of the same registers, so what we store is what we send. Section 5 lists the exact rules and section 13 proves them against the real JS.

### Widgets

| Way | Verdict |
|---|---|
| **Glance 1.2.0** with plain `RemoteViews` islands (`TextClock`, `Chronometer`) | **Chosen.** One layout language, can be tested to a picture on the JVM (checked) |
| Hand written `RemoteViews` for all 21 | Most control, about three times the code |
| One big bitmap per widget | Exact look, but no scrolling, poor for screen readers and heavy on memory |

**Size mode: `SizeMode.Exact`.** The launcher tells us the sizes it will use (usually two, portrait and landscape) and we lay out for exactly those. `Responsive` would build and send a layout for each of 6 to 10 sizes on **every** data update to save work on a resize, which happens once in months. Exact is less work per day and fits sizes nobody planned for, which is the owner's request.

---

## 3. Platform and libraries

Versions read from Google Maven, Maven Central and services.gradle.org on 2027-01-01. All are the newest stable ones. A throwaway project with the lines marked **P** compiled to a debug APK, ran Room and drew both a Compose screen and a Glance widget at three sizes to PNG on the JVM. So this set works together (checked).

| Thing | Version | |
|---|---|---|
| JDK | 21 | P |
| Gradle (by wrapper, **not** the system 8.14.9) | 9.9.4 | P |
| Android Gradle Plugin (has Kotlin built in) | 9.5.3 | P |
| Kotlin, Compose compiler plugin, serialization plugin | 2.5.0 | P |
| KSP | 2.3.16 | P |
| Compose BOM (ui 1.13.1, material3 1.5.0) | 2026.12.00 | P |
| activity-compose | 1.13.1 | P |
| core-ktx | 1.20.0 | P |
| core-splashscreen | 1.2.0 | |
| lifecycle | 2.11.1 | P |
| navigation3 | 1.2.2 | P |
| glance-appwidget | 1.2.0 | P |
| room | 2.8.5 | P |
| datastore-preferences | 1.3.0 | P |
| work-runtime | 2.12.0 | P |
| browser (Custom Tabs) | 1.10.0 | |
| play-services-auth (`AuthorizationClient`) | 22.0.0 | P |
| play-services-location | 21.4.0 | |
| media3-session (rain sound) | 1.11.2 | |
| okhttp, mockwebserver3 | 5.5.1 | P (okhttp) |
| kotlinx-serialization-json | 1.13.0 | P |
| kotlinx-coroutines | 1.11.0 | |
| coil-compose | 3.7.0 | P |
| jsoup (Page Watcher) | 1.24.1 | |
| profileinstaller | 1.4.1 | |
| junit 4.13.2, androidx.test core 1.7.0, ext-junit 1.3.0 | | P |
| robolectric | 4.18.1 | P |
| roborazzi | 1.85.0 | P |
| turbine | 1.2.1 | |
| kotest-property | 6.3.0 | |
| benchmark-macro | 1.5.0 | |

**SDK levels**

- `compileSdk` **37.1**. Compose ui 1.13.1 refuses less (`minCompileSdk=37`, minor 1, read from its metadata). **The machine has only platform 36 today.** It also needs `platforms;android-37.1`, which downloads fine from here.
- `targetSdk` 36. Tests run on Robolectric SDK 36.
- `minSdk` 26 (Android 8). It gives `java.time`, adaptive icons and variable fonts with no extra library.

**Left out on purpose:** Hilt and Koin (a small hand written graph starts faster and is enough), Retrofit and Ktor (OkHttp with a few functions), Room 3 (new, no gain for us), Credential Manager (section 6), EncryptedSharedPreferences (deprecated) and any analytics.

Maven Central answered some requests here with 429. Agents share one `GRADLE_USER_HOME`, never clean it and retry with a pause.

---

## 4. Modules

```
mobile/
  settings.gradle.kts, build.gradle.kts, gradle/libs.versions.toml, gradlew
  docs/                 parity.md, design.md
  tools/                bun scripts: shared data, sync fixtures, icons, pen frames, a JS device for tests
  core/sync/            pure Kotlin. JSON, registers, merge, paths, one round, Drive calls
  core/model/           pure Kotlin. Rules of each feature, Nepali calendar, shared data
  core/data/            Android. Room, repositories, sign-in, APIs, background work, alarms
  core/design/          Compose theme, components, icons, pen. Widget tokens and drawables
  widgets/              21 Glance widgets, their receivers and actions
  app/                  screens, navigation, notification code, app graph
```

Rules:

- Arrows go one way: `app -> widgets -> design, data -> model -> sync`. `core/sync` and `core/model` have no Android import, so their tests run in seconds.
- A feature is a **package** with the same name in `model`, `data`, `widgets` and `app` (`expense`, `notes` and so on), not a module of its own. 21 features times 4 modules would only slow the build.
- One agent can own one feature across the modules without touching another feature's files. Shared files (version list, navigation, widget registry) are changed by the lead only.

**Shared data has one source: the JS.** `mobile/tools/export-shared.mjs` runs with bun, imports the extension's own files and writes JSON resources: defaults (`APP_SETTINGS_DEFAULTS`, `WIDGET_SETTINGS_DEFAULTS`, widget settings that stay local), the Bikram Sambat table, quotes, facts, greetings, currencies, time zones, accents, palettes, retro colors, categories, notification words and a copy of `holidays.json`. The output is committed. CI runs the script again and fails when the result differs, so the extension can not drift away unseen.

---

## 5. Data and sync

### 5.1 Storage

One Room database per profile (`ws_<profileId>.db`) and one for the phone (`app.db`).

| Profile database | Holds |
|---|---|
| `reg(path PK, tab, stamp, raw, live)` | Every sync register. `raw` is the whole array as JSON text, so nothing in it can get lost. `tab` is the part before the first `/`, with an index |
| `shard(name PK, dirty, sent, fileId, nonce)` | `dirty` counts edits, `sent` is the count last sent. Not equal means there is something to send |
| `drive_file(id PK, md5)` | Files already merged |
| `cache(key PK, at, json)` | Google events, Google tasks, contacts days, unread mail |
| `focus_history`, `watch_item`, `watch_change` | Records that do not sync today |

| Phone database | Holds |
|---|---|
| `profile` | The registry, same fields as `um_profiles` |
| `widget_binding(appWidgetId PK, type, profileId, instanceId, local)` | Which record a placed widget shows, and phone only choices such as "follow the system theme" |
| `public_cache(key PK, at, json)` | Weather, news, stocks, holidays, joke, companies |
| `fired(key PK, at)` | Notifications already shown |

The database also keeps `joined`, the account id and the id of the device that wrote it. The device id itself sits in a file in `noBackupFilesDir`. Android may back up the databases (so somebody signed out does not lose records on a new phone) but never the device id or tokens. After a restore the two ids do not match: keep `joined`, forget the file ids and nonces and mark all shards to send under the new id. That is what the extension does for a copied browser (`news.cloned`).

Repositories turn rows into models and back. A model keeps its original `JsonObject`. Writing an item changes only the known fields in that object, so a field from a newer version stays. Event ids are **numbers** in the JSON and stay numbers. Budgets are strings and stay strings.

### 5.2 The register rules, exactly

`core/sync` copies `merge.js`, the path rules of `map.js` and `cycle.js`. These are the places where Kotlin and JS differ by nature, so each gets its own tests:

| Rule | What Kotlin must do |
|---|---|
| Register shape | Length matters. `[stamp]` is removed, `[stamp, null]` is a live `null`, except for notes, where a `null` value means removed. Keep the raw array, never a pair of nullables |
| JSON text | Ties are broken by comparing `JSON.stringify` of the register by UTF-16 units. So we need our own small writer: object keys in the order they came but whole number keys first in rising order, numbers with the text they came with, the short escapes `\b \t \n \f \r`, other control characters as `\u00xx` in lower case, lone surrogates as `\udxxx`. `/` is not escaped |
| New numbers | Times and ids as `Long`. Money rounded to 2 decimals and written without extra zeros (`12.5`, not `12.50`) |
| `sameValue` | Equal in depth. Object key order does not count, list order does |
| `encodeURIComponent` | Unreserved are `A-Z a-z 0-9 - _ . ! ~ * ' ( )`. Everything else is UTF-8 percent bytes in upper case. `URLEncoder` is **not** the same |
| Stamps | `base36(ms)` to 9, `base36(count)` to 4, device. New one: when the old time is at or after now, old time and old count plus 1, else now and the count of this batch |
| Note hash | `h = h * 33 + unit` in `UInt`, start 5381, in base 36 |
| `trim` | JS white space, which has U+FEFF and not U+001C to U+001F. Kotlin's `trim` differs |
| Order lists | `<at>/~` holds the **encoded** ids. Known ones first, then the rest by stamp then id, or reversed in front for newest first lists. Never cleaned of dead ids |
| Comparing | Kotlin `compareTo` on `String` compares UTF-16 units, as `<` in JS does |

An edit in the app is one database transaction that does what `recordEdits` would have found:

- `put(path, value)`: nothing if the value is the same. Nothing if there is no register and the value is the default (`isDefault`), so a default nobody chose never beats a real choice. Else a new stamp. A note also gets its `seen` count for this device plus 1, and only a changed **text** counts as a change.
- `remove(path)`: `[stamp]`, for a note `[stamp, null, seen]`.
- `arrange(list, ids)`: writes `~` only when `orderedIds` gives another order. A phone expense with an earlier date needs this, because the extension shows the stored order.
- Blank notes are not stored as registers until they have text.

What the phone writes follows the extension: ids in its formats, Google's own events never synced, Pocket items soft deleted with `deletedAt`. It adds no field of its own to a shared object: `normalizeRoutine` in the extension throws away fields it does not know **and** syncs the result back.

Limits in the extension that act as deletes: `useExpenses.js` keeps the newest 500 of a list and bookmarks keep 20. When the phone adds number 501, the next save on the computer drops the oldest, and sync then deletes it everywhere. See owner decision D1.

### 5.3 One round

A port of `runCycle` with the same order and the same ports (`drive`, `now`, `newId`, `store`), so tests can run it in memory.

1. List the files. Nothing changed and nothing to send: done after this one request.
2. Read the files whose checksum is new. A file with `v` above 1: stop and say "Update the app". Write nothing.
3. In **one database transaction**: read our registers, join what came, write the rows that differ, add the checksums. Edits are already rows, so an edit can not slip in between.
4. Send each shard with `dirty != sent`: a new nonce saved first, then update or create, then note the checksum. Names, body and order of fields as in `cycle.js`: `{"v":1,"device","nonce","at","regs"}`.
5. Copies in our name, our own file gone, a cloned device and folding of more than 40 files: same as the extension.

Removed registers go after 365 days, as in `forgetOld`. Errors and their codes are those of `drive.js`.

**First sync.** An account that has files: its setup is taken, and content made on this phone is added with the oldest stamp, as `joinAccount` does. Widget instances with content are kept. An account with no files: what is here is sent. One earlier version is saved first.

**Only v4 files there.** The phone does not read the old format. It says: "Update Undistracted Me on your computer and open a new tab, then sync again." See risk R2.

**An open note.** The editor saves 2 s after the last key and before every round. When a round changes the open note and nothing is unsaved, the editor shows the new text. When both changed, the merge keeps both and the app says a copy was made. For this the editor remembers the register it started from. A save on top of a register that changed since then is written with the **old** `seen` (this device counted up) and merged, never as a plain `put`. A plain `put` would claim to have read the other text and wipe it.

**Earlier versions:** up to 5 (before the first sync, one a day when something came in, before a restore), stored as packed files of all registers. A restore is a set of normal edits, so other devices follow.

### 5.4 Instances and widgets

The extension keys data by widget instance (`x/expense`, `n/notes`). A placed Android widget is bound to one:

- One instance of the type exists: bind to it, no question.
- Several: the setup screen lists them by name and content ("Expenses, 42 entries").
- None: bind to `id = type`. The extension gives its first widget of a type the same id, so the records appear there once one is added. We do **not** add a widget to the desktop page by ourselves.
- "New list" makes a real instance (`<type>_<ms>_<4>`), and the screen says it will also show on the computer.

Widget settings that sync (currency, budgets, symbols) are shared with that instance. Choices about one phone widget stay in `widget_binding.local`. Removing a widget from the home screen deletes only the binding, never records.

### 5.5 Profiles

One profile per Google account as in the extension, 8 at most, each with its own database. Opening another profile is instant: nothing is parked or copied. A widget is bound to a profile, so a work calendar and a home calendar can stand side by side. Only the look (`p/`) syncs.

---

## 6. Sign-in

### 6.1 Google

**Plan A, `AuthorizationClient`** (Play services). An Android OAuth client in the **same Google Cloud project** as the extension, known by package name and SHA-1. No client secret and no client id in the code.

- First time: `authorize()` with the account list (`setPrompt`). Then `userinfo` gives address, name and picture, and the profile id is made as in `account.js`. From then on `setAccount(...)` names the account.
- In the background `authorize()` returns an access token without a screen when access was given before. When the answer needs a screen (`hasResolution()`), the state is `signed_out` and the app asks at the next opening. Nothing pops up from the background.
- After a 401: `clearToken(token)`, ask once more, then `signed_out`.
- Tokens stay in memory only. Play services keeps the rest. **We store no Google token.**
- Scopes at sign-in: the same six as the extension. `gmail.labels` only when unread mail is turned on. When somebody unticks a scope, that feature says so and the others go on.

Because `AuthorizationClient` shows its own account list, Credential Manager and a web client id are not needed.

**The one big assumption:** the app data folder belongs to the Cloud project and not to one client id, so the phone sees the extension's files. The parity file is right to call it unproven. It is the **first** thing tested on a real phone (milestone 1): a page in the debug build that signs in and lists names, sizes and dates of the `um5.*` files. It writes nothing. Everything about Google sits behind one interface, `GoogleTokens { suspend fun token(profile, renew): TokenState }`, so a change of plan touches one file.

**Plan B**, if the phone does not see them: `requestOfflineAccess(<web client id>)` gives a code for the **extension's own client**. `api/auth/google/token.js` swaps it for tokens as it does today. This needs one small backend change, because such a code comes without a redirect address and the endpoint refuses that now. The refresh token is then stored encrypted (6.3).

**Plan C**, if B fails or a phone has no Play services: a Custom Tab with PKCE and the redirect `https://app.undistracted.me/callbacks/android`, opened by the app as a verified link. Needs the address in the Google client and in `ALLOWED_REDIRECT_URIS`, plus `assetlinks.json` on the site.

### 6.2 Spotify and what is playing

- Now playing uses Android's **media sessions**, with notification access given by the user. It works for every player, needs no account, sends changes to us and needs no polling. The setup explains why the access is needed and that only media is read.
- Spotify sign-in (PKCE in a Custom Tab, redirect `me.undistracted.app://spotify`, with a `state` check) is optional, for music playing on another device. It asks Spotify only while that screen is open. As in the extension, a failed refresh never clears the tokens.

### 6.3 Security

- Spotify tokens (and the Google refresh token in plan B) are encrypted with AES-GCM and a key from Android Keystore, in a file that is never backed up. A lost key means "sign in again", not a crash.
- HTTPS only. No own certificate rules. No tokens, addresses or record text in logs, and no request logging in release builds.
- All components are closed to other apps, except the launcher entry, widget receivers, the share target and the Spotify redirect. What they receive is checked: only `http` and `https` links, 20,000 characters at most.
- Every `PendingIntent` is immutable unless the system must fill it in.
- Widgets show records on the home screen. Each widget can hide its amounts or text.
- Page Watcher loads pages without cookies, not from private network addresses, 2 MB at most.
- **No signing key in the repo. The repo is public.** With the key, anybody could sign an app that Google takes for ours.

Permissions: `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `ACCESS_COARSE_LOCATION` (asked for weather, never in the background), `SCHEDULE_EXACT_ALARM` (asked when a timer or exact routine is used) and the media playback service for rain. Nothing is asked for at the first start.

---

## 7. Network

- One OkHttp client with a disk cache of 10 MB. Calls and limits are in `parity.md`.
- Requests without an `Origin` header pass the API today. Checked from here: weather, joke and holidays answered 200 to a plain client. The app sends `User-Agent: UndistractedMe-Android/<version>` and nothing about the user or the phone.
- A breaker like `online.js`: when the system says offline, nothing goes out. 429 follows `Retry-After`. Other failures wait 30 s, 1, 2, then 5 min. No loop polls.
- Coordinates are cut to 2 decimals before they leave. Default place is Kathmandu.
- Only data of placed widgets and open screens is loaded.

---

## 8. App screens

Bottom bar with four places: **Today**, **Records**, **Widgets** and **Settings**.

| Place | What is there |
|---|---|
| Today | Nepali and Gregorian date, next events, open tasks, weather, budget left and the running timer. A quick add button for an expense, task, note, event or link |
| Records | Expenses, Notes, Tasks, Events and calendar, Pocket, Subscriptions, Countdowns, Special days, Focus timer history, Stocks and holdings, News, Page Watcher, Routines. One search over all |
| Widgets | The Widget place: every widget with a picture, "Add to home screen" and the widgets already placed |
| Settings | The extension's names and order. What needs a computer is greyed out with the reason |

Focus Mode, Note Mode and Look Away are full screen activities. The share sheet and the text selection menu save to Pocket. App shortcuts: add expense, new note, add task and start timer.

Patterns: one `StepDialog` shape as a bottom sheet, segmented dates, options on hold, a 6 s undo in place of "are you sure", text not selectable except fields and things to copy. Large screens show list and detail side by side.

The notes editor keeps plain text with markdown signs and styles it as you type. It never rewrites what was not touched: load then save gives the same text, character by character. That is a property test with the extension's own note fixtures.

**Routines.** Run on the phone: triggers `manual`, `schedule`, `battery`, `profile` and `location` (when the app sees a new city), actions `notify`, `setTheme`, `activateProfile`, `toggleFocusSetting`, `fetchJson` and `openTab` (through a notification, Android does not let an app open pages from the background). Others show "Runs on your computer" and stay untouched in the data. Routines sync, so the same one would fire on both devices. Each phone has a switch per routine, "Run on this phone". It is off for routines made elsewhere and is stored on the phone only.

---

## 9. Background work and battery

### Budget

| Thing | Limit |
|---|---|
| Battery in a normal day, 6 widgets, app opened 10 times | under 1%, measured with `dumpsys batterystats` on the owner's phone |
| Background jobs | 24 a day at most, one shared job |
| Wakeups just to draw | 0 |
| Foreground service | only while rain sound plays |
| Mobile data a day, 6 widgets | under 3 MB |
| Cold start to first content | under 600 ms on a mid range phone |
| Widget tap to changed widget | under 300 ms to the database, under 1 s on screen |
| Release APK | under 12 MB |

### Who does what

| Need | How | Cost |
|---|---|---|
| Time | `TextClock`, also for other zones | none, the launcher draws it |
| Running timer, last day of a countdown | `Chronometer` counting down, one alarm at the end | one wake, only if exact alarms are allowed |
| New day, next event, day progress, sunrise and sunset | **One** alarm of type `RTC` (not wakeup) for the earliest next change of any placed widget. It comes when the phone is awake anyway | none while asleep |
| Sync and API data | **One** periodic WorkManager job, 60 min (30, 60, 180 or off), needs network and a battery that is not low. It syncs, then loads only what placed widgets need and only what is too old | up to 24 short runs |
| An edit in the app | Sync 2.5 s after the last edit, 10 s at most | one or two requests |
| An edit from a widget | One WorkManager job 10 s later, a new edit replaces it | one or two requests |
| App on screen | Sync on opening and every 60 s, every 5 min after 5 min without a touch | one small request |
| Event, subscription and special day notices | Alarms for the next notice only, set again after each data change, at boot and on a time change | one wake per notice |
| Page Watcher | Its own intervals inside the shared job. Faster than hourly is the user's choice and says it costs battery | as chosen |

**How late can things be?** Phone to computer: seconds. Computer to phone: at once when the app opens or a widget's refresh is tapped, else up to an hour, and longer in deep sleep or on phones that hold back background work (Xiaomi, Oppo, Vivo and others). We do not ask to be left out of battery saving. Settings shows when the last sync ran.

The refresh job ends within 2 minutes. Work order is sync, calendar and tasks, weather, stocks, news, the rest. Stocks are skipped outside market hours.

---

## 10. Widget architecture

One Glance widget class and receiver for each of the 21 types, so all show in the launcher's picker, each with a real preview. Top sites becomes "Bookmarks" on the phone (Android has no browser history), and its synced `hidden_top_sites` stays untouched.

```
database change -> WidgetPusher -> WidgetData (small, per binding) -> same as last time? stop
                                                                  -> Glance: face(data, size, theme)
```

- **Data first.** `WidgetData` is a plain serializable class made by `core/model` from repositories. Faces read nothing else, do no I/O and hold no state. So a face can be drawn in a test, in the app's Widget place and on the home screen from the same function input.
- **Push on change.** The pusher waits 300 ms, works out the data of the affected bindings and compares a hash with the last one pushed. Equal means no update.
- **Actions** (tick a task, next quote, start the timer) write to the database in an `ActionCallback`. The pusher does the rest. Adding and editing opens a small dialog activity over the home screen.
- **Process death** is normal: every widget can be drawn from the database alone.

### Any size

A face is chosen by **shape**, then filled by **fitting**:

| Shape | When | Is |
|---|---|---|
| Tile | width and height under 120 dp | the extension's 1x1 |
| Strip | height under 110 dp | the 2x1 row |
| Column | width under 180 dp, taller than wide | a narrow list |
| Card | up to 260 dp high | the 2x2 |
| Wide | width from 260 dp | the 3x2, two zones |
| Tall | height over 260 dp | the 2x3 and 3x3, more rows |

Rules for every face:

1. Parts have a rank. The one fact the widget exists for always shows. The next parts come in when there is room.
2. Rows are whole: the number of rows is `floor(free height / row height)`. Scrolling lists only where the extension scrolls.
3. Space grows by weights, so 187 x 143 dp is as tidy as 180 x 110 dp.
4. Text is measured with `TextPaint` and steps down through the type scale before it wraps. It is never cut in the middle of a word. System font scale counts, tested at 1.0, 1.3 and 2.0.
5. The smallest is 48 x 48 dp, the largest a full tablet page. All resize both ways.
6. Every tap target is at least 48 dp where the widget has the room.

Limits we accept: system fonts for widget text (Glance offers system families only and, as far as we know but have not tried, launchers skip app fonts in widget layouts), no frosted glass, no moving weather sky and no hold menu, since the launcher owns the hold. Options are behind the launcher's own "reconfigure" and the Widgets place.

**Brand type** for one big figure in a static widget (date number, amount) may be drawn to a small `ALPHA_8` bitmap in Google Sans and tinted, with a text description. Clocks stay live text. This is a polish step, after the faces work with system type.

**Backgrounds and the pen** follow the technique table in `design.md`: 9-patch and vector drawables made at build time. Nothing big is sent with an update. All bitmaps of one widget stay under 200 x 200 dp together.

---

## 11. Look

- `core/design` has one `Look` (style, mode, accent, palette), cleaned by a port of `cleanLook`, read from the synced settings. `UmTheme` gives the colors to Compose and `WidgetTheme` gives the same ones as day and night pairs to Glance. Both come from the exported JS values, so no hex code is typed by hand.
- The phone follows the synced look. "Use a different look on this phone" keeps its own copy on the device.
- `auto` follows sunrise and sunset as in the extension. A widget on `auto` changes with the shared alarm of section 9. The choice "Follow the phone" exists only as a phone setting.
- Google Sans, Source Serif 4, League Gothic and Hind ship as static TTF cuts in the app, for Latin and Devanagari. Licences are shown in About. Icons come from `app/icons/components` by script. Their licence has to be confirmed by the owner.
- Motion: short, alpha and movement only, off when the system says so. No endless animation.
- Accessibility: names on all controls, 4.5 to 1 for text in every style, never color alone, font scale 2.0 usable, full TalkBack pass.

---

## 12. Empty, offline and error states

Each repository returns `Loadable<T>`: value, age and problem. Screens and widgets show it the same way.

| State | Shown |
|---|---|
| First run, nothing there | The feature's empty state with one action |
| Loading, nothing saved | A quiet placeholder, no shimmer |
| Offline with saved data | The data and a small offline mark |
| Offline, nothing saved | "No internet" |
| API failed | Saved data and its age. "Try again" in the app, a refresh icon on the widget |
| Signed out | Google parts ask for sign-in. Local records work as always |
| Scope not allowed | Only that feature says so |
| `full` | "Google Drive is full", edits wait on the phone |
| `newer` | "Update the app to sync" |
| Broken register | That one is skipped and kept. Never deleted |
| Database can not be opened | It is set aside under another name, a new one is made, sync fills it, and the app says so |

Words live in `strings.xml`, one group per feature, copied from the extension's `copy.js` files where they exist.

---

## 13. Tests

There is no `/dev/kvm` here, so no emulator. This is what we do instead and what it can not show.

| Layer | Tool | Proves |
|---|---|---|
| Rules | JUnit, Kotest property on the JVM | Merge laws (any order, twice, in groups), stamps, Nepali dates over the whole table, money, routines, note round trip |
| **Sync, golden** | `mobile/tools/make-fixtures.mjs` runs the **real** `app/sync` in bun and writes cases: inputs and expected output | Each rule of 5.2 has edge cases: ties, odd ids, emoji, lone surrogates, number keys, clocks that are wrong |
| **Sync, live** | A JVM test starts `bun mobile/tools/js-device.mjs`. Real JS devices and Kotlin devices share one fake Drive, with random edits, failures, lost answers and skewed clocks | All devices end with the same registers, nothing is lost and no unknown field disappears. 200 seeds in CI, 5,000 before a release. A failing seed is printed |
| Database, workers, alarms, actions | Robolectric, MockWebServer, WorkManager test helpers | Transactions, error codes, one job only, no update when nothing changed |
| Screens | Compose tests and Roborazzi pictures | Each screen in light, dark, font 1.3 and 2.0, empty, full, offline |
| Widgets | Glance to `RemoteViews` to a Robolectric view to PNG (checked, it works) | 21 widgets x 9 sizes x main states in Paper light, plus one size in every style and mode. Also measures: nothing cut, nothing outside, bundle under 500 KB |
| Shared data | Export again and compare | The JS and Kotlin tables are the same |
| Release | R8 build, lint, APK size | It still builds and stays small |

Already tried with the real JS code: a hand made phone file with an expense, a field the extension does not know (`futureField`) and a table it does not know (`m/test`) was merged by `runCycle`. The expense arrived in `expense_data_expense` with the unknown field, and the unknown table was kept and sent on. So the extension needs **no change** for basic sync, and `m/` is free for phone only data that should sync between phones. Version one does not use it.

Not covered by this: the real launcher, real Drive and Google consent, Doze, phone makers' battery rules, real scrolling speed and battery use. For those: a test APK, a 20 minute checklist for the owner (section 15 has the first one) and macrobenchmarks that run on a plugged in phone.

Pictures are made on Linux only, in CI or in this environment, so fonts and edges are the same. A changed picture needs a human or the design agent to say yes.

### CI

`.github/workflows/mobile.yml`, on changes in `mobile/**`, `app/sync/**`, `app/constants/**`, `app/data/**` and `app/profiles/**`:

1. Java 21, bun and the SDK with `platforms;android-37.1`, with the Gradle cache.
2. Export and fixtures again, fail on a difference.
3. Unit, golden and live sync tests, lint, pictures compared.
4. Debug APK, kept as an artifact. Signed with the owner's test key when the secrets are there, else with a throwaway key (then Google sign-in can not work).
5. On failure, the picture differences as an artifact.

A change to the extension's sync that breaks the phone therefore fails before it is merged.

---

## 14. What "done" means

Work runs in milestones. Each ends with an installable APK.

| Milestone | Holds | Gate |
|---|---|---|
| **M0 Ground** | Gradle project, exports, theme, CI, picture tests | APK builds in CI |
| **M1 Proof** | `core/sync` complete, sign-in, the read only Drive check page | Golden and live tests green. **Owner sees the extension's files on a real phone** |
| **M2 First loop** | Expenses, Notes, Tasks: screens, widgets, sync | An expense added on the phone shows in the real extension and back |
| **M3 Records** | Events, Calendar, Pocket, Subscriptions, Countdowns, Special days, Routines, profiles | Checklist in `parity.md` |
| **M4 Glance** | Clock, Date, Progress, Weather, Stocks, News, Daily read, Bookmarks, Now playing, Focus timer | Same |
| **M5 Modes and care** | Focus Mode, Note Mode, Look Away, Page Watcher, mail count, export and import, tour | Same |
| **M6 Polish** | QA, accessibility, battery day, release build | Budget of section 9 met |

M3 to M5 do not wait for the owner's check in M1, because everything works on the phone without it. Only real sync does.

A feature is done when: tests first and green, pictures at all sizes looked at next to the extension's, empty, offline and error states there, light and dark and three styles fine, TalkBack names there, the row in `parity.md` ticked. Then a **second** agent (QA) tries to break it and writes down what it finds. Findings are fixed and looked at again until a full pass finds nothing above "minor".

---

## 15. Risks

| # | Risk | What we do |
|---|---|---|
| R1 | The phone does not see the extension's Drive files (**assumed**, not proven) | First real phone test, M1. Plans B and C in 6.1 behind one interface |
| R2 | The new sync (`um5`) says "before 5.4" about the old one, and this repo is at 5.3.0. Computers on a released older version write other files and do not see the phone | The owner confirms which version has `um5`. Release that first. The app explains it when it finds only old files |
| R3 | The 500 expense and 20 bookmark limits delete phone records through sync | Decision D1. Until then the app warns from 450 entries and offers an export |
| R4 | Launchers differ in the sizes they report and in corners | Pictures at odd sizes here, real checks on Pixel, Samsung and Xiaomi |
| R5 | Makers' battery rules stop the hourly job | We say when the last sync was, and opening the app always catches up |
| R6 | A sync change in the extension breaks the phone | The CI of section 13 |
| R7 | Bot protection on the API may one day block a non browser client | Today it answers. If it changes, allow our `User-Agent` in Cloudflare |
| R8 | Google's or Play's rules ask for more review for sensitive scopes, notification access or exact alarms | Same scopes as the extension, all others optional with a reason on screen. The owner checks the current rules before release |
| R9 | Gradle and Maven limits slow the agents | One shared cache, a pause after 429, one Gradle daemon at a time |

---

## 16. Where this differs from the two other files

- Glance uses `SizeMode.Exact`, not `Responsive` (section 2).
- The Focus timer has **no** foreground service: a `Chronometer`, an ongoing notification and one alarm do it. Only rain sound needs a service.
- The phone does not read v4 files (5.3).
- No Google token is stored in plan A (6.1).
- No app fonts through `AndroidRemoteViews`. Big figures may be small bitmaps later (section 10).
- The sizes in section 10 come from dp, not from launcher cells.

---

## 17. Only the owner can do this

Do step 1 to 4 for M1. The rest can wait. Never paste a key, password or token into a chat.

**1. Make the signing key** (on your computer, needs Java):

```bash
keytool -genkeypair -v -keystore undistracted-test.jks -alias test \
  -keyalg RSA -keysize 2048 -validity 10000
keytool -list -v -keystore undistracted-test.jks -alias test
```

Keep the file and its password in a password manager. Copy the line that starts with `SHA1:`.

**2. Make the Android client in Google Cloud**

1. Open `console.cloud.google.com` and pick the project **that has the extension's client**. It is the number at the start of `VITE_GOOGLE_CLIENT_ID`. Another project will not see the same Drive files.
2. Google Auth Platform, Clients, Create client, type **Android**.
3. Package name `me.undistracted.app`. SHA-1 from step 1. Create. There is nothing to download.
4. APIs and services, Enabled APIs: check that Drive, Calendar, Tasks, People and Gmail are on. The extension uses them already.
5. Google Auth Platform, Audience: see whether it says "In production". If it says "Testing", add your address as a test user.

**3. Give the key to GitHub.** In the repo, Settings, Secrets and variables, Actions, add:

| Name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | output of `base64 -i undistracted-test.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | the password |
| `ANDROID_KEY_ALIAS` | `test` |

`VITE_SPOTIFY_CLIENT_ID` is there already and is used again.

**4. First test on your phone** (about 5 minutes)

1. Open a new tab on your computer with the newest extension, signed in, and wait for "Synced".
2. Download the APK from the `mobile` run in GitHub Actions, install it and allow installs from that source.
3. Settings, Sync check, sign in with the **same** account.
4. You should see `um5.…setup.json` and others with today's date. Send a picture of the page. It shows no content.

**5. Spotify (M4).** `developer.spotify.com/dashboard`, your app, Settings, Redirect URIs, add `me.undistracted.app://spotify`.

**6. Play Store (M6).** A developer account, Play App Signing, then a **second** Android client as in step 2 with the SHA-1 that Play shows. Fill in Data safety, with reasons for notification access and exact alarms. Check the current testing and developer verification rules, also for installs outside Play.

**7. Confirm the licence** of the icon set ("dooicons") for an app.

### Decisions for the owner

| # | Question | Suggested |
|---|---|---|
| D1 | Raise the extension's limit of 500 expenses so old records are not deleted? | Yes, to 5,000, in its own small change before the app is public |
| D2 | Sync Focus timer history and watched pages too? It needs an addition to `app/sync/map.js` | History yes, after M4. Watched pages no, phone and computer differ too much |
| D3 | Should the phone follow the extension's theme? | Yes, with a switch for this phone |
| D4 | Hourly refresh as the default? | Yes |
| D5 | Is `me.undistracted.app` the final package name? It can not change after release | Yes |

Nobody has to answer these before M0 and M1 start, except D5, which step 2 needs.
