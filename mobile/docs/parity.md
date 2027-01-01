# Android parity inventory

What the extension does today and what the Kotlin app has to match. Taken from the code on branch `feature-go-mobile`. Where this file and the code differ, the code is right.

## 0. How to read this

- Sizes are `cols x rows`, written `11`, `21`, `22`. A cell is 4 grid columns by 5 rows on the web (`lg`). The first size listed is the default.
- "Synced" means it is in `app/sync/map.js`. "Device" means it stays on one device.
- JSON names are exact. Kotlin must keep unknown fields when it rewrites an object.
- All times ending in `At` or `ms` are epoch milliseconds. Dates are `YYYY-MM-DD` and times are `HH:mm` in local time.
- API means `https://api.undistracted.me`.

### Glance limits that shape every widget

No hover, no swipe pager, no text input, no WebGL, no custom canvas (draw to a bitmap instead), no smooth per second text (use `Chronometer` through `AndroidRemoteViews`). Lists can scroll with `LazyColumn`. Background refresh uses WorkManager (15 min at least). Use `SizeMode.Responsive` for the sizes. Any "add" or "edit" opens a small app dialog activity.

### Backend rules

- Requests with no `Origin` header are allowed, so the app can call the API.
- Rate limit 120 per minute per IP. On 429 honor `Retry-After`.
- Coordinates are cut to 2 decimals before sending.
- Nothing goes out while offline. Saved data is shown with an offline mark. With no saved data show a "no internet" state. Never poll in a loop and never pulse.

## 1. Storage model

| Store | Holds |
|---|---|
| `widget_instances` | `{state:{instances:[{id,type}], widgetSettings:{<id>:{...}}}, version}` |
| `widget_grid_layouts` | `{lg,md,sm,xs,xxs:[{i,x,y,w,h}]}` |
| `undistracted_settings` | `{state:{...global settings}, version:6}` |
| `chrome.storage.local` | Pocket, subscriptions, watcher, Google and Spotify tokens and caches, sync record |

Instance ids: the first of a type has `id = type`. Later ones are `<type>_<ms>_<4 base36>`. A duplicate starts with default settings. Widget data is keyed by this id, so the app must keep it even though Android has its own `appWidgetId`. Keep a map `appWidgetId -> instance id`.

Widget types: `clock`, `dateToday`, `progress`, `countdown`, `events`, `calendar`, `pomodoro`, `notes`, `weather`, `bookmark`, `quickAccess`, `media`, `stock`, `occasions`, `dailys`, `rss`, `expense`, `pocket`, `tasks`, `watcher`, `subscriptions`. A fresh install has `clock`, `dateToday`, `weather`, `quickAccess`, `notes`, `pomodoro`.

Names people see: Focus timer (`pomodoro`), Special days (`occasions`), Daily read (`dailys`), Top sites (`quickAccess`), Now playing (`media`), News (`rss`), Page Watcher (`watcher`), Date (`dateToday`), Expenses (`expense`).

### Global settings and defaults (`APP_SETTINGS_DEFAULTS`)

`accent "Cocoa"`, `mode "light"` (light, dark, auto), `defaultView "canvas"`, `dateFormat "gregorian"` (or `bikramSambat`), `clockFormat "24h"`, `titleDates true`, `lookAwayEnabled false`, `lookAwayInterval 20` (minutes), `canvasBg {type:"solid",orbId:"accent",url:null}`, `cardStyle "paper"` (paper, solid, retro), `palette "nord"`, `modePrefs {light:{cardStyle:"paper"},dark:{cardStyle:"paper"}}`, `widgetDim false`, `layoutArrange "free"` (or `compact`), `notchEnabled true`, `notchPosition "top"`, `notchModules`, `notchOptions {}`, `notchBehavior {trigger:"hover",alerts:"peek",density:"cozy"}`, `notificationsEnabled true`, `notificationTypes {events,occasion,countdown,pomodoro,lookaway,watcher,subscriptions: true}`, `quickTourSeenVersion null`, `whatsNewSeenVersion null`, `strictBlocking false`, `mailUnread "off"` (off, inbox, all), `focusSearchBar`, `focusTasks`, `focusSearchTopSites`, `focusSearchWeb`, `focusSites` all true, `searchHistory false`, `focusHeap false`, `focusBg {type:"same",url:null}`, `focusPanels {pomodoro,event,occasion,stock,spotify: true}`.

### Widget settings defaults (`WIDGET_SETTINGS_DEFAULTS`)

| Type | Defaults |
|---|---|
| clock | `{format:"system", timezones:[]}` |
| dateToday | `{language:"system"}` |
| calendar | `{calendarType:"bs", showHolidays:true, showOtherDate:false}` |
| progress | `{period:"day", calendar:"system"}` |
| stock | `{symbols:["NEPSE"], holdings:{}}` plus `names` |
| notes | `{notes:[""], idx:0, showClock:true, showWeather:true, dateFormat:"system"}` |
| bookmark | `{url:"", name:"", iconMode:"favicon"}` |
| pomodoro | `{soundEnabled:true, autoBreak:false, breakDuration:5, rainSound:false}` |
| dailys | `{mode:"quote", autoSlide:true}` |
| rss | `{activeFeedIds:["hn","bbc","guardian"], customFeeds:[], sourceMode:"presets", viewMode:"marquee"}` |
| weather | `{location:null, unit:"metric", style:"minimal", showAQI:true, showSunTimes:true}` |
| expense | `{currency:"USD", weekStartsOn:"monday", timeRange:"week", weekBudget:"", monthBudget:"", yearBudget:""}` |
| tasks | `{widgetItems:4}` |

## 2. Sync (what Kotlin must copy exactly)

Google Drive `appDataFolder`. Writing plain JSON is not enough: the app needs the same register merge as `app/sync/` (`map.js`, `merge.js`, `cycle.js`). Port it with its tests.

- Files: `um5.<device>.<shard>.json` = `{v:1, device, nonce, at, regs}`. `device` is 12 hex characters from a UUID.
- Shards: `setup` (tables `s,w,ws,l,k,p`), `notes` (`n`), `pocket` (`pi,pf,pm`), `data` (all else).
- Path = `table/encodeURIComponent(id)`.
- Register: `[stamp, value]` live, `[stamp]` removed. Notes: `[stamp, value|null, seen{device:n}]`.
- Stamp: `base36(ms) padded 9` `-` `base36(count) padded 4` `-` `device`. A new stamp is newer than the one it replaces (if the old time is at or after now, reuse it with count+1). Ties: larger `JSON.stringify` wins.
- Removed entries are kept 365 days.
- List order: register `<at>/~` holds an id array. Known order first, then others by stamp (newest first lists put extras first, reversed).
- Note conflict: the version that has seen the other wins. Concurrent: an edit beats a removal, else newest. The loser text becomes a copy with id `<loserId>-c<djb2(loserStamp) base36>` unless empty or contained in the winner (`h=5381`, `h=h*33+c`, unsigned).
- Default values with no register are not recorded.
- First join: take the account setup, keep local content (stamped as the oldest device), keep content widgets. Content = any shard but `setup`, or `k/countdown_pinned_*`.
- Newer file version `v>1` means state `newer`: stop writing.
- Over 40 files: fold files unused for 90 days.
- Legacy v4 files: `undistracted-me-sync-v4-(settings|layout|data|focus|pocket).json`, `undistracted-me-sync.json`, `undistracted-me-note-<id>.json`.
- Timing on web: 2.5 s after an edit (10 s at most), every 30 s while visible, 5 min idle, backoff to 15 min. Android: push after edit with a short debounce, pull on app open and by WorkManager.
- Errors: `signed_out`, `no_access`, `full`, `offline`, `newer`.
- Local record `um_sync_record {v:1,device,joined,regs,files{id:md5},mine{shard:{id,nonce}},dirty[],pointAt,account}`. Restore points `um_sync_points` (5 at most, `{at,reason,ls,cl}`) and `um_sync_at`.

Drive calls (Bearer, 30 s timeout):

- `GET https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,md5Checksum,modifiedTime)`
- `GET .../files/{id}?alt=media`
- `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,md5Checksum` with metadata `{name, parents:["appDataFolder"], mimeType:"application/json"}`
- `PATCH https://www.googleapis.com/upload/drive/v3/files/{id}?uploadType=media&fields=id,md5Checksum`
- `DELETE https://www.googleapis.com/drive/v3/files/{id}`

### Sync tables

| Table | Content | Key |
|---|---|---|
| `s` | global settings but `quickTourSeenVersion, whatsNewSeenVersion, strictBlocking, searchHistory, syncEnabled, syncNotes, syncPocket, quiet`. `focusPanels, notificationTypes, notchBehavior, notchOptions, modePrefs` are split per part | setting name |
| `ws` | widget settings but `notes, idx, text` | instance id and field |
| `w` | instances | id |
| `l` | layout per breakpoint, `[{i,x,y,w,h}]` sorted by `i` | `lg..xxs` |
| `n` | notes `{id,text,updatedAt}` | `<widgetId>/<noteId>` |
| `k` | raw strings `fm_bg_source, fm_custom_bg_url, fm_orb_palette_id, fm_selected_photo_id, fm_world_clocks, fm_search_engine, hidden_top_sites, countdown_pinned_*` | key |
| `p` | profile look `name, color, icon` | field |
| `ev` | `widget_events` (skips items with `calendarId`, `gcalEventId` or `source:"gcal"`) | `id` |
| `bm` | `um_bookmarks` | `url`, newest first |
| `cd` | `countdown_events` | `id` |
| `bd` | `birthdays_manual` | `id` |
| `tk` | `local_tasks` | `id`, newest first |
| `rt` | `um_routines` | `id` |
| `pi`, `pf`, `pm` | Pocket items, folders, prefs | `id` |
| `sb`, `sm` | Subscriptions items, prefs | `id` |
| `x/<widgetId>` | `expense_data_<widgetId>` | `id`, newest first |

Not synced: Google Tasks, Google and contacts data, Focus timer state and `pomodoro_history`, watched pages, blocked sites, Flows, tokens, caches.

### Google sign in

- Web flow: PKCE at `https://accounts.google.com/o/oauth2/v2/auth`, token exchange `POST API/auth/google/token` with `{code,code_verifier,redirect_uri}` or `{grant_type:"refresh_token",refresh_token}` returning `{access_token,refresh_token,expires_in}` (30 per minute).
- The redirect allowlist has only web, localhost, chromiumapp.org and Firefox URIs. No Android scheme.
- Android plan: an Android OAuth client in the same Google Cloud project, talking to Google directly. Test early that it sees the same `appDataFolder` files as the extension. This is the one thing the whole port depends on.
- Scopes: `calendar.readonly`, `contacts.readonly`, `tasks`, `userinfo.profile`, `userinfo.email`, `drive.appdata` (all under `https://www.googleapis.com/auth/`). `gmail.labels` only when unread mail is turned on.
- Profile: `GET https://www.googleapis.com/oauth2/v2/userinfo` -> `{name,email,picture}`.
- Account id: `"g"` + first 8 bytes in hex of SHA-256 of `"undistracted-me:" + email` (lowercase, trimmed).
- Web `google_tokens = {access_token,refresh_token,expires_at}` with a 30 s margin. Store Android tokens encrypted.

## 3. Widgets

### 3.1 Clock

- Sizes: `22` time, am/pm, greeting by hour (`app/data/greetings`), extra zones. `21` time plus zones or greeting. `11` time only. Updates each minute.
- Actions: set format, add or remove up to 2 zones (search `app/data/timezones`, quick picks London, New York, Kathmandu, Tokyo, Dubai, Sydney).
- Data: `format` `system|12h|24h` (`system` follows `clockFormat`), `timezones` IANA ids. Synced in `ws`.
- Network: none.
- Android: home widget. Use `TextClock` for the time so it needs no updates. Settings in app.

### 3.2 Date

- Sizes: `22` big day, month, weekday, year. `11` day, weekday, month. `21` adds "Month Year".
- Actions: pick language.
- Data: `language` `system|en|ne` (`system`: ad gives `en`, bs gives `ne`). `ne` shows Bikram Sambat in Nepal time (UTC+5:45) from the month length table in `app/constants/nepali-calendar.js`. Weekday stays English. Synced.
- Network: none.
- Android: home widget. Port the BS table. Refresh at midnight (Nepal midnight for BS).

### 3.3 Progress

- Sizes: `22` label, percent, 24 round dots, subtitle. `11` percent and short label. `21` adds subtitle.
- Actions: pick period and calendar.
- Data: `period` `day|week|month|year`, `calendar` `system|ad|bs`. Percent is floored. Week starts Monday. Synced.
- Network: none.
- Android: home widget, dots as a bitmap.

### 3.4 Countdown

- Sizes: `22` title, phrase ("in 3 days"), time and day label. `11` number, unit, title. `21` strip.
- Actions: add, edit, delete (expanded view), pin a target, open list.
- Data: `countdown_events [{id (cd uid), title, targetDate, targetTime ("" allowed), repeat "none"|"weekly"|"monthly"|"yearly", mode "countdown"|"since"}]` synced `cd`.
- Pin `countdown_pinned_<widgetId>` (synced raw JSON string): `{type:"custom",id}`, `{type:"event",eventId}`, `{type:"occasion",id,title,nextDate (ISO)}` or `{type:"task",id,title,due}`.
- With no pin: next event, else next countdown. Fired map `cd_notified {id:"YYYY-MM-DD"}` (device).
- Notifications: type `countdown` ("Countdown complete", "Event is starting").
- Network: none.
- Android: home widget (`Chronometer` for the last day), app screen for the list, exact alarm for the alert.

### 3.5 Events

- Sizes: `11` next event and when ("now" in accent) or add. `22` upcoming list. `32` (default) two rows and refresh if Google is connected. `33` more rows.
- Actions: add, edit, remove (local only), pin to countdown, refresh Google, join call, open Google link. "All" opens an agenda grouped by day with past events.
- Add dialog: title (a date typed in the title is read), day today, tomorrow or other, optional time, length none, 30, 60, 120 or custom.
- Data: `widget_events [{id, title, startDate, startTime, endDate, endTime}]`, empty strings allowed. `id` is a **number** (`Date.now()`), keep it a number. Synced `ev`.
- Google: `GET https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=32&orderBy=startTime&singleEvents=true&timeMin=<ISO>` with Bearer. Only `eventType` `default` is kept. Cached in `gcal_events_cache` (device), reused 15 min, background refresh 30 min.
- Cached shape: `{id:"gcal_<id>", title, description, startDate, startTime, endDate, endTime, htmlLink, meetLink, _source:"gcal", location?, call?{name,url}, organizer?, people?[{name,status "yes"|"no"|"maybe"|"waiting",me,optional}] (12 max), peopleCount?{all,yes,no,maybe,waiting,omitted?}, answer?, tentative?, repeats?, files?, color?}`. Colors 1 to 11: `#7986cb #33b679 #8e24aa #e67c73 #f6bf26 #f4511e #039be5 #616161 #3f51b5 #0b8043 #d50000`.
- The extension does not write events to Google.
- Notifications: 5 min before a local event with a time. Fired key `<id>_<startDate>_<startTime>` in `events_fired`.
- Android: home widget with `LazyColumn`, app screen for agenda and add. Optionally read the phone calendar later (not in parity).

### 3.6 Calendar

- Sizes: `11` today. `32` (default) two week rows. `33` full month.
- Actions: arrows move by week or month, tap a day to add an event, hover shows events, holidays and the other date.
- Data: `calendarType` `system|ad|bs` (default `bs`), `showHolidays`, `showOtherDate`. Synced. Dots come from `widget_events` and Google events.
- Network: `GET https://app.undistracted.me/holidays.json` -> `{generatedAt, holidays:[{date,name,kind "nepali"|"international"}]}`, cached 24 h.
- Android: home widget (grid of cells). Tap a day opens an app day sheet in place of hover. Ship a copy of `holidays.json` for first run.

### 3.7 Focus timer (`pomodoro`)

- Sizes: `22` presets 25 min, 30 min, 1 hr, Custom, plus history button. Running: time, reset, play or pause, back (with confirm). Done: note field, start break. `11` tap starts the first preset or pauses. `21` strip.
- Actions: start, pause, resume, reset, leave, add a note, start break (5, 10 or 15 min), history with search.
- Data (settings, synced): `soundEnabled, autoBreak, breakDuration, rainSound`.
- State (device): `pomodoro_timer_state_<widgetId> {phase "pick"|"timer"|"break", preset, duration, remaining (s), running, sessionType "focus"|"break", endTime, source, host}`, mirrored in `fm_pomodoro {running,remaining,endTime,total,preset,sessionType,soundEnabled,autoBreak,breakDuration,source,host}`.
- History (device, **not synced**): `pomodoro_history [{id "pomo_<endTime>" or "<ms>_<rand>", preset, duration (s), elapsed?, completedAt, type, note, completed, startedFrom, completedFrom "canvas"|"focus"|"note"|"website"|"legacy", host}]`, 500 max. Abandoned runs are saved if 30 s or longer. History shows today, week, last week, streak, longest and 7 day bars.
- Notifications: type `pomodoro` at the end.
- Network: rain sound `GET API/audio/rain` -> `{url}`, then stream.
- Android: home widget with `Chronometer` countdown, foreground service with ongoing notification, exact alarm for the end, app screen for history. Rain plays in a media service.

### 3.8 Notes

- Sizes: `11` note title and "n of N". `22`, `32`, `33` title, previous and next, n/N, open full screen, editable text.
- Actions: add, delete, edit, move between notes, open full editor.
- Data: `widgetSettings[<id>].notes [{id, text, updatedAt}]` (`id` is a UUID or `note_<base36>_<n>`, old plain strings are migrated), `idx` (device), `showClock`, `showWeather`, `dateFormat` `system|gregorian|bikramSambat`. Notes sync one by one in `n`. Notes are left out of file export.
- Text: plain text with markdown signs. One line is one paragraph and empty lines stay. Headings, quote, bullet, numbered, checklist, code fence, inline code, bold, italic, `==highlight==`, `++underline++`, `~~strike~~`, links, `---` rule. The first line is the title. Label: title, else first 80 characters, else "Untitled note". The editor and the preview must read the same way (`app/widgets/notes/editor/markdown.js`).
- Network: none.
- Android: home widget shows a read only preview. Glance cannot type, so tap opens the editor. Checklist ticks can be tappable rows.

### 3.9 Weather

- Sizes: `22` minimal card (icon, condition, air quality, temperature, city, sunrise and sunset) or expressive sentence with a live sky. `11` temperature and condition. `21` strip.
- Actions: pick place (mine or search), style, unit, air quality, sun times.
- Data: `location` `null|{name,lat,lon}`, `unit` `metric|imperial`, `style` `minimal|expressive` (`simple` = minimal), `showAQI`, `showSunTimes`. Synced. Device: `location_state {state:{lat,lon,city,timezone,source "browser"|"ip"|"default",sunrise,sunset,isDay,lastUpdated}}`, default Kathmandu 27.7172, 85.324.
- Calls (cache 30 min, edge 300 s, no auth):
  - `GET API/weather/forecast?latitude&longitude&current=temperature_2m,apparent_temperature,weather_code,wind_gusts_10m,precipitation,is_day&hourly=precipitation_probability,weather_code,wind_gusts_10m&forecast_hours=12&temperature_unit=celsius|fahrenheit&wind_speed_unit=kmh|mph&timezone=auto` (8 s)
  - `GET API/weather/air-quality?latitude&longitude&current=us_aqi,pm2_5&timezone=auto` (6 s). Levels: <=50 Good `#22c55e`, <=100 Moderate `#eab308`, <=150 Sensitive `#f97316`, <=200 Unhealthy `#ef4444`, <=300 Very Unhealthy `#a855f7`, else Hazardous `#dc2626`.
  - `GET API/weather/geocoding?name&count=20&language=en&format=json` -> `results[{id,name,admin1,country,latitude,longitude}]`
  - `GET API/geo/reverse?lat&lon&format=json&zoom=10` -> `address{suburb,neighbourhood,town,city,county,state}` (edge 1 day)
  - IP fallback, direct: `https://ipapi.co/json/` (`latitude,longitude,city,timezone`), then `https://free.freeipapi.com/api/v1/json` (`latitude,longitude,cityName,timeZones[0]`)
- Cache `weather_cache_v1 {places:[{weather,forecast,aqi,locationKey,unit,ts}]}`, 6 places.
- Parsed: `{temperature,feelsLike,code,description (WMO),isDay,precipitation,windGust,city}`, forecast `{description,code,hours,type "clearing"|"persist"|"incoming"}`. Sun times are computed locally (zenith 90.833).
- Android: home widget. Location permission (coarse). The live sky cannot run in a widget: use a gradient bitmap. The app screen may animate it.

### 3.10 Bookmark

- Sizes: `11` (default) icon tile filled with the icon color, or an add tile. `21` strip. `22` bigger icon.
- Actions: add or change the link, open it.
- Data: widget `url, name, iconMode "favicon"|"letter"` (synced). Shared list `um_bookmarks [{url,title,iconMode,addedAt}]`, 20 max, newest first, synced `bm`.
- Network: favicons via `GET API/favicon?domain&sz` (16 to 128, default 64, 204 if none, cached 1 week).
- Android: home widget, tap opens the browser.

### 3.11 Top sites (`quickAccess`)

- Sizes: `31` (default) 5 tiles. `11` 4 small. `32` 10 tiles.
- Actions: open, long press menu to save as bookmark, block for a time or hide (with undo).
- Data: `chrome.topSites` (live), `hidden_top_sites` URL array (synced).
- Network: favicons as above.
- Android: **not possible** as is. An app cannot read browser history or top sites. Closest: a widget of saved bookmarks, or most used apps via `UsageStatsManager` (special permission).

### 3.12 Now playing (`media`)

- Sizes: `22` player with album art, title, artist, previous, play or pause, next, background tinted from the art. `11` art with play or pause. `21` row.
- Actions: connect Spotify, play, pause, skip. Also controls YouTube, YouTube Music and SoundCloud tabs.
- Data: `spotify_tokens {access_token,refresh_token,expires_at}` (device, never localStorage), `spotify_profile {name,product}`, `spotify_connected`, `chrome_media_sessions [{tabId,title,artist,artwork,host,playbackState}]`. Nothing synced. Only `disconnect` wipes tokens.
- Spotify: `https://accounts.spotify.com/authorize` (PKCE S256, scopes `user-read-playback-state user-modify-playback-state user-read-private user-read-email`), `POST https://accounts.spotify.com/api/token` (form, no secret). Base `https://api.spotify.com/v1`: `GET /me/player` (204 = nothing; `is_playing, progress_ms, item{name,duration_ms,artists[].name,album.images[0].url}`), `GET /me` (`display_name,id,product,images[0].url`), `PUT /me/player/play|pause`, `POST /me/player/next|previous`. Control needs Premium.
- Poll: playing = time left in the track, between 2 and 15 s. Paused 15 s. Nothing 5 s three times then 60 s. Only while visible.
- Android: home widget. Better native path: `MediaSessionManager` with notification access reads and controls any app's player with no Spotify login and no polling. Keep the Spotify Web API for playback on other devices (register an Android redirect URI). Browser tabs only show if the browser publishes a media session.

### 3.13 Stocks

- Sizes: `22` one big stock with sparkline, or a watchlist when there are several. `11` one price tile. `23` list with sparklines and your profit.
- Actions: add (search), swap, remove (3 watched max), add, edit and remove buys, refresh, retry, open Holdings page.
- Data (synced): `symbols` (`"NEPSE"` index, foreign ones `"INTL:AAPL"`), `holdings {<symbol>:{lots:[{units,price,date}]}}`, `names {<symbol>:name}`. The index cannot be owned.
- Device cache: data hub `um_datahub`, keys `stocks` (`[{sym,data|"error"}]`) and `stocksOwned` (`{sym:{chart,at}}`, fresh 15 min, dropped after 30 days).
- Calls (no auth, edge 300 s):
  - `GET API/stocks/chart?symbol&from&to` -> `{s:"ok",c,o,h,l,v}` (Nepali, 90 day range)
  - `POST API/stocks/companies` body `[]` -> `{result:[{stockSymbol,companyName,sectorName}]}` (1 h)
  - `GET API/stocks/intl-chart?symbol` (`[A-Za-z0-9.\-=^]{1,20}`) -> `{prices,ltp,prevClose,open,high,low,volume}`
  - `GET API/stocks/intl-search?q` -> `{quotes:[{symbol,name,exchange}]}`
- Money: currency from the symbol (Nepali NPR, `.NS/.BO` INR, `.L` GBX and so on, else USD). Totals per currency with no exchange. Today's change for lots bought today is from the buy price. Numbers `en-NP`, 2 decimals. Up and down colors go through the mono rule.
- Android: home widget, sparkline as bitmap, app screen for holdings. Refresh by WorkManager in market hours.

### 3.14 Special days (`occasions`)

- Sizes: `11` next one or add. `22` top 3. `23` up to 12.
- Actions: add, edit, remove own (with undo), pin to countdown, refresh contacts.
- Data: `birthdays_manual [{id:"manual_<ms>", name, type "birthday"|"anniversary"|"other", month 1-12, day, _source:"manual"}]` synced `bd`. Mirrored as `occasions_manual`. Contacts cache `contacts_birthdays_cache [{id:"<resourceName>_birthday_<i>" or "_event_<i>", name, type, month, day, photoUrl}]` (device, refetched after 24 h, deduped by name, type, month, day).
- Google: `GET https://people.googleapis.com/v1/people/me/connections?personFields=names,birthdays,events,photos&pageSize=200&sortOrder=FIRST_NAME_ASCENDING` (paged, 2000 max).
- Notification: type `occasion`, on the day from 9 AM, key `occasion_<name>_<type>_<year>` in `occasions_fired`.
- Avatar colors `#c0392b #c0732b #b08800 #1e8c5a #1a6aa0 #5b3db8 #a0359c #6b6b6b`, hash `31*h + char`.
- Android: home widget, app screen to manage. May also offer phone contacts (`READ_CONTACTS`) later.

### 3.15 Daily read (`dailys`)

- Sizes: `11` text only. `22`, `32` card with kind badge, author, dots, pause.
- Actions: switch quote, joke, fact, swipe, pause.
- Data: `mode` `quote|joke|fact`, `autoSlide` (30 s). Synced. Quotes and facts ship in `app/data` as `{text, author?, category}`. Pick = `floor(now/86400000) % length` (UTC day), short one is 90 characters or less. Device cache `dailys_today_<date> {quote,fact,shortQuote,shortFact}`, joke in data hub `{date,joke}`.
- Call: `GET API/joke` with `Accept: application/json` -> `{joke}`, once a day.
- Android: home widget. No auto slide or swipe: rotate on refresh and give a next button.

### 3.16 News (`rss`)

- Sizes: `11` one headline. `22`, `23` rotating card (previous, next, pause, refresh) or list view (`brief`).
- Actions: open story, turn feeds on or off, add own link (checked first), remove, OPML import and export (10 turned on at most on import).
- Data (synced): `activeFeedIds`, `customFeeds [{label,url,active}]`, `sourceMode "presets"|"all"|"custom"`, `viewMode "marquee"|"brief"`.
- Preset ids and URLs: `bbc` https://feeds.bbci.co.uk/news/world/rss.xml, `guardian` https://www.theguardian.com/world/rss, `aljazeera` https://www.aljazeera.com/xml/rss/all.xml, `dw` https://rss.dw.com/rdf/rss-en-world, `npr` https://feeds.npr.org/1001/rss.xml, `nyt` https://rss.nytimes.com/services/xml/rss/nyt/World.xml, `hn` https://news.ycombinator.com/rss, `verge` https://www.theverge.com/rss/index.xml, `techcrunch` https://techcrunch.com/feed/, `ars` https://feeds.arstechnica.com/arstechnica/index, `wired` https://www.wired.com/feed/rss, `mit` https://www.technologyreview.com/feed/, `onlinekhabar` https://www.onlinekhabar.com/feed, `setopati` https://setopati.com/feed, `ratopati` https://ratopati.com/feed, `nagarik` https://nagariknetwork.com/rss, `ktmpost` https://kathmandupost.com/rss.
- Call: `GET API/rss/feed?url` -> `{items:[{title,link,pubDate,isoDate,source}] (50 max), fetchedAt}` or `{error}`. Timeout 12 s, fresh 30 min, 100 stories max, edge 1800 s.
- Android: home widget as a scrolling list, app screen for feeds. No auto advance.

### 3.17 Expenses

- Sizes: `11` period total ("spent this week", tap for recent) or add. `22`, `32` total, budget bar, Budget and Left, recent rows, add button.
- Actions: add, edit, delete (6 s undo), search, filter by category, charts by period, CSV import (replaces after confirm), export, example, delete all.
- Data: `expense_data_<widgetId> [{id:"exp_<ms>_<6 rand>", amount (2 decimals, >0), currency, category, note? (100 max, omitted if empty), createdAt}]`, newest first, 500 max. Synced `x/<widgetId>`. Edit keeps id, currency and time of day.
- Categories: `bills, rent, groceries, health, food, shopping, tech, gifts, transport, travel, work, insurance, entertainment, other` (labels Bills & Utilities, Rent, Groceries, Health, Food & Drinks, Shopping, Gadgets, Gifts, Transport, Travel, Work/Study, Insurance, Entertainment, Other).
- Settings (synced): `currency, weekStartsOn, timeRange, weekBudget, monthBudget, yearBudget` (budgets are strings). Totals count only the current currency, entries with no currency count too. No conversion.
- CSV: header `Date,Amount,Currency,Category,Note`, note quoted.
- Network: none.
- Android: home widget with a quick add button, app screen for list, charts and CSV (file picker). Sync makes it show in the extension.

### 3.18 Pocket

- Sizes: `22` newest saves (`widgetItems`), add button. `11` newest item and count. `23` taller list.
- Actions: add or paste, open source, copy, delete with undo, folders (create, rename, color, delete), search, filter by kind or folder, group by date or website, import and export JSON.
- Data: `pocket:items [{id (UUID), kind "link"|"sentence"|"paragraph"|"code", text (20000 max), title, host, sourceUrl, favicon, folderIds[], kindLocked?, createdAt, updatedAt, deletedAt|null}]` synced `pi`. `pocket:folders [{id,name (24 max),color "slate"|"blue"|"mint"|"amber"|"rose"|"violet",order,createdAt,updatedAt,deletedAt}]` synced `pf`. `pocket:meta {schema:1, syncEnabled, lastSyncAt, driveFileId, prefs{groupBy "date", density "comfortable", previewLength "medium", wrapCode false, widgetItems 10, pageNotice true, askOnPaste true, cleanLinks true, skipDuplicates true, defaultFolderId null, foldersOpen true}}`, prefs synced `pm`.
- Colors: slate `#8b98a8`, blue `#6d9ee8`, mint `#5fb8a1`, amber `#e0a64e`, rose `#e08a9a`, violet `#a893e8`.
- Rules: kind guess (single URL = link, code markers = code, one line up to 280 = sentence, else paragraph). Duplicate = same kind and trimmed text, it moves to top. Link cleaning drops `utm_*, fbclid, gclid, mc_cid, igshid`. Tombstones 30 days. Quote links use `#:~:text=`. Old kind `word` reads as `sentence`.
- Export `pocket.json {schema:1,items,folders,updatedAt}`. Not part of the full backup.
- Network: favicons only.
- Android: home widget and app screen. Best native gain: share sheet target and "process text" selection action replace the browser context menu.

### 3.19 Tasks

- Sizes: `11` count left and first task. `22` short list with scroll fade. `23`, `33` more rows. Done tasks under the open ones (10 max).
- Actions: add, tick, edit title, date and note, delete (undo for local), pin to countdown, choose list (on this device or Google), expanded view with search.
- Data: `local_tasks [{id (UUID), title, completed, due ("YYYY-MM-DD" or null), notes|null, listId:"local", createdAt, updatedAt}]` synced `tk`. Setting `widgetItems 4`.
- Google (base `https://tasks.googleapis.com/tasks/v1`, Bearer, on 401 renew once): `GET /users/@me/lists?maxResults=100`, `GET /lists/{listId}/tasks?showCompleted=true&showAssigned=true&maxResults=100`, `POST /lists/@default/tasks {title,notes?,due?}`, `PATCH /lists/{listId}/tasks/{id}` (`status "completed"|"needsAction"`, `completed` ISO or null), `DELETE` same path. Normalized `{id,title,completed,due,notes,listId}`. `due` is sent as `YYYY-MM-DDT00:00:00.000Z` and only the date part is used. Cache 5 min, device only.
- Order: local by `updatedAt` first, then Google.
- Android: home widget with tickable rows, app screen.

### 3.20 Page Watcher

- Sizes: `22`, `23` watch rows (changed first). `11` latest change or count.
- Actions: add (price, word, whole page or a picked part), edit, pause, remove, check now, mark seen.
- Data (device, **not synced**): `watcher:items [{id,url,title,kind "price"|"word"|"page"|"part",word,part,selector,regex,interval (min: 5,15,30,60,360,1440, default 30),enabled,createdAt,signature,value,prevValue,newChange,lastCheckedAt,lastChangedAt,status "idle"|"changed"|"error",error,there?,seen?,text?,history?[{at,type "price"|"appeared"|"gone"|"new"|"text",from,to,more?}] (10 max)}]`, `watcher:meta {schema:1,prefs{}}`.
- Network: direct `GET <url>` with no cookies, `Accept: text/html`, 15 s. Reading rules are in `watcher/reading.js` and `utils.js` (noise filtering, price from JSON-LD then meta then text, block page detection, FNV-1a hash).
- Notification: type `watcher`.
- The web app cannot do this (CORS). Android can.
- Android: home widget and app screen, WorkManager checks (15 min floor, so 5 min is not possible in background). Parse with Jsoup, which handles `selector`. Pages that build content with JavaScript will fail. No point and click part picker: add from share sheet.

### 3.21 Subscriptions

- Sizes: `22` up to 3 rows sorted by next renewal. `23` all that fit plus "more". `11` monthly total, or next one.
- Actions: add (presets Netflix, Prime Video, DeepSeek, Spotify, YouTube Premium, ChatGPT, Claude, Disney+), edit, remove with undo, pause, choose tile face.
- Data: `subscriptions:items [{id (UUID), presetId|null, name, amount (number), currency "USD"|"NPR"|"INR"|"EUR"|"GBP", cycle "weekly"|"monthly"|"quarterly"|"yearly", startDate, paused}]` synced `sb`. `subscriptions:meta {schema:1, prefs{showMonthlyTotal:true}}`, prefs synced `sm`.
- Math: monthly factor 52/12, 1, 1/3, 1/12. Next date steps from `startDate` and clamps to month end. Totals per currency, paused left out. Preset colors and a hash palette are in `presets.js` and `utils.js`.
- Notification: type `subscriptions`, on renewal day from 9 AM, key `<id>_<date>`.
- Android: home widget and app screen.

## 4. App features

### 4.1 Dashboard (canvas) and layout

- Draggable grid, breakpoints `lg 48, md 40, sm 24, xs 16, xxs 8` columns, row height 8.5. Add, remove, resize, arrange `free|compact`, clean up, reset, dim widgets.
- Data: `widget_instances`, `widget_grid_layouts`, synced `w`, `l`.
- Android: the home screen is the dashboard and the launcher owns placement, so grid positions cannot be applied. Keep `l` untouched when syncing. App screen: widget list ("Widget place") with pin requests (`requestPinAppWidget`) and per instance settings.

### 4.2 Focus Mode

- Shows: big clock, greeting, date, weather, search bar with suggestions, your sites, side panels (Focus timer, next event, next special day, stock, Spotify), tasks, screen time on the site, wake lock and full screen.
- Actions: search (engines Google, DuckDuckGo, YouTube, Perplexity), open sites, control panels, exit with Escape.
- Data: `focusSearchBar, focusTasks, focusSearchTopSites, focusSearchWeb, focusSites, searchHistory, focusHeap, focusBg, focusPanels`, `fm_world_clocks`, `fm_search_engine`, `um_bookmarks`.
- Network: suggestion endpoints of the engine (`suggestqueries.google.com/complete/search?client=chrome&q=`, `ac.duckduckgo.com/ac/?q=`), plus widget calls.
- Android: full screen app screen with keep screen on. No top sites or history in search. Optional as a `DreamService` screen saver.

### 4.3 Note Mode

- Shows: the note editor full screen for the notes of the `notes` widget.
- Actions: all note actions, back to widgets.
- Data: same as Notes.
- Android: app screen. Also a launcher shortcut.

### 4.4 Look Away

- Shows: full screen break (60 s) with a message and a countdown, snooze 5, 10 or 15 min.
- Data: `lookAwayEnabled` (false), `lookAwayInterval` 20, 30 or 60 min (synced). Device `lookaway_snooze_until`, `lookaway_due`, `lookaway_shown_at`, `lookaway_notify`.
- Network: `GET API/lookaway/messages` -> `[{title,subtitle}]` (edge 1 day), with a built in fallback list.
- Notification type `lookaway`.
- Android: alarm plus high priority notification that opens a break screen. A full screen takeover over other apps is restricted (full screen intent is limited on Android 14+). Only count while the screen is on.

### 4.5 Routines

- Data: `um_routines [{id,name,enabled,icon ("star"),color (accent name),trigger{type,time,days[0-6],city,level,charging,url},actions[{type,params}]}]` synced `rt`. Triggers `manual|schedule|profile|location|battery|app`. Actions `activateProfile|setTheme|notify|toggleFocusSetting|fetchJson|embedUrl|openTab|openTabGroup|runFlow`. Focus keys `searchBar,tasks,pomodoro,event,occasion,stock,spotify`. Device `um_routine_last_run {id:ms}` (100), `um_routines_sw`, `um_routine_sw_fired`, `um_routine_page_fired`.
- Rules: same routine is claimed once per 60 s (battery 12 h).
- Android: app screen to list and edit. Works: `manual, schedule, location, battery, profile` with `notify, setTheme, activateProfile, toggleFocusSetting, fetchJson, openTab` (needs a notification tap, background app starts are blocked). Not possible: `runFlow`, `openTabGroup`, `embedUrl` in a page, trigger `app` on a URL. Keep those untouched in JSON and mark them "runs on computer".

### 4.6 Profiles

- Up to 8, each its own copy of settings, widgets and data. One per Google account. Home profile id `home`, name "Personal".
- Data: `um_profiles {v:1,activeId,items:[{id,name (24),color (accent but Default),icon,home,guessed,createdAt,account{email,name,picture}|null}]}`, `um_profiles_view`, parked data `um_ws:<id>`, `um_ws_epoch`, `um_ws_journal`. Icons `lotus, briefcase, person, book, home, heart, star, moon, music, gamepad, search, picture`. Synced only the look (`p/name,color,icon`) per account.
- Device keys that do not switch: `blocked_sites`, tour and support flags, media sessions, fired events, unread mail, location, caches, `um_mcp*`, `um_flow*`, `lookaway_*`, `rss_cache_*` (full list in `profiles/keys.js`).
- Unread mail: `GET https://gmail.googleapis.com/gmail/v1/users/me/labels/{INBOX|UNREAD}?fields=messagesUnread,threadsUnread` -> show threads. Store only the number (`um_mail_unread`).
- Android: app screen, one database or namespace per profile. Each home widget is bound to a profile. Not the same as Android work profiles.

### 4.7 Settings pages

Tabs: General (new tab view, Note Mode, Focus Mode, calendar, clock, dates in names, Look Away), Appearance (theme light, auto, dark, widget style, accent, background, motion), Widgets (arrange, dim, clean up, reset), Focus Mode, Blocked sites, Notch, Notifications (master and per type), Routines, Flows, AI access, Profiles (unread mail), Accounts (Google, Spotify, sync, earlier versions, reset), About and privacy. Search across settings. A setting that depends on another is locked with the reason, not hidden.

- Android: app screens with the same names. Blocked sites, Notch, Flows and AI access show in words that they need the extension. "New tab opens on" has no meaning (use "app opens on"). Reset keeps the tour seen flag.

### 4.8 Looks and backgrounds

- Accents (light / dark hex): Matte Black `#111111/#d4d4d4`, Strawberry `#C6262E/#FF6B78`, Rose `#B02E5C/#FF7BA5`, Orange `#B54E00/#FF9147`, Banana `#8B6500/#FFC83A`, Lime `#3E7A0A/#7EDE38`, Emerald `#0B7A45/#3DDC84`, Mint `#157A6A/#3DCFB8`, Cyan `#0E7490/#4AD5F0`, Blueberry `#1868CF/#5AAEFF`, Indigo `#3B4CCA/#8A96FF`, Grape `#7E32B8/#C08BFF`, Cocoa `#715344/#D4907F`.
- Palettes: `nord, carbon, mono, catppuccin, rose-pine, dracula, tokyo-night, everforest, monokai, terminal, gruvbox, solarized`.
- Styles: paper (pen outlines), solid, retro (one color per widget type from `theme/retro.js` `BY_TYPE`). Old names are cleaned in `theme/look.js`.
- Background `canvasBg.type`: `solid`, `orb` (ids `blueberry, strawberry, bubblegum, grape, orange, mint, latte, accent`), `default`, `custom {url}`, `photo {url,photoId,color,thumb}`. Photos: `GET API/photos/curated` -> `[{id,url,regular,small,thumb,color,author,authorUrl}]`, cached in `fm_photos_cache`.
- Android: port the tokens to a Glance and Compose theme. Pen outlines and paper as 9-patch or bitmaps. Fonts: bundle them (Glance supports only a few font families in text). Widgets cannot blur or crop the wallpaper behind them, so there is no frosted glass. Backgrounds apply to app screens only, sized to the screen. Dark mode `auto` on the web follows sun times.

### 4.9 Command palette

- Commands: open settings, profiles, widget place, arrange, Focus Mode, Note Mode, change theme, replay tour, switch profile, open Gmail.
- Android: not needed. Closest: app shortcuts and a search field in the app.

### 4.10 Notifications

- Types and times are listed per widget. Titles and texts are in `app/constants/notifications.js`, copy them exactly. Feed of the last 5 in `um_notch_feed [{id,type,title,message,at,target?}]`.
- Android: one notification channel per type, `POST_NOTIFICATIONS` permission, exact alarms for timers and events, WorkManager for the daily 9 AM checks. Works with the app closed, which the web cannot.

### 4.11 Notch

- A floating bar on web pages with modules `pomodoro, events, tasks, alerts, media, budget, date, weather, topSites, bookmarks, actions, countdown, rain`. Quick actions: save to Pocket, watch page, block site.
- Data: `notch_settings {enabled,position,modules,options,behavior}`, `um_notch_events`, `um_notch_feed`, `um_notch_feed_seen`, `um_notch_ambient`.
- Android: **not possible** as is (no drawing on web pages). Closest: ongoing notification, Quick Settings tile and share sheet. Keep the synced notch settings untouched.

### 4.12 Blocked sites

- Data (device, **not synced**): `blocked_sites [{domain,infinite,blockedUntil,totalDurationMs}]` or `{domain,dailyLimitMinutes,dailyAnchor}`, `um_daily_usage {<domain>:{anchorTs,usedMs}}` (24 h window, idle after 60 s). `strictBlocking` locks the list. Never blocks localhost or the undistracted.me hosts.
- Android: **not possible** as is. An app cannot block pages inside a browser without an accessibility service or a local VPN for domains. Both are heavy and the Play Store limits them. Closest: app blocking or time limits with usage access. Treat as a later, separate decision.

### 4.13 Flows

- Records and replays clicks and typing on web pages. Stored encrypted: `um_flow:<id>`, plain metadata `{id,name,createdAt,updatedAt,stepCount,inputCount,inputsReady,needsYou,flags{visible,allowUnattended,waitMs,testedAt}}`, flow `{v:1,startUrl,steps,inputs}`, `um_flows_order`, `um_flow_runs` (30). Not synced.
- Android: **not possible**. No control of browser page content. Closest: none. Show "needs the extension".

### 4.14 AI access (MCP)

- The extension talks to a local bridge on `ports 47821 to 47825` with a token. Config `{enabled,token,allowWrites,groups{blocking,pocket,events,profiles,subscriptions}}`. Activity log 50.
- Android: **not possible** as designed (the AI app and bridge run on a computer). Data added on the phone reaches desktop AI through sync.

### 4.15 Export and import

- File `undistracted-me-YYYY-MM-DD.json` = `{undistracted_me:{<storageKey>: parsed value}, exported_at (ISO)}`.
- Keys with prefixes `undistracted_, widget_, countdown_, fm_, gcal_, contacts_, spotify_, pomodoro_, location_state, auto_theme_coords, blocked_sites, birthdays_manual, expense_data_, language, app_accent, app_mode, defaultView, focusDateFormat, widget_enabled_ids` plus `um_bookmarks, um_routines`.
- Left out: tokens, caches, sync data, `widgetSettings_notes`, `fm_photos_cache`, `fm_selected_photo_id`, `fm_current_photo_id`, `fm_pomodoro`, `weather_cache_v1`, `dailys_joke_cache`, `holidays_*`, `pomodoro_timer_state_*`, `rss_cache_*`, `expense_migrated_*`. Note fields `notes, idx, text` are stripped. Import keeps current notes, clears portable keys, restores, reloads.
- `local_tasks`, Pocket and subscriptions are not in this file (Pocket has its own export).
- Android: app screen with the system file picker, same format both ways.

### 4.16 Smaller things

- Quick tour, What's new, review and support prompts: app screens, Play in-app review.
- Telemetry and usage snapshot: decide later, keep off by default.
- `env.js`: sync, Notch, notifications, blocked sites, Flows, AI access, profiles, top sites, Page Watcher, save to Pocket from any page, media in other tabs and routines while closed are extension only on the web. Android gets sync, notifications, profiles, Page Watcher, Pocket saving, media and routines natively.

## 5. Open questions and risks

1. Can an Android OAuth client see the extension's `appDataFolder` files? Test first.
2. The token endpoint has no Android redirect URI. If direct Google auth does not work, the backend needs one.
3. Spotify needs an Android redirect URI in its dashboard (not needed for `MediaSessionManager`).
4. `pomodoro_history` and watched pages are not synced. Adding them means a `map.js` change in the extension.
5. Grid layouts do not map to a launcher. Never rewrite `l` from the phone.
6. Widget data is keyed by instance id. A widget placed on the phone must pick an existing instance or create a new synced one.

## 6. Checklist

| item | widget | app screen | sync | status |
|---|---|---|---|---|
| Sync engine and Google sign in | none | sign in, sync status | all | todo |
| Theme, accents, palettes, card styles | all | Appearance | `s` | todo |
| Clock | yes | settings | `ws` | todo |
| Date | yes | settings | `ws` | todo |
| Progress | yes | settings | `ws` | todo |
| Countdown | yes | list and add | `cd`, `k` | todo |
| Events | yes | agenda and add | `ev` | todo |
| Calendar | yes | day sheet | `ws`, `ev` | todo |
| Focus timer | yes | timer and history | `ws` only | todo |
| Notes | yes (read) | editor | `n` | todo |
| Weather | yes | place and settings | `ws` | todo |
| Bookmark | yes | add | `ws`, `bm` | todo |
| Top sites | bookmarks or apps instead | none | `k` kept | todo |
| Now playing | yes | accounts | none | todo |
| Stocks | yes | holdings | `ws` | todo |
| Special days | yes | list and add | `bd` | todo |
| Daily read | yes | settings | `ws` | todo |
| News | yes | feeds | `ws` | todo |
| Expenses | yes | list, charts, CSV | `x`, `ws` | todo |
| Pocket | yes | library and share target | `pi`, `pf`, `pm` | todo |
| Tasks | yes | list and add | `tk`, Google | todo |
| Page Watcher | yes | list and add | none | todo |
| Subscriptions | yes | list and add | `sb`, `sm` | todo |
| Dashboard and widget place | pin requests | widget list | `w`, `l` kept | todo |
| Focus Mode | none | full screen | `s`, `k` | todo |
| Note Mode | shortcut | editor | `n` | todo |
| Look Away | none | break screen | `s` | todo |
| Routines | none | list and edit | `rt` | todo |
| Profiles and unread mail | per widget profile | profiles | `p` | todo |
| Settings pages | none | settings | `s` | todo |
| Backgrounds | no | app screens only | `s`, `k` | todo |
| Command palette | none | app shortcuts | none | todo |
| Notifications | none | channels and settings | `s` | todo |
| Notch | tile and notification instead | notice | `s` kept | todo |
| Blocked sites | none | notice | none | todo |
| Flows | none | notice | none | todo |
| AI access | none | notice | none | todo |
| Export and import | none | data screen | file | todo |
| Tour and what's new | none | first run | none | todo |
