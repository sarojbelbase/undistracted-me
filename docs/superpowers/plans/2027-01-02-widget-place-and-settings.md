# Widget place and settings: design and build plan

**Goal:** every widget of the extension is in the Widget place with a real preview, a count and its own settings. Every look can be picked. A tap on a home screen widget always leads somewhere useful. The frame looks right on every launcher.

**Why:** the owner tried the first build. The Widget place was empty, a tap on a widget did nothing, no widget had settings, only Paper could be seen and the frame looked broken. This plan is the answer to that list, in that order.

**It builds on** `docs/superpowers/plans/2027-01-01-android-app.md` ("the main plan") and replaces its T4.9. Its sections 1 to 4 (how work is run, contracts, recipes R1 to R3) still hold. Where this plan names T3.x, T4.x or T5.x, the facts and extra tests of that block are part of the task here.

## 0. Rules for every task

- Work only in `mobile/` and `.github/workflows/mobile.yml`. Never change `app/`, `api/`, `tests/`, `scripts/`, `landing/` or `package.json`. Reading them is expected.
- Builds only by `mobile/tools/gw <tasks>`, never `./gradlew`, never `clean`, never `--stop`.
- **Start from the merged result of the three fix branches** `task/Q2fixA`, `Q2fixB` and `Q2fixC`. They change `App`, `Graph`, `AppNav`, `FeatureEntry`, `MainActivity`, `ConfigActivity`, `WidgetPusher`, the widget manifest and the Expense, Notes, Tasks and Pocket files. Read those files again before touching them. Code shown here was read before that merge.
- Pictures live in a public repo. `mobile/` already tracks about 75 MB of them. A task may keep **at most 2 pictures in git, each under 300 KB**. Pictures for looking at go to `mobile/build/look/`, which is not tracked. Never record all pictures again and commit them.
- Words people see are short and plain, in `strings_<feature>.xml`. No em-dash, no comma before the last "and" or "or", no emoji. Use the extension's own words where this plan gives no others.
- Colors come from `UmTheme.colors` or `WidgetTheme`. Time, zone and ids come in as parameters. No repeating timer and no wakeup alarm to draw.
- A setting writes the same register as the extension and nothing the person did not choose (`ws.settings` already does this). A phone only choice never goes into `s/` or `ws/`.
- Screens take a state and an `act` function with no repo inside, so that they can be tested and drawn without a database.
- Every control has a name for TalkBack and is 48 dp high.
- Tests first, then code, then look at the picture, then the done-when command.

## 1. What is wrong today and why

| What the owner saw | Cause | Fixed in |
|---|---|---|
| Widget place says "No widgets here yet" | `app/home/WidgetsScreen.kt` is only `EmptyPlace(...)` | A2 |
| Clock and Date do nothing on tap | `ClockFace`, `DateFace` and `ProgressFace` call `WidgetCard` without `onClick` | A1 |
| No settings for any widget | No settings model exists. `ConfigActivity` only offers a list and "hide", and closes by itself when there is nothing to choose | W0, A1 |
| Only Paper | `LookStore.save()` is never called, so the app always draws the default look. There is no screen to pick one. Widgets already read `s/cardStyle` and redraw when it changes | A3 |
| Grey uneven bars for a frame | The 9-patch of `export-pen.mjs` stretches a wobbly middle, so the wobble becomes a thick bar | A4 |
| Corners cut off | The line lies on the very edge with a radius of 9 to 11 dp. Launchers cut with up to 28 dp | A4 |
| The launcher's list shows no picture | No `previewImage`, no generated preview, no description | B1 |

## 2. Every widget and every setting

How to read the tables:

- **Key** is the field in `ws/<instance>/` unless a full path is written. All of them sync, unless the table says "phone".
- **Calendar row**, shared: label "Calendar", hint "For the dates here", options `Follow Settings`, `English (AD)`, `Nepali (BS)`, default Follow Settings. The stored words differ per widget and are given each time.
- **Color**, for every widget: `retroColor`, default `""` (Automatic), else `blush rose coral apricot mustard olive sage mint teal lilac plum sand black white`. It counts only in Retro. In another style the row is locked: "Only Retro gives each widget its own color". Its action "Change style" opens Appearance.
- **Phone rows**, for every widget that is placed: Profile, What it shows (section 4.3) and, where marked, a hide switch in `binding.local.hide`.

### 2.1 State

| Type | Name | Group | Android widget today | Screen today | Done by |
|---|---|---|---|---|---|
| clock | Clock | Time & date | yes | needs none | A1 |
| dateToday | Date | Time & date | yes | needs none | A1 |
| calendar | Calendar | Time & date | no (records are there) | no | C1 |
| progress | Progress | Time & date | yes | needs none | A1 |
| pomodoro | Focus timer | Focus | no | no | E1 |
| tasks | Tasks | Focus | yes | yes | A1 |
| notes | Notes | Focus | yes | yes | A1 |
| events | Events | Plan ahead | no (records are there) | no | C1 |
| occasions | Special days | Plan ahead | no (records are there) | no | C2 |
| countdown | Countdown | Plan ahead | no (records are there) | no | C2 |
| expense | Expenses | Money | yes | yes | A1 |
| stock | Stocks | Money | no | no | D2 |
| subscriptions | Subscriptions | Money | no (records are there) | no | B3 |
| weather | Weather | Info & media | no | no | D1 |
| rss | News | Info & media | no | no | D3 |
| dailys | Daily read | Info & media | no | no | C3 |
| media | Now playing | Info & media | no | no | E2 |
| bookmark | Bookmark | Links & saves | no | no | C3 |
| quickAccess | Top sites | Links & saves | no | no | C3, as Bookmarks |
| pocket | Pocket | Links & saves | yes | yes | A1 |
| watcher | Page Watcher | Links & saves | no | no | E3 |

### 2.2 Settings, on Android as in the extension

| Widget | Label and hint | Choices | Default | Key |
|---|---|---|---|---|
| Clock | Time format. "For every clock here" | Follow Settings `system`, 24-hour `24h`, 12-hour `12h` | `system` | `format` |
| Clock | More clocks. "Up to two cities under the time" | search "Search a city or country", quick picks Europe/London, America/New_York, Asia/Kathmandu, Asia/Tokyo, Asia/Dubai, Australia/Sydney. Each row says "2h 30m ahead", "2h 30m behind" or "Same time". Nothing found: "No city or country by that name" | `[]` | `timezones` |
| Date | Calendar row | `system`, AD is `en`, BS is `ne` | `system` | `language` |
| Progress | Period. "What fills up" | Day, Week, Month, Year | `day` | `period` |
| Progress | Calendar row | `system`, `ad`, `bs` | `system` | `calendar` |
| Calendar | Calendar row | `system`, `ad`, `bs` | `bs` | `calendarType` |
| Calendar | Holidays. "Colors the public holidays" | on, off | on | `showHolidays` |
| Calendar | Other date. Android hint: "Shows the English or Nepali date small in each day" (the extension shows it on hover) | on, off | off | `showOtherDate` |
| Countdown | Countdown to. "Pick one of yours" | Automatic (next event, then next countdown), then each countdown, event and special day | Automatic | `k/countdown_pinned_<instance>`, a JSON string |
| Events | Google Calendar. "Your main calendar. It stays on this phone." | connect or the account with Sign out | off | the profile's account |
| Special days | Google Contacts. "Birthdays from your contacts. They stay on this phone." | connect or the account | off | the profile's account |
| Special days | Added by you | list with add, edit and remove | empty | `bd` |
| Focus timer | Sound. "Rings once when the time is up" | on, off | on | `soundEnabled` |
| Focus timer | Rain. "Soft rain while the timer runs" | on, off | off | `rainSound` |
| Focus timer | Breaks. "A break starts by itself after each session" | on, off | off | `autoBreak` |
| Focus timer | Break length. "Longer ones suit longer sessions". Locked while Breaks is off | 5, 10, 15 min | 5 | `breakDuration` |
| Notes | In Note Mode: Clock and date. "Time and day above your note" | on, off | on | `showClock` |
| Notes | In Note Mode: Calendar row | `system`, `gregorian`, `bikramSambat` | `system` | `dateFormat` |
| Notes | In Note Mode: Weather. "The temperature beside them" | on, off | on | `showWeather` |
| Weather | Location. "Which place to show" | My location, Kathmandu, London, New York, search "Search a city" | `null`, my location | `location` as `{name,lat,lon}` |
| Weather | Style. "Flat icon or a living sky". On Android the sky is a still picture, hint "Flat icon or a picture of the sky" | Minimal `minimal`, Expressive `expressive` | `minimal` | `style` |
| Weather | Temperature | °C `metric`, °F `imperial` | `metric` | `unit` |
| Weather | Air quality. "Adds how clean the air is" | on, off | on | `showAQI` |
| Weather | Sunrise and sunset. "Shows the one coming next" | on, off | on | `showSunTimes` |
| Bookmark | Link, Name | text, text | empty | `url`, `name` |
| Bookmark | Icon | Site icon `favicon`, Letter `letter` | `favicon` | `iconMode` |
| Stocks | On the card. "The first one shows on the smallest size" | up to 3, sorted by hand, remove, "Add stock". Empty: "Nothing on the card yet" | `["NEPSE"]` | `symbols`, with `names` |
| Stocks | Your shares | lots for each symbol, in the screen | `{}` | `holdings` |
| News | Sources | by topic, from `shared/feeds.json`, 10 at most | `hn bbc guardian` | `activeFeedIds` |
| News | Your own | add a link, turn off, remove with undo, import and export OPML | `[]` | `customFeeds`, `sourceMode` |
| News | Layout. "One big story or a list of headlines" | One story `marquee`, Headlines `brief` | `marquee` | `viewMode` |
| Daily read | Show. "What the card reads out" | Quote, Joke, Fact | `quote` | `mode` |
| Expenses | Currency. "Other currencies stay in the list but do not count" | `shared/currencies.json` | `USD` | `currency` |
| Expenses | Track by. "What the card adds up" | Week, Month, Year | `week` | `timeRange` |
| Expenses | Weekly, Monthly or Yearly budget. "The card shows what is left of it" | amount, empty says "No limit" | `""` | `weekBudget`, `monthBudget`, `yearBudget` |
| Pocket | New saves go to. "When you do not pick a folder yourself". Only with folders | No folder, then folders | none | `pm/defaultFolderId` |
| Pocket | Fold long code | on, off | off | `pm/wrapCode` |
| Subscriptions | Smallest size. Android hint: "What the small card shows" | Total `true`, Next bill `false` | `true` | `sm/showMonthlyTotal` |
| Tasks, Top sites, Page Watcher, Now playing | no settings of their own in the extension | | | |

### 2.3 Different on Android

| What | On Android |
|---|---|
| Hide what is private (phone row) | Notes and Expenses have it today. Stocks, Subscriptions, Events and Pocket get it too. Labels: "Hide the text", "Hide the amounts", "Hide the details", "Hide what is saved". Hint for all: "On this phone only" |
| Tasks: which list | Phone row "Shows": Your tasks or Google Tasks, as the switch on the card. "Google Tasks" is locked without an account: "Sign in to use Google Tasks" |
| Notes: which note | Phone row "Shows": the last note opened, or one picked note. In `binding.local.note` |
| Daily read: Change by itself (`autoSlide`) | Not shown. A widget that changes each 30 seconds would drain the battery. A tap on the card brings the next one. The stored value is kept |
| Expenses and Pocket: import, export, example, delete all | They stay in the app screen. The settings page has one row "Import, export and delete" which opens that screen |
| Top sites | Chrome does not tell other apps which sites you visit. On the phone the same place in the list holds **Bookmarks**, a grid of the synced bookmarks. Its page says "Top sites needs the extension. Here you get your bookmarks." `k/hidden_top_sites` is never touched |
| Now playing: Browser tabs | Not on a phone. In its place: "Music on this phone. See and control any music app." with a button "Allow" for notification access. Spotify row as in T4.8 |
| Page Watcher | The list stays on the phone. Its page says "Pages you watch here are checked by this phone" |
| Stored keys without a row (`weekStartsOn`, `widgetItems`) | No row, as in the extension. Values are kept |

## 3. The Widget place

### 3.1 Layout

Phone, under 600 dp wide:

```
Widget place
3 on your home screen
[ Search widgets                         ]
( All ) ( Added 3 ) ( Time & date ) ( Focus ) ...      one row that scrolls

On your home screen                                     only with All and no search
  [icon] Clock            Kathmandu and London       >
  [icon] Expenses         Home, this week            >
  [icon] Expenses         Work, this month           >

Time & date
  +--------------+  +--------------+
  |  real face   |  |  real face   |    drawn in the look in use
  +--------------+  +--------------+
  Clock          2  Date               the number only when placed
  Time here and     Today's date in
  in two more ..    English or Nepali
  [    Add     ]    [    Add     ]
```

- Grid `GridCells.Adaptive(minSize = 136.dp)`, 16 dp at the sides, 12 dp between. The face is made for the real width of its cell and a height of 0.8 of it, **not** made big and then scaled down, so its words can be read.
- The whole card opens the widget's page. "Add" adds at once. Two targets, both 48 dp.
- From 600 dp the grid is the list pane of the existing two pane layout (`metadata = list(...)`) and the widget's page is beside it. Nothing picked: "Pick a widget to see its settings".
- The order of groups and widgets is that of `app/widgets/catalog/groups.js`.

### 3.2 The page of one widget

One page for a type, placed or not. Settings are always there, also before the widget is on the home screen.

```
<  Clock
   +------------------------------+
   |          real face           |
   +------------------------------+
   ( Small ) ( Medium ) ( Large )             only changes the preview
   Time here and in two more cities
   [ Add to home screen ]                     "Add another" when one is placed

   Which one      ( Clock · Home ) ( Clock · Work )     only with two or more
   Settings       the widget's own rows, section 2.2
                  Color
   On this phone  Profile, Shows, Hide ..., only for a placed widget
   Open Tasks     >                            only when it has a screen
   To remove it, hold it on your home screen and drag it away.
```

The sizes of the preview are 150 x 150, 320 x 150 and 320 x 300 dp, scaled down only when the pane is narrower.

### 3.3 States and words

| Where | Words |
|---|---|
| Count | `1 on your home screen`, `3 on your home screen`, `None on your home screen yet` |
| Chips | All, Added, then the group names |
| Nothing under Added | Title "Nothing added yet", line "Tap Add on a widget and it goes to your home screen." Button "See all" |
| Search finds nothing | "No widgets found", "Try another word" |
| Button | `Add`, while the launcher asks `Adding` |
| After it was placed | Notice for 4 s: "Clock is on your home screen" with "Settings" |
| Launcher cannot pin | Dialog "Add it by hand": "1. Hold an empty spot on your home screen.", "2. Tap Widgets.", "3. Find Undistracted Me and drag Clock out." Button "Got it" |
| Not built yet | The icon of the widget in a plain card in place of the face, `Coming soon` in place of Add. Its page: "Coming soon", "It already works on your computer." No dead button and no settings |
| Needs something | Under the face, as the extension says it: Events "Sign in to see Google events too". The widget can still be added |
| Sample data | Under the preview on the page: "With made up content" |

Lines of the cards are those of `app/widgets/catalog/copy.js`. Changed for the phone: pocket "Links and text you saved", watcher "Tells you when a page changes", quickAccess (name "Bookmarks") "Your bookmarks in one grid", bookmark "One link you open often".

Search works like the extension: start of a word in the title, the line, the keywords (from `copy.js`, kept with the strings) or the group name.

### 3.4 What is counted

The truth is the system: `AppWidgetManager.getAppWidgetIds(provider)` of each built type, kept only when `widget_binding` has a row for the id, because some launchers leave ids of a cancelled setup behind. It is read again on resume and when the bindings change. The number of widgets the **computer** has is not shown, it would only confuse.

### 3.5 Adding

- `AppWidgetManager.requestPinAppWidget(provider, extras, callback)`. `extras` holds `EXTRA_APPWIDGET_PREVIEW` with the face in the look in use.
- A pinned widget does **not** open the setup screen on most launchers. So the callback does the setup: a broadcast to a receiver that is not exported, `FLAG_MUTABLE` (the system adds `EXTRA_APPWIDGET_ID`), with an explicit component and with type, profile, instance and local. The receiver checks that the id belongs to our provider of that type, then binds.
- The system tells nothing when the person says no. So "Adding" goes back to "Add" on the next resume or after 10 s.

## 4. Settings of a placed widget

### 4.1 One page, two doors

`WidgetSettingsPage` lives in the `widgets` module and is the lower part of section 3.2. It is used by the page in the app and by `ConfigActivity`. So a widget has the same settings from the app, from a tap and from the launcher.

`ConfigActivity` becomes: the widget's icon and name, the page and one button. First setup: "Add", which returns `RESULT_OK`. Later: "Done". Changes count at once, so "Done" only closes. Back during first setup cancels and writes nothing.

### 4.2 What a tap does

| Widget | Tap on the card | Other taps |
|---|---|---|
| Clock | its settings | |
| Date | its settings until C1, then Calendar on that day | |
| Progress | its settings | |
| Notes | that note, as today | add |
| Tasks | Tasks, as today | check, row, add |
| Expenses | Expenses, as today | row, add |
| Pocket | Pocket, as today | copy, row, add |
| Events | Events | row opens the event, add, join call |
| Calendar | the day in Events | arrows, Today |
| Countdown | the Countdown screen on that one | add when empty |
| Special days | Special days | row, add |
| Subscriptions | Subscriptions | row, add |
| Focus timer | the timer screen | play, pause, reset |
| Weather | Weather | refresh when old |
| Stocks | Stocks | row opens that one |
| News | the story in a Custom Tab | next, row |
| Daily read | the next one | |
| Bookmark | the link in a Custom Tab. Without a link: its settings | |
| Bookmarks (Top sites) | the site tapped | add, more |
| Now playing | the player app | play or pause, next, previous. Without access: its settings |
| Page Watcher | Page Watcher | row opens the page, check now |
| Any, list removed or not set up | its settings, as today | |

Long press: on Android 12 and later the launcher shows its own pencil or "Settings" and opens `ConfigActivity`. On older ones the Widget place does it. `widgetFeatures` becomes `reconfigurable|configuration_optional`: on Android 12 and later a widget is placed without a question. When there are several lists to choose from, its face says "Pick a list" and a tap opens the settings, which works today.

### 4.3 The phone rows

| Row | Words | Does |
|---|---|---|
| Profile, only with two or more | "Profile", hint "Whose things it shows" | Binds again with the same type in the other profile (`Bindings.choose`, else the first) |
| Shows, widgets that hold a list | "Shows", options are the lists by `summary`, then "New list" with the note "A new list also shows on your computer." | Binds another instance |
| Settings from, Clock, Date, Progress, Weather, Stocks, News, Daily read | "Same settings as", options are the instances, then "Its own settings" with the note "Your computer gets one more too." | Same call, other words, as these hold no list |
| Hide | section 2.3 | `binding.local.hide` |

Under the synced rows stands one quiet line: "These also change on your computer." Without an account: no line.

## 5. Settings of the app

Order on the Settings tab: Appearance, General, Notifications, Widgets and battery, Accounts & data, Profiles, Focus Mode, About & privacy. Below them under "On your computer": Notch, Blocked sites, Flows, AI access, each opening a page with the extension's own `elsewhere` words from `app/components/settings/copy/`. A page that is not built yet is not in the list.

### 5.1 Appearance

On top one real widget (Expenses, sample "full") and a small app card, both in the look in use, so every choice shows at once.

| Row | Choices and hints | Register |
|---|---|---|
| Theme | Light "Bright and clear, all day", Auto "Light by day, dark once the sun is down", Dark "Easy on the eyes, all day" | `s/mode`, default `light` |
| Widget style, four cards with a small real face | Paper "Warm paper with a soft grain", Glass "See through, your wallpaper shows", Retro "Old print colors. Each widget has its own, in its settings.", Solid "One set of colors for everything" | `s/cardStyle`, default `paper`, **and** `s/modePrefs/<light or dark>` = `{cardStyle}` as `setCardStyle` in `useSettingsStore.js` does. Dark also when the mode is `auto` |
| Colors, only for Solid | the 12 of `shared/palettes.json`, each as its own small page with its name | `s/palette`, default `nord` |
| Accent color. "Buttons, links and whatever should catch your eye" | the 13 of `shared/accents.json`, each named for TalkBack | `s/accent`, default `Cocoa`. Locked in Retro: "Retro keeps the accent you used last. Switch style to change it." Locked in Solid: "Solid has its own accent. Yours is back in any other style." |
| Use a different look on this phone. "Your computer keeps its own" | off, on | phone. On copies today's look, later choices go only there. Off goes back to the synced look |
| Follow the phone, only while the row above is on. "Dark when your phone is dark" | off, on | phone, takes the place of Theme, which is then locked: "Your phone decides" |

Glass is not frosted on a home screen, Android gives a widget no blur. Background and "Same in Focus Mode" have no row here. They come with Focus Mode (T5.1). Their values are never touched.

### 5.2 General

| Row | Choices | Register |
|---|---|---|
| Calendar. "For every date you see, unless a widget has its own" | English (AD) `gregorian`, Nepali (BS) `bikramSambat` | `s/dateFormat` |
| Clock | 24-hour `24h`, 12-hour `12h` | `s/clockFormat` |
| Dates in names. "Type “tomorrow 7pm” in a name and the date fills in" | on, off | `s/titleDates`, default on |
| App opens on. "On this phone" | Today, Records, Widget place | phone, default Today |

Look Away comes with T5.2. "New tab opens on" has no meaning here and is left out.

### 5.3 Notifications

The words and ids of `app/components/settings/copy/notifications.js`. Main switch `s/notificationsEnabled`, then `s/notificationTypes/<events|occasion|countdown|pomodoro|watcher|subscriptions>`. The rows are locked while the main one is off: "Notifications are off. Turn them on and pick what you want." Above them, when Android refuses: "Android does not let this app notify you." with "Open settings". A kind is listed only when the phone can send it.

### 5.4 Widgets and battery

"Refresh in the background. Weather, stocks and news. Less often saves battery.": 30 min, 1 hour, 3 hours, Off (phone, default 1 hour). "Exact alarms" with its state and a button. "Last refresh" and "Last sync" as plain lines. Dim, Clean up and Reset of the extension belong to the launcher here and are left out.

## 6. Frame, corners and previews

### 6.1 The card

- One radius for every style. Android 12 and later: `@android:dimen/system_app_widget_background_radius`. Older: 16 dp. In `res/values/dimens_card.xml` and `res/values-v31/dimens_card.xml` as `um_card_radius`. All card drawables use it in place of 9, 10, 11, 16 and 24 dp.
- The card fills the whole box. Its root has `appWidgetBackground()` and `cornerRadius(R.dimen.um_card_radius)` (Android 12 and later). Then the launcher sees that the card rounds itself and does not cut it a second time.
- The grain layer no longer needs its 3 dp inset where the root clips. Older versions keep it.

### 6.2 The pen line

- It lies **5 dp inside** the edge, so no launcher can cut it. Its radius is the card's radius minus 5, at least 8 dp.
- 9-patches for line radii 11, 15, 19, 23 and 27 dp, one picture each, in white with alpha. `edgeTint` gives the color from `--pen-line`, light and dark. That is 5 files in place of a set per mode. At run time the next smaller or equal radius is taken.
- **All wobble is inside the fixed corner parts.** Where a corner part ends, the line has exactly its normal offset and its normal width of 1.5 dp, and the part that stretches is one straight pixel. So an edge can never turn into a bar. The corner parts reach 12 dp past the arc, which keeps the drawn by hand feeling: a thin start, a thicker turn, 0.5 dp of wander.
- Under 88 dp in width or height the corner parts do not fit. There a plain 1.5 dp line of the same color and radius is used (`card_line_small.xml`).
- The words keep clear of the line: `FaceBox.padX` and `padY` are at least 12 dp from 120 dp on, and 8 dp below. That also clears a corner of 28 dp.

### 6.3 Previews

- One source: `samples()["full"]`, never a person's own data.
- In the app: `WidgetPreview` (section 7) turns a face into `RemoteViews` and shows them, touch turned off. Below Android 12 lists inside a preview stay empty, so there the shipped picture is shown.
- Launcher, all versions: `previewImage`, a WebP of 640 x 460 px, Paper light, under 25 KB, made by a test and checked in to `res/drawable-nodpi/preview_<type>.webp`. `android:description` is the line of the card.
- Launcher, Android 15 and later: Glance `providePreview` and `GlanceAppWidgetManager.setWidgetPreviews`, in the look in use. Sent after an app update and after a changed look, not more than once an hour, because the system limits it.

## 7. Contracts (made by W0, used by everyone)

```kotlin
// widgets/core/WidgetPanel.kt
/** The own settings of a widget. Draws rows only: no title, no frame, no scrolling. */
fun interface WidgetPanel { @Composable fun Rows(scope: PanelScope) }

class PanelScope(
    val ws: Workspace, val key: WidgetKey,
    val settings: JsonObject,                          // ws.settings.widget(id), defaults filled in
    val set: (field: String, value: JsonElement) -> Unit,
    val placed: Boolean,
    val setLocal: (field: String, value: JsonElement?) -> Unit, // binding.local, null removes
    val openFeature: (item: String?) -> Unit,
)
// new members of WidgetSpec, both with a default
val panel: WidgetPanel? get() = null
val sharesList: Boolean get() = false                  // true: "Shows", false: "Same settings as"

// widgets/core/WidgetSettingsPage.kt
@Composable fun WidgetSettingsPage(type: String, appWidgetId: Int?, source: SettingsSource, openFeature: (String, String?) -> Unit,
    changeStyle: () -> Unit, modifier: Modifier = Modifier)

// widgets/core/WidgetPins.kt
object WidgetPins {
    fun placed(context: Context): Flow<List<Placed>>   // Placed(appWidgetId, type, profileId, instanceId)
    fun canPin(context: Context): Boolean
    suspend fun pin(context: Context, type: String): Boolean
}

// widgets/core/WidgetPreview.kt
object WidgetPreview { suspend fun views(context: Context, type: String, size: DpSize, look: Look, sample: String = "full"): RemoteViews? } // null: not built
@Composable fun WidgetPreviewBox(type: String, look: Look, modifier: Modifier = Modifier)

// app/widgetplace/Keys.kt
@Serializable data object WidgetsKey : NavKey          // exists in AppNav, stays there
@Serializable data class WidgetPageKey(val type: String, val appWidgetId: Int? = null) : NavKey

// app/LookSource.kt
class LookSource { val look: StateFlow<Look>; val own: StateFlow<Boolean>; suspend fun set(key: String, value: String); suspend fun setOwn(on: Boolean) }
```

`isBuilt(type)` is the bool `widget_<type>_on` of the slot. A later feature task turns it on and its card, count, settings and preview appear by themselves. It touches no file of the Widget place.

## 8. Order of work

At most three builders at once. Tasks of one group touch different files. Group 1 has four, the fourth starts when a place is free. `mobile/docs/parity.md`, manifests, build files, `AppNav.kt`, `Graph.kt` and both registries are the lead's, except where a task owns one by name.

| Group | Tasks | The owner sees |
|---|---|---|
| 0 | W0 | nothing yet |
| **1** | **A1** settings and taps, **A2** Widget place, **A3** looks, **A4** frame | **everything on his list. Send an APK after this group** |
| 2 | B1 launcher previews, B2 Notifications, B3 Subscriptions | pictures in the launcher, notices, widget 8 |
| 3 | C1 Events and Calendar, C2 Countdown and Special days, C3 Daily read, Bookmark and Bookmarks | widgets 9 to 15 |
| 4 | D1 Weather, D2 Stocks, D3 News | 18 |
| 5 | E1 Focus timer, E2 Now playing, E3 Page Watcher | all 21 |
| 6 | F1 the other settings pages, F2 one family | the finish |

### W0 Contracts. Lead, alone
- [ ] **Files:** new: the files of section 7 under `mobile/widgets/src/main/kotlin/me/undistracted/widgets/core/`, `widgets/core/WidgetCard.kt`, `widgets/core/RepoWidgetSource.kt`, `mobile/app/src/main/kotlin/me/undistracted/app/widgetplace/{Keys,WidgetPage}.kt`, `app/LookSource.kt`, `app/settings/{appearance/AppearanceEntry,general/GeneralEntry,notifications/NotificationsEntry,widgets/BatteryEntry}.kt` with `strings_*.xml` for each and for `widgetplace`. Changed: `UmGlanceWidget.kt`, `WidgetPusher.kt`, `AppNav.kt`, `FeatureRegistry.kt`, `Graph.kt`, `widgets/src/main/AndroidManifest.xml`.

1. Merge the three fix branches. `mobile/tools/gw checkFast`.
2. Move `WidgetCard` out of `UmGlanceWidget.kt` and `RepoWidgetSource` out of `WidgetPusher.kt`, each into its own file, nothing else changed.
3. Add the contracts with empty bodies that compile: `pin` gives `false`, `placed` gives an empty list, the page draws nothing. `LookSource` gives the look of today. `Graph` gets `lookSource`.
4. `AppNav`: `entry<WidgetsKey>` gets the list metadata, `entry<WidgetPageKey>` calls `WidgetPage`. The four settings entries are in the registry with `place = Hidden`.
5. Manifest: the receiver `.core.PinnedReceiver`, `exported="false"`, as an empty class.

**Done when:** `mobile/tools/gw checkFast :widgets:testDebugUnitTest :app:testDebugUnitTest` passes with no picture changed.

### A1 Settings for the seven built widgets and the taps. Sonnet
- [ ] **Files:** `widgets/core/{WidgetSettingsPage,ConfigActivity,WidgetPusher}.kt` (only `bind` and what the page needs), `widgets/{clock,datetoday,progress,notes,tasks,expense,pocket}/` with a new `<X>Settings.kt` each, their `strings_w_*.xml`, `strings_w_core.xml`, all `xml/widget_info_*.xml` (only `widgetFeatures`), tests `WidgetSettingsTest.kt`, `ClockSettingsTest.kt`, `TapTest.kt`. Not: `WidgetCard.kt`, `FaceBox.kt`.

1. `SettingsSource` is a small interface (workspace of a profile, profiles, bindings, bind) which the pusher implements, so tests use a fake.
2. Build `WidgetSettingsPage` in the order of section 3.2: own rows, Color, phone rows. Use `UmRow`, `UmToggle`, `UmSegmented`, `UmSelect`, `UmLocked`.
3. Write the seven panels from section 2.2. Clock cities: ids and search words from `shared/timezones.json`, two at most, the third pick is refused with "Two cities at most". Time differences by `java.time` with the `now` and `zone` given, not by the machine's own.
4. Shared helpers `CalendarRow(value, words, set)` and `ColorRow` in `widgets/core/PanelRows.kt`. Later panels use them.
5. Expenses and Pocket: the panels hold the choices, the app screens keep their own dialogs. Both write the same keys by `ws.settings`. Add the row "Import, export and delete".
6. `ConfigActivity` by section 4.1. It never closes by itself any more when opened on purpose. It still returns at once in first setup on Android 11 and older when there is nothing to choose.
7. Taps: Clock, Date and Progress get `onClick = WidgetActions.configure(...)` and a description that ends with "Opens its settings". Pass the id by a new `LocalAppWidgetId`. The preview has none and no click.
8. `configuration_optional` in all 21 xml files.

**Tests:** every row writes exactly the register of section 2.2 (the table as a list in the test, one case per row); picking the default writes nothing when nothing was there; Color is locked in Paper and open in Retro; the profile row is absent with one profile; a changed profile binds again and the old list is untouched; "Its own settings" makes one `w/` register, a double tap too; hide never reaches `ws/`; back in first setup leaves no binding; the clock's click is the configure intent with its own id; Devanagari and font 2.0 do not hide a control.
**Pictures:** one sheet with the seven pages at 411 dp, Paper light.
**Done when:** `mobile/tools/gw :widgets:testDebugUnitTest --tests '*Settings*' --tests '*Tap*' --tests '*Config*' --tests '*Pusher*' --tests '*Bindings*'`.

### A2 Widget place. Sonnet
- [ ] **Files:** `app/widgetplace/*` (`WidgetPlaceScreen.kt`, `WidgetPlaceModel.kt`, `Catalog.kt`, `WidgetPage.kt`), `app/home/WidgetsScreen.kt` (now only calls the screen), `strings_widgetplace.xml`, `widgets/core/{WidgetPins,PinnedReceiver,WidgetPreview}.kt`, tests `WidgetPlaceTest.kt`, `WidgetPinsTest.kt`, `WidgetPreviewTest.kt`.

1. `Catalog.kt`: 21 rows with type, group, title, line, keywords. A test reads `app/widgets/catalog/copy.js` and `groups.js` as text and checks that no type is missing and that the order is the same. The test may read the extension, the app may not.
2. `WidgetPins` by sections 3.4 and 3.5.
3. `WidgetPreview`: lift the way `WidgetShots.compose` makes `RemoteViews` from a face. Made on `Dispatchers.Default`, kept in an `LruCache` of 30 by type, size, look and font scale. The view is made with a context whose night mode fits the look. A preview that fails shows the icon and never crashes the list.
4. The screen and the page by sections 3.1 to 3.3. Only visible cards make a face. Scrolling stays smooth: no work on the main thread but `apply`.
5. The page calls `WidgetSettingsPage` and draws the preview again when a setting changes. For Clock, Date and Progress the preview uses the real settings through `spec.data`. For widgets with private things it keeps the sample.

**Tests:** 21 cards; count 0, 1 and 3, an id without a binding is not counted; a widget removed on the home screen goes after resume; search "nep", "money" and "xyz"; "Added" with nothing; not built: no Add, page says "Coming soon"; pin refused shows the three steps; the callback with a foreign id or a wrong type binds nothing, with a good one binds the chosen instance; the callback `PendingIntent` is mutable and has an explicit component; 320, 411 and 800 dp; rotation keeps search and chip.
**Pictures:** `widgetplace-411.png` (list) and `widgetplace-800.png` (list and page).
**Done when:** `mobile/tools/gw :app:testDebugUnitTest :widgets:testDebugUnitTest --tests '*WidgetPlace*' --tests '*WidgetPins*' --tests '*WidgetPreview*'`.

### A3 Looks and General. Sonnet
- [ ] **Files:** `app/{LookStore,LookSource,Graph,MainActivity,DialogHostActivity}.kt`, `app/settings/appearance/*`, `app/settings/general/*`, their strings, `widgets/core/RepoWidgetSource` (its own file since W0) only for the phone's own look, tests `LookTest.kt`, `AppearanceTest.kt`, `GeneralTest.kt`.

1. `LookSource`: watches the workspace in use. Each change of `s/mode`, `s/cardStyle`, `s/accent` or `s/palette` goes to `LookStore.save` and to `look`. Before the first value it gives what `LookStore.read()` has, so the first frame is right and there is no flash. Fix the comment that says `widgetStyle`, the key is `cardStyle`.
2. `MainActivity` and `DialogHostActivity` read `look` as state: a changed style shows at once without a restart. `auto` changes at sunrise and sunset while the app is open (one delayed coroutine to the next sun time, no loop), and bars follow.
3. The phone's own look is in the `look` preferences, and the widget source asks for it before the registers. Turning it on or off draws all placed widgets once (`flush`).
4. Mode `phone` exists only there. `WidgetTheme` already gives a day and night pair for a mode that is neither light nor dark.
5. The two pages by sections 5.1 and 5.2. Turn both entries on (`place = Settings`).

**Tests:** each choice writes the register of section 5; style Retro in Dark also writes `s/modePrefs/dark`, in Auto too; an unknown field in `modePrefs` stays; a style from sync changes `look` without a restart; `comic` from an old browser reads as Retro; the own look writes no `s/` and nothing to sync; off goes back; accent is locked in Retro and Solid with the right words; another profile brings its look; a changed look draws each placed widget once.
**Pictures:** `appearance-411.png` and one sheet of Settings in Paper, Glass, Retro and Solid, light and dark, small.
**Done when:** `mobile/tools/gw :app:testDebugUnitTest --tests '*Look*' --tests '*Appearance*' --tests '*General*' :widgets:testDebugUnitTest --tests '*Pusher*'`.

### A4 Frame, corners and fewer pictures. Sonnet
- [ ] **Files:** `mobile/tools/export-pen.mjs`, `core/design/src/main/res/drawable*/card_*`, `values*/dimens_card.xml`, `WidgetTheme.kt`, `widgets/core/{WidgetCard,FaceBox}.kt`, `widgets/src/testFixtures/.../WidgetShots.kt`, `widgets/src/test/pictures/`, `mobile/.gitignore`, `.github/workflows/mobile.yml`, `FrameTest.kt`.

1. **First the pictures.** `WidgetShots.sheet` writes to `mobile/build/look/`. In git stays one `<type>-family.png` for each built widget: 3 sizes, 4 styles, half scale, under 300 KB. Delete the 53 old ones with `git rm` and change the tests that compared them. History keeps them, but it stops growing. Say in the report how big the folder is before and after.
2. Write `FrameTest`, see it fail, then sections 6.1 and 6.2. Delete `card_pen*.9.png`.
3. `WidgetShots` draws inside an outline with radii 16, 24, 28 and 32 dp. `WidgetTheme` takes the radius as a parameter with the real one as default, so tests can set it.
4. Check every face again with the new padding by `assertTidy`. If one gets too tight, change that face's step sizes. Clock, Date, Progress, Notes, Tasks, Expenses and Pocket faces belong to A1 in this group: report it and the lead does it at merge.
5. CI: add `bun mobile/tools/export-pen.mjs --check` and `bun mobile/tools/export-icons.mjs --check`.

**Tests:** for each size from 48 x 48 to 560 x 480 dp and each radius: no pixel of the line is cut; the thickness measured at ten places on each straight edge differs by at most 1 px; each side has the same distance to the line; the card's color reaches the edge; the root has the background mark and clips (sdk 36), on sdk 26 the card has round corners of its own; Paper, Glass, Retro and Solid.
**Pictures:** `frame.png`, one sheet: 4 sizes x 4 radii in Paper, light and dark.
**Done when:** `bun mobile/tools/export-pen.mjs --check && mobile/tools/gw :widgets:testDebugUnitTest --tests '*Frame*' --tests '*Faces*'` passes and `frame.png` was looked at.

### Gate 1
- [ ] `mobile/tools/gw checkAll`. A fresh reviewer walks the screenshot list of section 1. Check on 320 dp, font 2.0, TalkBack names and dark. Then `:app:assembleDebug`. Sending the APK is the lead's step.

### B1 Previews in the launcher. Sonnet
- [ ] **Files:** `widgets/core/PreviewSender.kt`, `UmGlanceWidget.kt` (`providePreview`), `widget_info_*.xml` of the seven built widgets (`previewImage`, `description`; B3 does its own), `drawable-nodpi/preview_*.webp`, `strings_w_core.xml`, `PickerPreviewTest.kt`. Facts: section 6.3. A task `mobile/tools/gw :widgets:testDebugUnitTest --tests '*PickerPreview*' -Pwrite` writes the pictures, without the flag it compares them. The pusher calls the sender, B1 owns `WidgetPusher.kt` in this group.
**Tests:** each built type has a picture under 25 KB and a description; two changed looks in a minute send once; a refused call is tried later and never crashes; nothing is sent below Android 15.
**Done when:** the command above passes without the flag.

### B2 Notices and the Notifications page. Sonnet
- [ ] **Files:** main plan T3.1 without `NextChangeScheduler` (it is there), plus `app/settings/notifications/*`. B2 owns `Graph.kt` and the app manifest in this group. Facts: main plan T3.1 and section 5.3. Kinds wired now: subscriptions, events, occasion, countdown, from the repos that exist. Their `NoticeSource` goes into `data/<feature>/<Feature>Data.kt`, which B2 owns in this group, also the one of Subscriptions.
**Extra tests:** a row writes `s/notificationTypes/<id>`; the main switch off cancels all alarms and keeps each kind's value; permission refused shows the line and the button.
**Done when:** the command of T3.1 and `--tests '*Notifications*'`.

### B3 Subscriptions. Sonnet
- [ ] Main plan T3.6 by R2 and R3, plus its panel and "Hide the amounts". Files only in the `subscriptions` slots of `app` and `widgets`. This is the **pattern for every later feature**: face, screen, panel, hide, tap, preview picture, family picture, bool on.
**Done when:** `mobile/tools/gw :app:testDebugUnitTest :widgets:testDebugUnitTest --tests '*Subscription*' --tests '*WidgetPlace*'`.

### Groups 3 to 5: the other widgets. Sonnet
Every task: recipes R1 (when no model exists), R2 and R3 of the main plan, the facts and extra tests of the named block, the rows of section 2, the tap of section 4.2, `previewImage` and description, one family picture, bool on. Files only in the feature's own slots. Lines for `Graph`, a manifest or a build file go into the report.

| Task | Blocks of the main plan | Besides |
|---|---|---|
| [ ] **C1** Events and Calendar | T3.4, T3.7 | Date's tap now opens the day (C1 owns `DateFace.kt`). "Other date" draws the second date small in the cell from 300 dp on, else only in the day sheet |
| [ ] **C2** Countdown and Special days | T3.5, T3.8 | Countdown's panel writes the pin. A pin whose target is gone says "That one is gone" and goes on with Automatic |
| [ ] **C3** Daily read, Bookmark, Bookmarks | T4.6 | Daily read: tap shows the next one and stores only the step in `binding.local`. `quickAccess` is named Bookmarks with the words of section 2.3 |
| [ ] **D1** Weather | T4.2 | Location is asked for only on "My location". Statuses: "Searching", "No city by that name", "No internet. Search works when you are back online.", "Could not find your location. Search for your city." |
| [ ] **D2** Stocks | T4.3, T4.4 | The list is sorted by hold and drag, with "Move up" and "Move down" for TalkBack. "Hide the amounts" hides shares and profit, not prices |
| [ ] **D3** News | T4.5 | Sources and Your own are two steps of a `UmStepDialog`, opened by a row of the panel, as the list is long |
| [ ] **E1** Focus timer | T4.7 | Break length is locked while Breaks is off: "Turn on Breaks to set this" |
| [ ] **E2** Now playing | T4.8 | The panel says what the access is for **before** the system page opens: "Android calls this notification access. It is used only to see what is playing." |
| [ ] **E3** Page Watcher | T5.3 | The page says "Pages you watch here are checked by this phone" |

**Done when**, for each, with its own names: `mobile/tools/gw :core:model:test :core:data:testDebugUnitTest :app:testDebugUnitTest :widgets:testDebugUnitTest --tests '*<Feature>*' --tests '*WidgetPlace*'`. With a new model also `bun mobile/tools/make-fixtures.mjs --check`. After each group the lead runs `checkAll`.

### F1 The other settings pages. Sonnet
- [ ] **Files:** `app/settings/{widgets,profiles,about,elsewhere}/*`, `app/settings/SettingsSearch.kt`, strings, `Graph.kt` (the refresh time), tests `SettingsPagesTest.kt`. Facts: section 5 and 5.4. The Profiles page lists, renames and switches (`ProfileRepo`). Search finds every row by label, hint and keyword.
**Tests:** Off cancels the job, 3 hours plans one; the page of each "On your computer" item has the extension's words; search finds each row of each page; no row without a control.
**Done when:** `mobile/tools/gw :app:testDebugUnitTest --tests '*Settings*'`.

### F2 One family. Sonnet, fresh
- [ ] All 21 at 187 x 187 dp on one sheet in each style. Even out gaps, type steps and icon sizes. Read every string of this plan's screens once aloud: too long, twice the same or unclear gets fixed. Count jobs and alarms of a day with 6 widgets as in gate Q4 of the main plan. Owns all faces in this group.
**Done when:** `mobile/tools/gw checkAll` and all 21 bools are on.

After that the main plan goes on with T3.11, T3.12, T5.1, T5.2 and T5.4 to T5.6.

## 9. Questions for the owner

Work does not wait for them. The column says what is built until he answers.

| # | Question | Until then |
|---|---|---|
| W1 | A new look picked on the phone also changes the computer. Is that right, or should the phone start with its own? | It changes both, with the switch "Use a different look on this phone" |
| W2 | Top sites cannot work on a phone. Is a grid of your bookmarks the right thing in its place? | Yes |
| W3 | Old test pictures make up about 75 MB of the public repo. Deleting them stops the growth, but the history keeps them. May the history be rewritten one day? | Only the files go, no history is touched |
| W4 | Widgets that are not ready: show them as "Coming soon" or leave them out? | Shown, so that all 21 are there |
