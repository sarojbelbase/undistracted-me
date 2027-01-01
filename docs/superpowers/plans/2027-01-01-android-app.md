# Android App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to run this plan task by task. Every task has a checkbox (`- [ ]`). Only the lead ticks it, at merge.

**Goal:** A native Android app in `mobile/` that holds every record of the Undistracted Me extension, shows all 21 widgets on the home screen at any size and syncs both ways with the extension.

**Architecture:** Six Gradle modules, arrows one way: `app -> widgets -> design, data -> model -> sync`. The phone stores the extension's own sync registers, one row each, so what is stored is what is sent. Rules are ports of the JS, proven by fixtures made with the real JS.

**Tech Stack:** Kotlin 2.5.0, Compose, Glance 1.2.0, Room 2.8.5, WorkManager 2.12.0, OkHttp 5.5.1, Robolectric 4.18.1, Roborazzi 1.85.0, bun for tools.

**Spec:** `docs/superpowers/specs/2027-01-01-android-app-design.md` (called "spec" below). What to build: `mobile/docs/parity.md`. How it looks: `mobile/docs/design.md`. Where they disagree, the spec wins (its section 16).

**Order:** M0 to M6 with no approval round. Nothing here waits for the owner's cloud setup except the tasks marked **LIVE**.

---

## Global Constraints

Every task includes these.

- Work only in `mobile/` and `.github/workflows/mobile.yml`. **Never change extension files** (`app/`, `api/`, `tests/`, `scripts/`, `landing/`, `package.json`). If a task seems to need it, stop and report it as an owner question.
- Package `me.undistracted.app`. Module packages: `me.undistracted.sync`, `.model`, `.data`, `.design`, `.widgets`, `.app`. Feature packages below them: `.expense`, `.notes`, `.tasks` and so on.
- `compileSdk { version = release(37) { minorApiLevel = 1 } }`, `targetSdk = 36`, `minSdk = 26`, JDK 21, Gradle 9.9.4 by wrapper, AGP 9.5.3 (Kotlin is built in: do not apply `org.jetbrains.kotlin.android`). Robolectric tests use `@Config(sdk = [36])`.
- Library versions are those of spec section 3. Only the lead adds a library.
- Not allowed: Hilt, Koin, Retrofit, Ktor, Room 3, Credential Manager, EncryptedSharedPreferences, analytics.
- `core/sync` and `core/model` have no Android import.
- No em-dash (U+2014) and no comma before the last "and" or "or" in a list, in code, comments and words people see. No emojis. Short plain words. Words people see live in `strings_<feature>.xml`, copied from the extension's `copy.js` where one exists.
- The repo is public. No key, password, token, real address or real name in code, tests, fixtures or pictures. Test address: `test@example.com`.
- No token, address or record text in logs.
- A field or table the phone does not know is kept as it is. The phone never writes `l/` and adds no own field to a shared object.
- Never a repeating timer to draw something. Never a wakeup alarm to draw something.
- Time, time zone and ids come in as parameters (`now: Long`, `zone: ZoneId`, `newId: () -> String`). Never call `System.currentTimeMillis()` inside `core/sync` or `core/model`.
- No hex color in Kotlin outside generated files.

## Review Focus

Five things the spec does not spell out and that would bite a person. Each has a named test in its owning task.

1. A Nepali keyboard types `१२५०` or `12,50` as an amount: it is read as 1250 and 12.5 (T2.5).
2. The list a widget shows is removed on the computer: the widget says so and lets you pick another. It never makes the list again by itself (T2.1).
3. The user travels or sets the clock by hand: dates, "today" totals and alarms are worked out again, and a stamp never goes backwards (T1.2, T3.1).
4. A 20,000 character note or 500 rows on a widget: the widget gets a cut copy, the update never fails with `TransactionTooLargeException` (T2.1, T2.8).
5. Signing in with an account that another profile already has: switch to that profile, never make a second one and never mix the records (T1.9).

---

## 1. How the work is run

### Roles

| Role | Model | Does |
|---|---|---|
| Lead | Opus | Hands out tasks, owns shared files, merges, runs the gates |
| Builder | **Sonnet** | Everything with judgment: sync, storage, screens, faces |
| Porter | **Haiku** | Mechanical ports and lists where a fixture or a count proves the result |
| Reviewer, picture reviewer, breaker | Sonnet, a **fresh** agent that did not build the thing | Gates in section 2 |

A Haiku task that fails its done-when twice goes to Sonnet with the failure output.

### What a builder gets

Builders have no memory of any talk. Their prompt is: Global Constraints, section 1, section 3 (contracts), the task's own block, for a feature also recipe R1, R2 or R3, and the paths of the spec and parity sections named in the task. They report: what was built, the done-when output, anything they could not do and owner questions.

### Parallel work without clashes

- **Three worktrees**, kept for the whole project so build caches stay warm: `git worktree add --detach /home/user/um-wt/a feature-go-mobile` (and `b`, `c`). One agent per worktree, so 3 at most. A task starts with `git switch -C task/<id> feature-go-mobile`.
- **One Gradle build at a time on the machine** (4 cores, 15 GB). Always use `mobile/tools/gw <tasks>`, never `./gradlew`. It holds a lock. Waiting can take minutes: run it in the background with a long timeout and do not start a second one.
- All worktrees share `~/.gradle`. Never clean it. Never run `gradle --stop`, `pkill java` or `gw clean`: a daemon may be serving another agent.
- Maven Central answers 429 at times. `gw` retries with a pause.
- Prefer the small command while working (`:core:model:test --tests '*Expense*'` takes seconds). Run the full done-when once at the end.
- **Shared files are the lead's:** `settings.gradle.kts`, root and module `build.gradle.kts`, `gradle/libs.versions.toml`, both manifests, `AppNav.kt`, `Graph.kt`, `WidgetRegistry.kt`, `FeatureRegistry.kt`, `mobile/docs/parity.md`. Section 3.6 makes sure features never need them. Other tasks write the lines they need in `Graph.kt`, a manifest or a build file into their report. The lead adds them at merge and runs the app tests.
- Tasks in the same **group** (same letter in the task table) touch different files and may run together. Groups run in order.
- Builders commit on their own `task/<id>` branch only. The lead merges one at a time into `feature-go-mobile`, runs `mobile/tools/gw checkFast` after each merge and ticks the box. Pushing or opening a PR needs the owner's word.

### Steps of every task

1. Read the files named in the task.
2. Write the listed tests. Run them. They must fail for the right reason.
3. Build the smallest thing that passes. Run again.
4. For anything with a face or a screen: make the pictures, **open them** and look.
5. Run the done-when command. Commit: `Mobile: <what>` with the attribution lines of the session.

### Commands

| Command | Runs |
|---|---|
| `mobile/tools/gw checkFast` | `:core:sync:test :core:model:test` and compiles all modules |
| `mobile/tools/gw checkAll` | all unit tests, lint, picture compare, `:app:assembleDebug` |
| `mobile/tools/gw :widgets:recordRoborazziDebug --tests '*Expense*'` | makes pictures again |
| `bun mobile/tools/export-shared.mjs --check` | fails when shared data differs from the JS |
| `bun mobile/tools/make-fixtures.mjs --check` | the same for test fixtures |
| `mobile/tools/gw :core:sync:liveTest -Pseeds=200` | real JS devices and Kotlin devices on one fake Drive |

JS tools need `bun install --frozen-lockfile` once per worktree (the repo root has no `node_modules` today).

## 2. Quality gates

### After every task: code review

Fresh Sonnet. Gets the diff, the task block and Global Constraints. Checks: done-when really passes, tests check behavior and not the code's own output, constraints kept, no shared file touched. Blocker or major: back to the builder. Minor: a line in the milestone's fix list.

### At the end of every milestone (tasks Q0 to Q6)

Run in this order. Do not start the next milestone while a **blocker** or **major** is open.

- [ ] **G1 Build:** `gw checkAll`, both `--check` tools. All green.
- [ ] **G2 Sync differential** (from M1): `gw :core:sync:test --tests '*Golden*'` and `liveTest` with 200 seeds, 5,000 in M6. From M2 also `:core:data:testDebugUnitTest --tests '*RealExtension*'`.
- [ ] **G3 Code review** of the whole milestone diff, two reviewers with different eyes: one for correctness and lost data, one for battery, threads and security (spec 6.3 and 9). `security-reviewer` style questions: exported components, `PendingIntent` flags, link checks, logs.
- [ ] **G4 Picture review:** a fresh Sonnet opens every sheet in `mobile/*/src/test/pictures/` changed in this milestone next to the extension's own pictures in `mobile/build/reference/<type>/`, with `mobile/docs/design.md` sections 3 to 9. For each sheet it writes pass or a list: cut text, wrong token, uneven gaps, missing state, two parts that compete, tap target under 48 dp. Screens also at font 1.3 and 2.0.
- [ ] **G5 Break it:** a fresh Sonnet plays a veteran app tester. It gets the parity sections and writes failing tests for what it breaks: odd sizes, empty, 500 rows, offline, 401, 429, clock changes, process death, double taps, Devanagari, right after a restore. Each finding has a severity and a failing test.
- [ ] **G6 Fix and repeat** G3 to G5 on what changed, until a full pass finds nothing above minor.
- [ ] **G7 Parity:** Haiku ticks the rows in `mobile/docs/parity.md` section 6. Status is one of `done (M2)`, `part: <what is missing>` or `notice only`. A row is ticked only with the name of its test class and its picture file next to it.
- [ ] **G8** The lead writes 10 lines at the top of the milestone's merge commit: what works, what is open.

Severity: **blocker** loses or leaks data or crashes. **major** a parity item missing, wrong or unreadable. **minor** looks.

## 3. Contracts

These names are fixed. Tasks build them and later tasks use them. Bodies are free.

### 3.1 `core/sync` (T1.1 to T1.4)

```kotlin
object JsJson { fun parse(text: String): JsonElement; fun write(e: JsonElement): String; fun same(a: JsonElement?, b: JsonElement?): Boolean }
@JvmInline value class Reg(val raw: JsonArray)          // stamp, value, seen read by index, length matters
typealias Regs = Map<String, Reg>
object Stamps { fun make(ms: Long, count: Int, device: String): String; fun time(stamp: String): Long; fun oldest(device: String): String }
class Stamper(now: Long, device: String) { fun next(old: String?): String }
object Merge {                                          // names and rules of app/sync/merge.js
  fun isNotePath(path: String): Boolean; fun isLive(path: String, reg: Reg?): Boolean
  fun join(a: Regs, b: Regs): Regs
  fun orderedIds(regs: Regs, at: String, newestFirst: Boolean): List<String>   // encoded ids
  fun forgetOld(regs: Regs, now: Long): Regs                                    // 365 days
}
object Paths { fun encode(id: String): String; fun decode(s: String): String; fun of(table: String, vararg ids: String): String
  fun shardOf(path: String): String; fun isContent(path: String): Boolean; val SHARDS: List<String> }
data class Put(val path: String, val value: JsonElement?, val remove: Boolean = false)
fun applyEdit(regs: Regs, edits: List<Put>, now: Long, device: String, isDefault: (String, JsonElement?) -> Boolean): Regs  // only what differs
```

```kotlin
data class DriveFile(val id: String, val name: String, val md5: String, val at: Long)
data class DriveSaved(val id: String, val md5: String)
class SyncError(val code: String) : Exception(code)     // signed_out, no_access, full, offline, newer, legacy_only
interface Drive { suspend fun list(): List<DriveFile>; suspend fun read(id: String): String?
  suspend fun create(name: String, text: String): DriveSaved; suspend fun update(id: String, text: String): DriveSaved?; suspend fun remove(id: String) }
data class ShardState(val dirty: Long, val sent: Long, val fileId: String?, val nonce: String?)
interface SyncTx { fun device(): String; fun setDevice(id: String); var joined: Boolean
  fun regs(): Regs; fun put(changed: Regs); fun drop(paths: Set<String>)
  fun merged(): Map<String, String>; fun setMerged(files: Map<String, String>)   // file id -> md5
  fun shard(name: String): ShardState; fun setShard(name: String, s: ShardState) }
interface SyncStore { suspend fun <T> tx(block: (SyncTx) -> T): T; suspend fun keepPoint(reason: String) }
data class RoundResult(val changed: Set<String>, val sent: Int)
suspend fun runRound(drive: Drive, store: SyncStore, now: () -> Long, newId: () -> String): RoundResult
```

### 3.2 `core/data` (T1.5 to T2.2)

```kotlin
class Workspace(val profileId: String, ...) { val edits: Edits; val regs: RegReader; val settings: SettingsRepo; val cache: CacheStore
  fun <T : Any> repo(key: KClass<T>, make: (Workspace) -> T): T }               // one instance per workspace
interface Edits { suspend fun edit(block: EditTx.() -> Unit) }                  // one transaction, marks shards, asks for a sync
interface EditTx { val now: Long; fun get(path: String): JsonElement?; fun put(path: String, value: JsonElement)
  fun remove(path: String); fun arrange(list: String, ids: List<String>); fun putNote(path: String, value: JsonObject, base: Reg?) }
interface RegReader { fun table(prefix: String): Flow<Regs>; suspend fun tableNow(prefix: String): Regs }
interface ItemCodec<T> { fun read(json: JsonObject): T?; fun write(item: T, old: JsonObject?): JsonObject; fun id(item: T): String }
open class ListRepo<T>(ws: Workspace, val at: String, codec: ItemCodec<T>, newestFirst: Boolean) {
  val all: Flow<List<T>>; suspend fun now(): List<T>; suspend fun save(item: T); suspend fun remove(id: String): T?; suspend fun restore(item: T) }
class SettingsRepo { fun <T> app(key: String, read: (JsonElement?) -> T): Flow<T>; suspend fun setApp(key: String, value: JsonElement)
  fun widget(instanceId: String): Flow<JsonObject>; suspend fun setWidget(instanceId: String, field: String, value: JsonElement) } // defaults filled in
sealed interface Problem { Offline, SignedOut, NoScope, Full, Newer, LegacyOnly, Failed }
data class Loadable<T>(val value: T?, val at: Long?, val problem: Problem?)
interface GoogleTokens { suspend fun token(profileId: String, renew: Boolean = false): TokenState }
sealed interface TokenState { data class Ok(val token: String); data object SignedOut; data class NeedsScreen(val intent: PendingIntent) }
class ApiClient { suspend fun get(url: HttpUrl, maxAge: Duration, token: String? = null): Loadable<String>; suspend fun send(...): Loadable<String> }
interface Refresher { val key: String; suspend fun isDue(now: Long): Boolean; suspend fun refresh() }   // run by the one shared job
interface ChangePoint { suspend fun next(now: Long): Long? }                     // earliest time something drawn changes
```

### 3.3 `core/design` (T0.4 to T0.7)

```kotlin
data class Look(val cardStyle: String, val mode: String, val accent: String, val palette: String)
class UmColors(/* one Color per --w-* token of design.md section 3, plus accent, pick, onPick */)
@Composable fun UmTheme(look: Look, dark: Boolean, content: @Composable () -> Unit)    // UmTheme.colors, UmTheme.type
class WidgetTheme(look: Look, type: String) { val card: Int /* drawable */; fun color(token: Token): ColorProvider } // day and night pair
object UmIcons { /* R.drawable.ic_<kebab name> per icon of design.md section 10 */ }
```

Components (all take `modifier`): `UmButton`, `UmIconButton`, `UmSegmented`, `UmSegmentedDateTime`, `UmSelect`, `UmToggle`, `UmCheck`, `UmField`, `UmAmountField`, `UmChip`, `UmRow`, `UmSection`, `UmLocked`, `UmNotice`, `UmEmpty`, `UmLoadable`, `UmStepDialog`, `UmUndoBar`, `UmSearchField`, `UmProgress`, `UmSparkline`, `UmBars`.

### 3.4 `widgets` (T2.1)

```kotlin
enum class Shape { Tile, Strip, Column, Card, Wide, Tall }
fun shapeOf(w: Dp, h: Dp): Shape
class FaceBox(val w: Dp, val h: Dp, val fontScale: Float, val shape: Shape) { fun rows(rowHeight: Dp, free: Dp): Int
  fun fit(text: String, maxWidth: Dp, steps: List<TextUnit>, weight: Int): TextUnit? }          // null: even the smallest does not fit
data class WidgetKey(val type: String, val profileId: String, val instanceId: String, val local: JsonObject)
interface WidgetSpec<D : Any> { val type: String; val serializer: KSerializer<D>
  suspend fun data(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): D
  fun inputs(ws: Workspace, key: WidgetKey): Flow<Unit>; suspend fun nextChange(ws: Workspace, key: WidgetKey, now: Long, zone: ZoneId): Long?
  fun samples(): Map<String, D>                                                                  // named states for pictures and the picker
  @Composable fun Face(data: D, box: FaceBox, theme: WidgetTheme) }
```

### 3.5 `app` (T0.8)

```kotlin
interface FeatureEntry { val id: String; val title: Int; val icon: Int; val place: Place /* Records, Settings, Hidden */
  fun search(ws: Workspace, text: String): Flow<List<SearchHit>>; fun EntryProviderScope<NavKey>.screens(nav: Nav)
  val today: TodayCard? /* rank and a composable */; @Composable fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) }
```
`widgets` cannot see `app`. It opens dialogs and screens with `Intent("me.undistracted.app.DIALOG" or ".OPEN").setPackage(packageName)` and the extras `feature`, `profile`, `instance`, `item`. Both activities stay closed to other apps.

### 3.6 Slots: no shared edits

T0.8 (app), T2.1 (widgets) and T2.2 (data) create stub files for each feature that later tasks fill:

- `mobile/widgets/src/main/kotlin/me/undistracted/widgets/<feature>/<Feature>Widget.kt` with an empty `WidgetSpec` and its receiver.
- `mobile/widgets/src/main/res/values/widget_<feature>.xml` with `<bool name="widget_<feature>_on">false</bool>`, which the manifest's receiver uses as `android:enabled`. A feature task turns its own bool on.
- `mobile/app/src/main/kotlin/me/undistracted/app/<feature>/<Feature>Entry.kt` with an empty `FeatureEntry`, `place = Hidden` until built.
- `mobile/core/data/src/main/kotlin/me/undistracted/data/<feature>/<Feature>Data.kt`: `interface FeatureData { fun refreshers(ws: Workspace): List<Refresher>; fun notices(ws: Workspace): List<NoticeSource> }`, both empty. `NoticeSource` is declared in T2.2 as written in T3.1.
- `mobile/app/src/main/res/values/strings_<feature>.xml`, `mobile/widgets/src/main/res/values/strings_w_<feature>.xml`.

## 4. Feature recipes

Every feature in M2 to M5 is three tasks with the same shape. A task block names the feature, its model, its facts and its extra tests. The recipe holds the rest.

### R1 Rules and records (Haiku when marked, else Sonnet)

**Files:** `mobile/tools/fixtures/<feature>.mjs`, `mobile/core/model/src/main/kotlin/me/undistracted/model/<feature>/*.kt`, `mobile/core/model/src/test/kotlin/.../<Feature>FixtureTest.kt`, `mobile/core/data/src/main/kotlin/me/undistracted/data/<feature>/<Feature>Repo.kt`, `.../<Feature>RepoTest.kt`.

1. Write the fixture file first: it imports the **named JS files** and lists at least 25 cases per function, with the odd ones named in the task. `bun mobile/tools/make-fixtures.mjs <feature>` writes `mobile/core/model/src/test/resources/fixtures/<feature>.json`.
2. Port each function with the same name. `<Feature>FixtureTest` runs all cases through `Fixtures.run`. Do not edit the JSON by hand and do not soften a case. If Kotlin and JS cannot agree, report it.
3. Models are data classes that keep `val json: JsonObject`. `ItemCodec.write` changes only known fields of `old`.
4. Repo tests (Robolectric, in memory database): save then read gives the same item; an unknown field `futureField` stays after an edit; the path and value in `reg` equal what `readLocal` of the JS gives for the same item (from the fixture `records`); remove then restore brings it back in place; no write when nothing changed.

**Done when:** `bun mobile/tools/make-fixtures.mjs --check && mobile/tools/gw :core:model:test :core:data:testDebugUnitTest --tests '*<Feature>*'` passes.

### R2 Screens (Sonnet)

**Files:** `mobile/app/src/main/kotlin/me/undistracted/app/<feature>/` (`<Feature>Entry.kt`, `<Feature>Screen.kt`, `<Feature>Dialog.kt`, `<Feature>Model.kt`), `strings_<feature>.xml`, `mobile/app/src/test/kotlin/.../<Feature>ScreenTest.kt`.

1. Read the extension's `ExpandedView`, `Add` dialog, `Settings` and `copy.js` of the same feature for order, words and defaults. Same words, phone layout.
2. State: one `ViewModel` with one `StateFlow<State>`. Screen: `@Composable fun <Feature>Screen(state: State, act: (Act) -> Unit)` with no repo inside, so pictures need no database.
3. Every add and edit is a `UmStepDialog`. Delete at once with `UmUndoBar` for 6 s, no "are you sure". Options on hold, and the same options reachable by a button for TalkBack.
4. Tests: each state of spec section 12 that the feature can have, add, edit, delete and undo through the UI, unsaved text survives rotation, all controls have a name.
5. Pictures: `full` in light and dark, `empty`, `offline`, `full` at font 2.0 and `full` at 700 dp wide. One sheet per feature.

**Done when:** `mobile/tools/gw :app:testDebugUnitTest --tests '*<Feature>*'` passes and the sheet was looked at.

### R3 Widget (Sonnet)

**Files:** the slot files of 3.6 in `widgets/<feature>/`, `mobile/widgets/src/test/kotlin/.../<Feature>WidgetTest.kt`, `mobile/widgets/src/test/pictures/<feature>-*.png`.

1. Look at the extension's own pictures in `mobile/build/reference/<type>/` and the widget's sizes in parity.
2. Write down the rank of the parts in a comment of one line, then the face for each `Shape`.
3. `data` takes only what the face shows: lists cut to 30 rows, texts to 500 characters.
4. Edits go through an `ActionCallback` to the repo. Add and edit open `DialogHostActivity` with the R2 dialog.
5. Tests: `WidgetShots.sheet(spec)` (all 9 sizes, all samples in Paper light, one size in every style and mode, font 1.3 and 2.0), `WidgetShots.assertTidy(spec)` (nothing cut or outside, every tap target has a name and is 48 dp where the box allows, bundle under 500 KB), each action changes the database, the same data twice pushes once, `nextChange`.
6. Turn the feature's bool on. The preview layout uses `samples()["full"]`.

**Done when:** `mobile/tools/gw :widgets:testDebugUnitTest --tests '*<Feature>*'` passes and the sheet was looked at next to the reference.

## 5. Task table

H is Haiku, S is Sonnet. Group: same letter may run together, 3 at most. Files never overlap inside a group.

| Task | Title | Model | Group | Needs |
|---|---|---|---|---|
| T0.1 | Gradle ground | Sonnet | A alone | |
| T0.2 | Shared data export | Sonnet | B | T0.1 |
| T0.3 | Fixture maker and reader | Sonnet | B | T0.1 |
| T0.4 | Picture harness and reference shots | Sonnet | B | T0.1 |
| T0.5 | Icons | Haiku | C | T0.1 |
| T0.6 | Theme, fonts, pen and paper | Sonnet | C | T0.2, T0.4 |
| T0.7 | Compose components | Sonnet | D | T0.5, T0.6 |
| T0.8 | App shell and app slots | Sonnet | E | T0.7 |
| T0.9 | CI | Haiku | D | T0.2 to T0.4 |
| Q0 | Gate M0 | | | all M0 |
| T1.1 | JSON like JavaScript | Sonnet | F | T0.3 |
| T1.5 | Time and Nepali calendar | Haiku | F | T0.2, T0.3 |
| T1.6 | Databases and edits | Sonnet | G | T1.2, T1.3 |
| T1.2 | Registers, stamps, merge | Sonnet | F2 | T1.1 |
| T1.3 | Paths, shards, edits | Sonnet | F3 | T1.2 |
| T1.4 | One round and live test | Sonnet | G | T1.3 |
| T1.7 | Network client and Drive | Sonnet | G | T1.1 |
| T1.8 | Google sign-in and secrets | Sonnet | H | T1.7 |
| T1.9 | Profiles, first sync, earlier versions | Sonnet | H | T1.4, T1.6 |
| T1.10 | Sync engine and shared job | Sonnet | I | T1.7, T1.9 |
| T1.11 | Accounts screen and Sync check page | Sonnet | J | T1.8, T1.10, T0.8 |
| Q1 | Gate M1 | | | all M1 |
| T2.2 | List repo, settings repo, real extension test | Sonnet | K | Q1 |
| T2.1 | Widget core and slots | Sonnet | L | T2.2 |
| T2.3 | Dialog host, share and quick add | Sonnet | L | T2.2 |
| T2.4 to T2.6 | Expenses R1, R2, R3 | H, S, S | M, N, O | T2.1, T2.3 |
| T2.7 to T2.9 | Notes R1, R2, R3 | S, S, S | M, N, O | same |
| T2.10 to T2.12 | Tasks R1, R2, R3 | S, S, S | M, N, O | same |
| Q2 | Gate M2 | | | all M2 |
| T3.1 | Alarms, notices, next change | Sonnet | P | Q2 |
| T3.2 | Events, Calendar, holidays R1 | Sonnet | P | Q2 |
| T3.3 | Countdown, Special days, Subscriptions R1 | Haiku | P | Q2 |
| T3.4 | Events and Calendar R2 | Sonnet | Q | T3.1 to T3.3 |
| T3.5 | Countdown and Special days R2 | Sonnet | Q | T3.1, T3.3 |
| T3.6 | Subscriptions R2 and R3 | Sonnet | Q | T3.1, T3.3 |
| T3.7 | Events and Calendar R3 | Sonnet | R | T3.2, T3.4 |
| T3.8 | Countdown and Special days R3 | Sonnet | R | T3.5 |
| T3.9 | Pocket R1 | Haiku | R | Q2 |
| T3.10 | Pocket R2 and R3 | Sonnet | S | T3.9 |
| T3.11 | Routines | Sonnet | S | T3.1 |
| T3.12 | Profiles screens, Today and search | Sonnet | S | T3.4 to T3.6 |
| Q3 | Gate M3 | | | all M3 |
| T4.1 | Clock, Date, Progress R1 and R3 | Haiku R1, Sonnet R3 | T | Q3 |
| T4.2 | Weather | Sonnet | T | Q3 |
| T4.3 | Stocks R1 | Sonnet | T | Q3 |
| T4.4 | Stocks R2 and R3 | Sonnet | U | T4.3 |
| T4.5 | News | Sonnet | U | Q3 |
| T4.6 | Daily read and Bookmarks | Sonnet | U | Q3 |
| T4.7 | Focus timer | Sonnet | V | T3.1 |
| T4.8 | Now playing | Sonnet | V | Q3 |
| T4.9 | Widget place and settings pages | Sonnet | V | T4.1 to T4.6 |
| Q4 | Gate M4 | | | all M4 |
| T5.1 | Focus Mode | Sonnet | W | Q4 |
| T5.2 | Note Mode and Look Away | Sonnet | W | Q4 |
| T5.3 | Page Watcher | Sonnet | W | Q4 |
| T5.4 | Export and import | Sonnet | X | Q4 |
| T5.5 | Unread mail | Haiku | X | Q4 |
| T5.6 | First run, What's new, notices, shortcuts | Sonnet | X | Q4 |
| Q5 | Gate M5 | | | all M5 |
| T6.1 to T6.6 | Polish | see M6 | Y, Z | Q5 |
| Q6 | Gate M6 | | | all M6 |

## 6. M0 Ground

### T0.1 Gradle ground. Sonnet
- [ ] **Files:** create `mobile/settings.gradle.kts`, `mobile/build.gradle.kts`, `mobile/gradle.properties`, `mobile/gradle/libs.versions.toml`, `mobile/gradlew`, `mobile/gradle/wrapper/*`, `mobile/.gitignore`, `mobile/tools/gw`, `build.gradle.kts` of `core/sync`, `core/model`, `core/data`, `core/design`, `widgets`, `app`, `mobile/app/src/main/AndroidManifest.xml`, `MainActivity.kt` (shows the app name), one smoke test per module.

**Facts:**
- Make the wrapper in an empty scratch folder with the system Gradle (`gradle wrapper --gradle-version 9.9.4`) and copy it in. System Gradle 8.14.9 cannot read this project.
- `core/sync` and `core/model`: `org.jetbrains.kotlin.jvm` and the serialization plugin. Android modules: `com.android.library` or `com.android.application` plus `org.jetbrains.kotlin.plugin.compose`, KSP in `data`, Roborazzi in `design`, `widgets` and `app`.
- All versions of spec section 3 go into the version list now, also those first used in M4, so no later task touches it. `gradle.properties`: `org.gradle.jvmargs=-Xmx3g`, `android.useAndroidX=true`, `org.gradle.caching=true`, `org.gradle.parallel=true`, `org.gradle.workers.max=4`.
- Unit tests: `isIncludeAndroidResources = true`, system properties `robolectric.graphicsMode=NATIVE` and `robolectric.pixelCopyRenderMode=hardware`. `debugImplementation("androidx.compose.ui:ui-test-manifest")`.
- SDK: `/opt/android-sdk` has `android-37.1` and `android-36`. If 37.1 is missing: `sdkmanager "platforms;android-37.1"`.
- `gw`: change to `mobile/`, set `ANDROID_HOME` if empty to `/opt/android-sdk`, open `/tmp/um-gradle.lock` on fd 9, `flock 9`, run `./gradlew "$@" 9>&-`. **Close fd 9 for the child**, or the Gradle daemon keeps the lock for hours. On failure with `429` in the output: wait 30, 60 and 120 s and try again, else pass the exit code on.
- Shared test code lives in `testFixtures` source sets. Not tried yet for Kotlin in Android libraries with AGP 9.5.3: prove it here with one helper used across modules. If it does not work, make a module `mobile/testing` for the Android helpers and tell the lead, who changes the paths in T0.4.
- Root tasks `checkFast` and `checkAll` as in section 1. Until T0.4 the picture part of `checkAll` is empty.
- Release build: R8 on, resource shrinking on, signing from environment variables `ANDROID_KEYSTORE_FILE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` when set, else the debug key.

**Tests:** each module has one test that runs. `app`: Robolectric starts `MainActivity` and finds the app name. `core/data`: an in-memory Room database opens.

**Done when:** `mobile/tools/gw checkAll` is green, twice in a row, and a second `gw` started during the first one waits and then runs.

### T0.2 Shared data export. Sonnet
- [ ] **Files:** `mobile/tools/export-shared.mjs`, `mobile/core/model/src/main/resources/shared/*.json`, `mobile/core/model/src/main/kotlin/me/undistracted/model/shared/Shared.kt`, `SharedTest.kt`.

**Reads from the extension:** `app/constants/defaults.js`, `app/constants/nepali-calendar.js`, `app/constants/notifications.js` (run `buildNotification` with marked values to get templates), `app/data/quotes.js`, `facts.js`, `greetings.js`, `currencies.js`, `timezones.js`, `lookawayMessages.js`, `app/constants/accents.js`, `app/theme/palettes.js`, `retro.js`, `profiles.js`, `paint.js` (`lookVars` for each style, mode, accent and palette), `app/widgets/rss/feeds.js`, `subscriptions/presets.js`, `expense/useExpenses.js` (`DEFAULT_CATEGORIES`), the field lists in `app/sync/map.js`, `app/profiles/registry.js`, `public/holidays.json` if in the repo.

**Produces:** `object Shared { val defaults; val nepaliMonths; val quotes; ... }`, each loaded on first use. `tokens.json`: `{ "<style>/<mode>/<accent>/<palette>": { "<token>": "#aarrggbb" or "raw css" } }` with only the differing sets stored. Keys in rising order and a final newline, so a second run gives the same bytes.

**Tests:** `--check` is clean after a run and fails (exit 1, names the file) after one byte is changed. `Shared.defaults` has `accent = "Cocoa"`, `cardStyle = "paper"`, `clockFormat = "24h"`. Nepali table holds years 2000 to 2190. 13 accents, 12 palettes, 17 news feeds, 14 expense categories, 21 types in the retro table. Tokens that are not plain colors are listed in the output as `raw`, none is dropped.

**Done when:** `bun mobile/tools/export-shared.mjs --check && mobile/tools/gw :core:model:test --tests '*Shared*'`.

### T0.3 Fixture maker and reader. Sonnet
- [ ] **Files:** `mobile/tools/make-fixtures.mjs`, `mobile/tools/fixtures/_env.mjs`, `mobile/tools/fixtures/expense.mjs` (first example: `toCSV`, `readCSV`, `getPeriodBounds`), `mobile/core/sync/src/testFixtures/kotlin/me/undistracted/testing/Fixtures.kt` (in `sync`, so that `sync`, `model` and `data` can all use it), `FixturesTest.kt`.

**Contract:** a fixture file has `export default { <name>: { fn, cases: [{ args, now?, zone? }] } }`. The maker runs each case with a fixed clock (`Date.now` and `new Date()` pinned to `now`, default `1798800000000`) and in the given time zone (one child process per zone with `TZ` set, default `Asia/Kathmandu`). `_env.mjs` gives in-memory `localStorage`, `chrome.storage` and `document` so the modules load. A file may say `module: "sync"`, then its JSON goes to `core/sync/src/test/resources/fixtures/`, else to `core/model`. Output: `{ "<name>": [{ args, now, zone, out }] }`, `undefined` written as `{"$undefined":true}`, dates as `{"$date": ms}`, a throw as `{"$error": "<message>"}`.
Kotlin: `Fixtures.run("expense", "toCSV") { c -> JsonElement }` compares in depth and, on failure, prints the case number, both values and the JS function name.

**Tests:** a wrong port fails with the case number. `--check` catches a changed JSON. All JS modules named in this plan's R1 tasks import without error (checked by hand on 2027-01-01 with bun).

**Anchors** (real values, must appear): `toCSV` of `{amount:12.5, currency:"NPR", category:"food", note:'a "b", c'}` ends with `12.5,NPR,food,"a ""b"", c"`.

**Done when:** `bun mobile/tools/make-fixtures.mjs --check && mobile/tools/gw :core:sync:test --tests '*Fixtures*' :core:model:test --tests '*Expense*'`.

### T0.4 Picture harness and reference shots. Sonnet
- [ ] **Files:** `mobile/core/design/src/testFixtures/kotlin/me/undistracted/design/Shots.kt`, `mobile/widgets/src/testFixtures/kotlin/me/undistracted/widgets/WidgetShots.kt`, `mobile/tools/reference-shots.sh`, one throwaway sample face as its test.

**Produces:** `Shots.sheet(name: String, items: List<Pair<String, @Composable () -> Unit>>)`; `WidgetShots.sheet(spec)`, `WidgetShots.assertTidy(spec)`. Until T2.1 they take `face: @Composable (w: Dp, h: Dp) -> Unit`.
Sizes (dp): 48x48, 110x110, 180x56, 110x220, 180x143, 187x187, 320x143, 320x300, 560x480.

**How a widget becomes a picture** (tried, works):

```kotlin
@RunWith(RobolectricTestRunner::class) @GraphicsMode(GraphicsMode.Mode.NATIVE) @Config(sdk = [36], qualifiers = "w411dp-h891dp-420dpi")
val rv = runBlocking { widget.compose(context, size = DpSize(w, h)) }   // androidx.glance.appwidget.compose
val act = Robolectric.buildActivity(Activity::class.java).setup().get()
val root = FrameLayout(act); act.setContentView(root); val v = rv.apply(act, root)
root.addView(v, FrameLayout.LayoutParams(wPx, hPx)); ShadowLooper.idleMainLooper()
```

Draw each view into one sheet bitmap with a small label under it, over a mid grey and over a photo-like background, then `captureRoboImage`. One sheet per state, so a reviewer opens 3 to 6 files for a widget and not 60. Pictures are committed in `src/test/pictures/`, compare is exact.
`assertTidy` walks the view tree: no `TextView` with an ellipsis or a line cut (`layout.getEllipsisCount`, text height within the view), no child outside its parent, clickable views have a description or text, parcel size of `rv` under 500 KB.
`reference-shots.sh`: `bun install --frozen-lockfile`, start Vite on a free port, run `node scripts/widget-shots.mjs <type> --state all --theme both --out mobile/build/reference` for each type in `scripts/widget-seeds/` with `CHROMIUM_PATH=/opt/pw-browsers/chromium`, stop only the Vite it started. Output is not committed.

**Tests:** the sample face passes. A face with cut text, one with a child outside and one with a nameless button each fail with a clear message.

**Done when:** `mobile/tools/gw :widgets:testDebugUnitTest --tests '*Harness*'` passes and `mobile/build/reference/expense/` has pictures.

### T0.5 Icons. Haiku
- [ ] **Files:** `mobile/tools/export-icons.mjs`, `mobile/core/design/src/main/res/drawable/ic_*.xml` (generated), `mobile/core/design/src/main/kotlin/.../UmIcons.kt` (generated), `IconsTest.kt`.

**Facts:** the list is the table in `mobile/docs/design.md` section 10 plus `PocketIcon`, `MediaIcon`, `WatcherIcon` in `app/assets/svg/` and the marks in `app/assets/brand/icons/`. Shapes are in `app/icons/components/<Name>.js`, 24 x 24 grid, some stroked. Names: `WalletFill` is `ic_wallet_fill`. Do not use bootstrap-icons. `--check` as in T0.2.

**Tests:** every name of the table resolves and inflates, one sheet with all icons at 24 dp, no drawable is empty (at least 5 dark pixels). If a shape cannot be converted exactly (masks, `fill-rule`), list it in the report, do not draw a new one.

**Done when:** `bun mobile/tools/export-icons.mjs --check && mobile/tools/gw :core:design:testDebugUnitTest --tests '*Icons*'`.

### T0.6 Theme, fonts, pen and paper. Sonnet
- [ ] **Files:** `mobile/core/design/src/main/kotlin/me/undistracted/design/` (`Look.kt`, `UmColors.kt`, `UmTheme.kt`, `UmType.kt`, `WidgetTheme.kt`, `Pen.kt`, `Paper.kt`), `res/font/*.ttf`, `res/drawable*/card_*`, `mobile/tools/export-pen.mjs`, `mobile/core/model/.../look/CleanLook.kt`, `SunTime.kt`, `mobile/tools/fixtures/look.mjs`.

**Facts:**
- `cleanLook` and `getSunTimes`, `computeAutoMode` are ports (`app/theme/look.js`, `app/utilities/sunTime.js`) with fixtures. Default place for auto: Kathmandu 27.7172, 85.324.
- Colors only from `tokens.json`. `mono` rule: in Retro a color with a meaning becomes the card's ink. Picked things use `pick`.
- Fonts (TTF from `github.com/google/fonts/tree/main/ofl/`: `googlesans`, `leaguegothic`, `hind`, `sourceserif4`), static cuts, Latin and Devanagari. Keep each `OFL.txt` in `mobile/core/design/licenses/`. Source Serif 4 has a reserved name: a changed cut is renamed.
- Widget card: paper is a `layer-list` of color, grain tile (128 px from `app`'s paper textures in `public/textures/`), gradient and a 9-patch outline drawn by `app/pen/pen.js`. Solid and Retro: a white rounded shape, tinted. Near Glass: 80% light, 60% dark with a 1 dp light edge. No bitmap is sent with an update.
- In Compose, `Modifier.penOutline(seed)` ports `pen.js`. Same seed, same points.

**Tests:** pen points equal the JS (fixtures `box`, `line`, `tick`, `strike`, 10 seeds). Contrast: text tokens on card at least 4.5 to 1 in all styles, modes, accents and palettes. Report each pair that fails in the extension too, do not change the token. Sheets: one card per style and mode, type scale in Latin and Devanagari (`खर्च १,२५० रु`).

**Done when:** `mobile/tools/gw :core:design:testDebugUnitTest :core:model:test --tests '*Look*' --tests '*SunTime*' --tests '*Pen*' --tests '*Theme*'`.

### T0.7 Compose components. Sonnet
- [ ] **Files:** `mobile/core/design/src/main/kotlin/me/undistracted/design/ui/<Name>.kt` for each name in 3.3, `strings_ui.xml`, one test and one sheet per file group (buttons, fields, rows, dialogs, charts).

**Facts:** look at `app/components/ui/` for each twin. `UmStepDialog`: bottom sheet, one header, one footer, steps instead of height, asks before it throws away typed text. `UmSegmentedDateTime`: day, month, year, hour and minute as segments, with a Bikram Sambat face when `dateFormat` is `bikramSambat` (the convert function comes in as a parameter, T1.5 gives it). `UmUndoBar`: 6 s, longer when TalkBack runs. `UmAmountField` gives the raw text, parsing is the feature's. `UmLoadable(loadable, empty) { }` shows all states of spec section 12 with their exact words. `UmBars` and `UmSparkline`: say their values to TalkBack as one sentence.

**Tests:** back button in a dialog with typed text asks first, without text closes; undo fires within 6 s and not after; each control is at least 48 dp, has a role and a name; reduced motion stops animation; text is not selectable except in fields.

**Done when:** `mobile/tools/gw :core:design:testDebugUnitTest --tests '*Ui*'` and the sheets were looked at.

### T0.8 App shell and app slots. Sonnet
- [ ] **Files:** `mobile/app/src/main/kotlin/me/undistracted/app/` (`App.kt`, `Graph.kt`, `MainActivity.kt`, `AppNav.kt`, `FeatureEntry.kt`, `FeatureRegistry.kt`, `home/*`), the app stubs of 3.6, themes and splash.

**Facts:** Navigation 3. Bottom bar: Today, Records, Widgets, Settings. From 600 dp wide a side rail, and list and detail side by side. `Graph` is a plain class made in `App`, everything in it `by lazy`. Nothing is read from disk before the first frame except the look. Edge to edge. State survives process death.

**Tests:** the four places open, back goes to Today then leaves, each place keeps its state, no main thread disk access (StrictMode `penaltyDeath` in the test), pictures of all four at 411 dp and 840 dp in light and dark.

**Done when:** `mobile/tools/gw :app:testDebugUnitTest --tests '*Shell*'`.

### T0.9 CI. Haiku
- [ ] **Files:** `.github/workflows/mobile.yml`.

**Facts:** spec section 13 "CI", steps 1 to 5 and the path list. Actions pinned the same way as in the other workflows. Steps: checkout, Java 21, `oven-sh/setup-bun@v2`, `bun install --frozen-lockfile`, `sdkmanager "platforms;android-37.1" "build-tools;36.0.0"`, Gradle cache, both `--check` tools, `mobile/gradlew -p mobile checkAll`, later `:core:sync:liveTest`. `permissions: contents: read`. Signing: when `ANDROID_KEYSTORE_BASE64` is set, decode it to `$RUNNER_TEMP`, never print it. Secrets are not there for pull requests from forks: the build must still pass. Artifacts: debug APK always, picture differences on failure.

**Done when:** `bunx --bun yaml-lint` or `python3 -c "import yaml,sys;yaml.safe_load(open('.github/workflows/mobile.yml'))"` passes and every `run` line was run by hand in a worktree.

### Q0 Gate M0
- [ ] G1, G3 to G8 passed. Installable APK. `mobile/tools/gw checkAll` under 10 minutes with warm caches.

## 7. M1 Proof

### T1.1 JSON like JavaScript. Sonnet
- [ ] **Files:** `mobile/core/sync/src/main/kotlin/me/undistracted/sync/JsJson.kt`, `JsText.kt` (`jsTrim`, `encodeURIComponent`, `decodeURIComponent`), `mobile/tools/fixtures/jsjson.mjs`, `JsJsonTest.kt`.

**Rules:** spec 5.2 rows "JSON text", "New numbers", "sameValue", "encodeURIComponent", "trim". Do not use `URLEncoder` or Kotlin `trim`.

**Tests, each from the real JS:** object `{"b":1,"10":1,"2":1,"a":1}` writes as `{"2":1,"10":1,"b":1,"a":1}`; lone surrogates as `\ud83d` in lower case; control characters `\b \t \n \f \r` and `\u001f`; `/` and U+2028 not escaped; numbers keep their text (`1798800000000`, `12.5`, `1e+21`); `{}` and `[]`; 300 levels deep; a Kotest property: 2,000 random values made by the JS with a fixed seed give the same text. `same`: key order does not count, list order does, `1` and `"1"` differ. `encode("a b/é~'()*😀")` equals the JS. `jsTrim` takes U+FEFF and U+00A0, keeps U+001C.

**Done when:** `mobile/tools/gw :core:sync:test --tests '*Js*'`.

### T1.2 Registers, stamps and merge. Sonnet
- [ ] **Files:** `Reg.kt`, `Stamps.kt`, `Merge.kt` in `core/sync`, `mobile/tools/fixtures/merge.mjs`, `MergeGoldenTest.kt`, `MergeLawsTest.kt`.

**Port of:** `app/sync/merge.js`, whole file, same names. Produces 3.1 `Reg`, `Stamps`, `Stamper`, `Merge`.

**Anchor:** `Stamps.make(1800000000000, 1, "0123456789ab") == "0mywpiww0-0001-0123456789ab"`.

**Tests:** golden cases: newer wins, equal stamp settled by text, `[s]` against `[s,null]`, note removed against edited, note where one has seen the other, both edited (copy id `<loserId>-c<hash>`), loser empty, loser contained in winner, three devices, `~` with dead and unknown ids, newest first lists. Laws (Kotest, 1,000 each): `join(a,b) == join(b,a)`, in groups, twice. **Review focus 3:** `Stamper` with a clock 2 days behind still gives a stamp greater than the old one; with a clock that jumps back between edits, stamps still rise.

**Done when:** `mobile/tools/gw :core:sync:test --tests '*Merge*' --tests '*Stamp*'`.

### T1.3 Paths, shards and edits. Sonnet
- [ ] **Files:** `Paths.kt`, `Edits.kt` in `core/sync`, `mobile/tools/fixtures/edits.mjs`, `EditsGoldenTest.kt`.

**Port of:** path rules of `app/sync/map.js` and the result of `recordEdits` as operations (spec 5.2 second half). Produces `Paths`, `Put`, `applyEdit`, `orderPut(regs, at, ids, newestFirst): Put?`.

**The proof:** each fixture case is a start state and one change, run through the real `readLocal` and `recordEdits`. Output: the registers that changed. The Kotlin edit for the same change must give the same registers, byte for byte. Cases: every table of parity "Sync tables": add, change one field, change nothing, remove, add again after removal, value back to the default, default never chosen, an id with `/`, space and emoji, an expense with an older date (order list written), a note made blank, a note with an unknown field, a nested setting (`focusPanels/pomodoro`).

**Done when:** `mobile/tools/gw :core:sync:test --tests '*Edits*' --tests '*Paths*'`.

### T1.4 One round and live test. Sonnet
- [ ] **Files:** `Round.kt`, `Join.kt` (`joinAccount`) in `core/sync`, `mobile/tools/js-device.mjs`, `mobile/core/sync/src/test/.../MemoryStore.kt`, `MemoryDrive.kt`, `RoundTest.kt`, `mobile/core/sync/src/liveTest/.../LiveFleetTest.kt`, the `liveTest` Gradle source set.

**Port of:** `app/sync/cycle.js` in the order of spec 5.3. Read `tests/unit/sync/cycle.test.js` and port every case that fits into `RoundTest`.

**`js-device.mjs`:** speaks JSON lines on stdin and stdout. It reuses `device()` of `tests/unit/sync/helpers.js`, but its Drive calls go to the Kotlin `MemoryDrive` by messages (`{"call":"read","id":..}`), so both kinds of device share one Drive. Commands: `edit`, `sync`, `clock`, `dump`.

**`LiveFleetTest`:** per seed 2 JS and 2 Kotlin devices, 60 random steps: edits in all tables, fields and tables nobody knows, notes open on two devices, failures before and after a write (lost answer), clocks off by up to 3 days, a cloned device. At the end everybody syncs until quiet. Then: all registers equal as text, every id ever added and not removed is there, every unknown field and table is there, each typed note text is found in some note. A failing seed prints its steps and `-Pseed=<n>` runs it alone.

**More tests:** nothing changed and nothing to send makes exactly one request; `v: 2` in one file stops without any write; only v4 files gives `legacy_only` without a write; the app dies after the nonce is saved and before the answer comes: next round makes no second file; an edit during the send is sent by the next round; folding over 40 files.

**Done when:** `mobile/tools/gw :core:sync:test --tests '*Round*' :core:sync:liveTest -Pseeds=200`.

### T1.5 Time and Nepali calendar. Haiku
- [ ] **Files:** `mobile/core/model/src/main/kotlin/me/undistracted/model/time/` (`NepaliDate.kt`, `TypedDate.kt`, `Periods.kt`, `Format.kt`), `mobile/tools/fixtures/time.mjs`, tests.

**Port of:** `app/utilities/nepaliDate.js`, `app/utilities/typedDate.js`, `app/widgets/expense/dates.js`, `app/data/greetings.js`, `app/data/currencies.js` (`formatMoney`, `formatAmount`), `app/widgets/calendar/utils.js`, `app/widgets/dateToday/utils.js`.

**Anchors:** `adToBs(2027, 1, 1) == "2083 9 17"`, `bsToAd(2083, 9, 17) == "2027-01-01"` (months from 1).

**Tests:** every day of the table both ways. Fixtures in `Asia/Kathmandu`, `America/New_York`, `Pacific/Auckland` and `UTC`, with a day when the clock changes. `readTyped` with "tomorrow", "next friday", "15 jan" and a title without a date. Money in all currencies, minus and zero.

**Done when:** `mobile/tools/gw :core:model:test --tests '*time*'`.

### T1.6 Databases and edits. Sonnet
- [ ] **Files:** `mobile/core/data/src/main/kotlin/me/undistracted/data/store/` (`WorkspaceDb.kt`, `AppDb.kt`, daos, `RoomSyncStore.kt`, `RoomEdits.kt`, `RegReader.kt`, `CacheStore.kt`, `DeviceId.kt`, `Workspace.kt`), `mobile/core/data/schemas/`, tests, `backup_rules.xml`, `data_extraction_rules.xml`.

**Facts:** tables exactly as spec 5.1, schema files committed, version 1, `exportSchema = true`. One edit is one transaction: read the registers it needs, `applyEdit`, write, `dirty + 1` for each shard touched. `RegReader.table` reads by `tab`, parses changed rows only. Device id: 12 hex characters, in `noBackupFilesDir`. Backup rules: databases in, `noBackupFilesDir` out.

**Tests:** an edit and a round at the same time lose nothing (100 edits on one thread while rounds run); a crash inside an edit leaves nothing half written; a restored backup (database with another device id) keeps `joined`, clears file ids and nonces and marks all four shards; a database that cannot be opened is renamed, a new one is made and `Workspace.wasReset` is true; a row with broken JSON is skipped and kept; 10,000 registers: read one table under 100 ms on the JVM.

**Done when:** `mobile/tools/gw :core:data:testDebugUnitTest --tests '*store*'`.

### T1.7 Network client and Drive. Sonnet
- [ ] **Files:** `data/net/` (`ApiClient.kt`, `Online.kt`, `Breaker.kt`, `Clock.kt`), `data/google/GoogleDrive.kt`, tests with `mockwebserver3`.

**Facts:** spec section 7. API base `https://api.undistracted.me`. Drive calls in parity section 2. Timeouts 30 s for Drive, else those in parity. 401: renew the token once, then `signed_out`. 403 with storage quota words: `full`. 403 for scope: `no_access`. Codes as in `app/sync/drive.js`. Upload body of `create`: `multipart/related` with metadata and the text.

**Tests:** each code of `drive.js`, paged `list`, `read` of a missing file gives `null`, `update` of a missing file gives `null`, offline makes no request, `Retry-After: 7` waits 7 s, the breaker waits 30 s then 1, 2, 5 min, nothing in the log holds a token, coordinates leave with 2 decimals, the request has no `Origin`.

**Done when:** `mobile/tools/gw :core:data:testDebugUnitTest --tests '*net*' --tests '*GoogleDrive*'`.

### T1.8 Google sign-in and secrets. Sonnet
- [ ] **Files:** `data/google/` (`GoogleTokens.kt`, `PlayGoogleTokens.kt`, `GoogleScopes.kt`, `UserInfo.kt`), `data/secret/` (`SecretBox.kt`, `KeystoreSecretBox.kt`), tests with a fake Play client.

**Facts:** plan A of spec 6.1. Six scopes of parity "Google sign in". `gmail.labels` only by `GoogleTokens.ask(GMAIL_LABELS)`. Tokens in memory only, renewed 2 minutes before their end. `interface PlayAuth { suspend fun authorize(req): AuthResult; suspend fun clearToken(t: String) }` wraps `AuthorizationClient`, so tests need no Play services. Build plans B and C **not** now. Leave only the interface.

**Anchor:** account id of `" Test@Example.com "` is `gcec43795602024c2`.

**Tests:** background call that needs a screen gives `NeedsScreen` and starts nothing; after 401 exactly one `clearToken` and one new ask; a missing scope disables only its feature; no Play services gives a state with words, not a crash; `SecretBox` with a lost key gives `null`; two calls at once ask once.

**Done when:** `mobile/tools/gw :core:data:testDebugUnitTest --tests '*Google*' --tests '*Secret*'`.

### T1.9 Profiles, first sync, earlier versions. Sonnet
- [ ] **Files:** `data/profile/` (`ProfileRepo.kt`, `SignIn.kt`), `data/sync/` (`FirstSync.kt`, `Points.kt`), tests.

**Port of:** `app/profiles/registry.js` (`cleanRegistry`, `cleanProfile`, `sameAccount`), `app/profiles/account.js`, `joinAccount` in `app/sync/map.js`, `keepPoint` and `restorePoint` in `app/sync/live.js`.

**Produces:** `ProfileRepo { val all: Flow<List<Profile>>; val active: Flow<Profile>; suspend fun create(..); suspend fun open(id); suspend fun remove(id) }`, `SignIn.finish(user: UserInfo): SignInResult` (`Joined`, `SwitchedTo(profileId)`, `Linked`), `Points { suspend fun list(); suspend fun keep(reason); suspend fun restore(id) }`.

**Tests:** 8 profiles at most, home cannot be removed; each profile has its own database and no data crosses; first sync with account files keeps records made on the phone; first sync to an empty account sends all; **review focus 5:** signing in with the account of another profile gives `SwitchedTo`, and both databases are unchanged; at most 5 points, a restore is a normal edit that reaches a JS device in `MemoryDrive`.

**Done when:** `mobile/tools/gw :core:data:testDebugUnitTest --tests '*Profile*' --tests '*SignIn*' --tests '*Points*'`.

### T1.10 Sync engine and shared job. Sonnet
- [ ] **Files:** `data/sync/SyncEngine.kt`, `SyncState.kt`, `data/work/` (`RefreshWorker.kt`, `EditSyncWorker.kt`, `WorkPlan.kt`), tests with WorkManager helpers.

**Produces:** `SyncEngine { val state: StateFlow<SyncState>; fun edited(); suspend fun syncNow(reason: String) }`, `WorkPlan.apply(minutes: Int?)`.

**Facts:** timing of spec section 9. Unique periodic work `um-refresh` with network and battery-not-low, unique one-time work `um-edit-sync` with `REPLACE` and 10 s. One lock per profile. `RefreshWorker` runs sync for profiles with a placed widget, then each `Refresher` that is due, 2 minutes at most, and keeps what is finished.

**Tests:** ten edits in 3 s give one round; edits for 30 s without a pause give a round after 10 s; the app and the job at once give one round; only one periodic job exists after 5 starts; "off" cancels it; a failing refresher does not stop the next; signed out makes no Drive call; the visible app asks every 60 s and every 5 min after 5 min without a touch.

**Done when:** `mobile/tools/gw :core:data:testDebugUnitTest --tests '*SyncEngine*' --tests '*work*'`.

### T1.11 Accounts screen and Sync check page. Sonnet
- [ ] **Files:** `app/settings/accounts/*`, `app/settings/synccheck/*` (debug source set only), strings, tests, pictures. Recipe R2.

**Facts:** Accounts: Google sign in and out, what is synced, last sync time, "Sync now", earlier versions, words of `app/components/settings/copy/accounts.js`. Sync check: signs in, lists name, size and date of `um5.*` files, **writes nothing** and shows no content. It also says "Found only files of the old version" for v4 names.

**Tests:** all states of `SyncState` with their words; Sync check against `MemoryDrive` does no `create`, `update` or `remove`; the page is not in the release build.

**Done when:** `mobile/tools/gw :app:testDebugUnitTest --tests '*Accounts*' --tests '*SyncCheck*'`.

### Q1 Gate M1
- [ ] G1 to G8 passed, `liveTest` with 1,000 seeds.

### LIVE check L1. Owner and lead, when the owner is ready. Blocks nothing.
- [ ] Owner does steps 1 to 4 of spec section 17. Result goes into `mobile/docs/parity.md` section 5, question 1. If the files are **not** visible, the lead writes a small plan for plan B and asks the owner first, since it changes the backend.

## 8. M2 First loop

### T2.1 Widget core and slots. Sonnet
- [ ] **Files:** `mobile/widgets/src/main/kotlin/me/undistracted/widgets/core/` (`Shape.kt`, `FaceBox.kt`, `TextFit.kt`, `UmGlanceWidget.kt`, `WidgetPusher.kt`, `Bindings.kt`, `ConfigActivity.kt`, `WidgetActions.kt`, `States.kt`, `WidgetRegistry.kt`), manifest with 21 receivers, `res/xml/widget_info_*.xml`, the slots of 3.6, tests.

**Facts:** spec sections 5.4 and 10. `SizeMode.Exact`. Min 48 x 48 dp, resize both ways, no upper limit, `updatePeriodMillis = 0`, `widgetFeatures="reconfigurable"`. Pusher waits 300 ms, compares a hash of the data, look and time face. It starts with the process, and `suspend fun flush()` is called at the end of every worker and action, so a process that is stopped right after has drawn first. Update the harness of T0.4 to take a `WidgetSpec`. Steps of type come from design.md section 8.

**Produces:** 3.4, plus `WidgetActions.run<A>(params)`, `States.Empty`, `States.Offline`, `States.SignedOut`, `States.Gone`, `States.NeedsSetup`.

**Tests:** `shapeOf` at each border of spec section 10; `fit` never cuts a word, with Devanagari and font 2.0; `rows` gives whole rows only; binding rules: one, several and none (none binds to `id = type` and writes **no** `w/` register), "New list" writes one; removing a widget deletes only its binding; **review focus 2:** the bound instance is removed by a round: the face is `States.Gone` with "Pick another", no register is written, and when the list comes back the widget shows it again; the same data twice pushes once; a worker that changes data and ends has pushed before it returns; **review focus 4:** a sample with 500 rows of 20,000 characters stays under 500 KB; after process death the face is drawn from the database; immutable `PendingIntent`s.

**Done when:** `mobile/tools/gw :widgets:testDebugUnitTest --tests '*core*'`.

### T2.2 List repo, settings repo and real extension test. Sonnet
- [ ] **Files:** `data/repo/ListRepo.kt`, `SettingsRepo.kt`, `Loadable.kt`, `data/src/test/.../RealExtensionTest.kt`, `mobile/tools/js-device.mjs` (add commands `read <key>` and `write <key>`).

**Facts:** contracts of 3.2. Settings defaults from `Shared.defaults`. Setting a value equal to the default with no register writes nothing. Nested settings (`focusPanels`, `notificationTypes`, `modePrefs`, `notchBehavior`, `notchOptions`) have one register per part.

**`RealExtensionTest`:** Kotlin repos on Room and a real JS device share a Drive. An item saved by a repo is read from the JS storage key and the other way round. Each R1 task adds its own feature to the list `RealExtensionTest.features`, as a small file `data/src/test/.../real/<Feature>Real.kt` found by class name, so no file is shared.

**Tests:** list order equals the JS for plain and newest first lists; 1,000 items: save one under 50 ms; `restore` after `remove`; setting flows send nothing when another setting changes.

**Done when:** `mobile/tools/gw :core:data:testDebugUnitTest --tests '*repo*' --tests '*RealExtension*'`.

### T2.3 Dialog host, share and quick add. Sonnet
- [ ] **Files:** `app/quick/DialogHostActivity.kt`, `app/quick/QuickAdd.kt`, `app/share/ShareActivity.kt` (stub until T3.10), `res/xml/shortcuts.xml`, tests.

**Facts:** a see-through activity that shows one `UmStepDialog` over the home screen, own task, not in recents, keeps typed text through rotation. It is not exported. The dialog is found by `FeatureEntry.id` and an optional item id. Shortcuts: add expense, new note, add task, start timer.

**Tests:** opens for a known id, an unknown id closes quietly, back returns to the home screen, typed text survives rotation and process death.

**Done when:** `mobile/tools/gw :app:testDebugUnitTest --tests '*quick*'`.

### T2.4 Expenses R1. Haiku
- [ ] **Facts:** parity 3.17. JS: `app/widgets/expense/useExpenses.js` (`computeSummary`, `computeDayComparison`, `inCurrency`, `getCategoryInfo`, `RANGE_CONFIG`), `csv.js`, `dates.js`. Table `x/<instanceId>`, newest first. Id `exp_<ms>_<6 rand>`, amount above 0 with 2 decimals, note 100 characters and left out when empty.
**Extra tests:** edit keeps id, currency and time of day; entries without a currency count; budgets are strings; CSV with `\r\n`, quotes, empty lines, 5,000 rows; adding with an older date writes the order list; from 450 entries `nearLimit` is true (the limit itself is owner question D1); **no** entry is ever dropped by the phone.

### T2.5 Expenses R2. Sonnet
- [ ] **Facts:** list by day with totals, search, category filter, charts by period, budget, CSV import (replace after a confirm with the count), export and example by the system file picker, warning with "Export" near the limit.
**Review focus 1:** `parseAmount(text: String): BigDecimal?` in `model/expense/Amount.kt`: `"१२५०"` is 1250, `"12,50"` is 12.5, `"1,250"` is 1250, `"1,25,000"` is 125000, `"12.505"` is 12.51, `""`, `"abc"`, `"0"` and `"-5"` are null. Rule for one comma: 3 digits after it mean thousands, 1 or 2 mean decimals.

### T2.6 Expenses R3. Sonnet
- [ ] **Rank:** period total, add button, budget bar, budget and left, recent rows. Tap the total opens the list. A phone setting hides amounts. `nextChange` is the next period start.
**Extra tests:** over budget, no budget, amount with 9 digits at 110 x 110 dp, currencies with long signs, week starting Sunday and Monday.

### T2.7 Notes R1. Sonnet
- [ ] **Facts:** parity 3.8, spec 5.3 "An open note". JS: `app/utilities/noteText.js`, `app/components/notes/NotePreview.jsx` (`parseBlocks`, `renderInline`), `app/widgets/notes/editor/signs.js`, `keys.js`, `autoLinks.js`. Table `n/<instanceId>/<noteId>`. Blank notes have no register. `NoteRepo.save(id, text, base: Reg)` uses `putNote`, `saveResult` is `Saved` or `CopyMade(id)`.
**Extra tests:** parse then write gives the same text for 2,000 random texts and for the strings in `tests/unit/notes/noteMarkdown.test.js`; `toggleCheck(text, line)` changes one character; a draft saved on a register that changed since keeps both texts on all devices (with a JS device); `updatedAt` only changes with the text.

### T2.8 Notes R2. Sonnet
- [ ] **Facts:** `BasicTextField` with `TextFieldState` and an output transformation that styles the signs, never changing the text. Toolbar: bold, italic, underline, strike, H1 to H3, lists, checklist, quote, code, highlight, link. Enter continues a list, Enter on an empty item ends it. Autosave 2 s after the last key, on pause and before a round.
**Extra tests:** open then close writes nothing; 20,000 characters: a key press handled under 16 ms in a JVM measure of the styling; Devanagari with an input method that composes; a round that changes the open note with and without unsaved text; undo and redo; paste of formatted text becomes signs as in `editor/pasted.js`.

### T2.9 Notes R3. Sonnet
- [ ] **Rank:** title, text, "n of N", previous and next, new. Checklist rows can be ticked from the widget. Tap opens the editor. The shown index is in `binding.local`. A phone setting hides the text.
**Extra tests:** empty list, one long word, a 20,000 character note, ticking line 3 changes only that line and syncs.

### T2.10 Tasks R1. Sonnet
- [ ] **Facts:** parity 3.19. JS: `app/widgets/tasks/utils.js`, `app/utilities/googleTasks.js`. Local table `tk`, newest first. Google tasks live only in `cache` and are never written to a register. Google edits are shown at once and undone when the call fails. Offline edits of Google tasks are refused with words, as in the extension.
**Extra tests:** `partitionTasks`, `dueLabel` in 4 zones; `due` sent as `YYYY-MM-DDT00:00:00.000Z`; 401 renews once; a list with 100 done tasks.

### T2.11 Tasks R2. Sonnet
- [ ] **Facts:** list switch (this device, Google lists), add with a date typed in the title, notes, due, done ones below (10 at most), search, undo for local ones, pin to countdown (button off until T3.5).

### T2.12 Tasks R3. Sonnet
- [ ] **Rank:** first task with its check, count left, more rows, add, done rows. Ticking shows at once. `nextChange` is midnight when a due label is shown.
**Extra tests:** two quick taps on one check end in the state of the last tap; all done; 100 tasks; a 60 character title at 110 x 220 dp.

### Q2 Gate M2
- [ ] G1 to G8 passed. G2 includes `RealExtensionTest`: an expense, a note and a task made on the phone are in the real JS storage and back.
- [ ] The lead looks at all three features as one set and writes a short list "what every later face copies" into `mobile/docs/design.md`.

## 9. M3 Records

### T3.1 Alarms, notices and next change. Sonnet
- [ ] **Files:** `data/alarm/` (`AlarmPlanner.kt`, `AlarmReceiver.kt`, `SystemEvents.kt`), `app/notify/` (`Notifier.kt`, `Channels.kt`), `widgets/core/NextChangeScheduler.kt`, tests.

**Produces:** `interface NoticeSource { val type: String; suspend fun next(ws: Workspace, now: Long, zone: ZoneId): Notice? }`, `data class Notice(val key: String, val type: String, val at: Long, val exact: Boolean, val params: JsonObject)`, `Notifier.show(notice)`.

**Facts:** spec section 9. Texts from `Shared.notices`, same words as `buildNotification` (anchor: an event in 240,000 ms says "In 4 min"). One channel per type. `fired` keeps a notice from showing twice, cleaned after 400 days. Drawing uses one `RTC` alarm, never `RTC_WAKEUP`. Notices use `setExactAndAllowWhileIdle` only when `exact` and allowed, else `setWindow`. Everything is set again at boot, app update, time change, time zone change and after data changes. Permission is asked when the first notice is turned on, with a reason.

**Tests:** **review focus 3:** zone change from Kathmandu to New York plans events again at local time and shows none twice; clock set back a day shows nothing twice; 3 placed widgets give one draw alarm at the earliest time; no permission: no crash and a line in settings; the phone was off at the time: a notice up to 10 min late shows, an older event notice does not, a 9 AM notice shows until the end of the day; reboot.

**Done when:** `mobile/tools/gw :core:data:testDebugUnitTest :app:testDebugUnitTest :widgets:testDebugUnitTest --tests '*larm*' --tests '*Notif*' --tests '*NextChange*'`.

### T3.2 Events, Calendar and holidays R1. Sonnet
- [ ] **Facts:** parity 3.5 and 3.6. JS: `app/widgets/events/agendaModel.js`, `events/utils.js`, `app/utilities/calendarEvent.js`, `calendar/utils.js`. Table `ev`, ids are **numbers** in JSON. Google events in `cache`, fresh 15 min, `Refresher` "calendar". Holidays 24 h, a copy ships in the app. Notice: 5 min before, key `<id>_<startDate>_<startTime>`.
**Extra tests:** id stays a JSON number after an edit; two events added in one millisecond get different ids; events over midnight, without time and without end; `fromGoogle` with every answer status; a Google event never becomes a register; paging.

### T3.3 Countdown, Special days and Subscriptions R1. Haiku
- [ ] **Facts:** parity 3.4, 3.14, 3.21. JS: `countdown/utils.js`, `occasions/utils.js`, `subscriptions/utils.js`, `renewalDate.js`. Tables `cd`, `bd`, `sb`, `sm`, pin `k/countdown_pinned_<instanceId>` whose value is a JSON **string**. Contacts from Google in `cache`, 24 h. Notices at 9 AM local for special days and renewals.
**Anchor:** `nextRenewalDate("2026-01-31", "monthly", "2026-02-10") == "2026-02-28"`.
**Extra tests:** 29 February in normal years, repeat weekly, monthly and yearly, "since" mode, a pin whose target is gone, totals per currency with paused ones left out. Split in three fixture files and three repos.

### T3.4 Events and Calendar R2. Sonnet
- [ ] **Facts:** agenda by day with past events, add dialog as in `UnifiedAddDialog` (title with a typed date, day, time, length), month view in Bikram Sambat and Gregorian with dots, day sheet in place of hover, join call, open in Google. Google events are read only and say so.
**Extra tests:** month that starts on each weekday, switch of calendar type keeps the picked day, a day with 20 events.

### T3.5 Countdown and Special days R2. Sonnet
- [ ] **Facts:** list, add, edit, pin from events, tasks and special days (turns on the button of T2.11), own and contact days, "From Google Contacts" mark. Both are two small feature folders.

### T3.6 Subscriptions R2 and R3. Sonnet
- [ ] **Facts:** presets with their colors, pause, totals per currency. **Rank:** next renewal (or the monthly total, a setting), add, rows by next date, "n more".
**Extra tests:** 1 currency and 4 currencies, all paused, renewal today.

### T3.7 Events and Calendar R3. Sonnet
- [ ] **Events rank:** next event and when, add, more rows, join call, refresh. **Calendar rank:** today, week rows, month, arrows. Month offset in `binding.local`, back to today after midnight. Grid is flat: one row composable for each week, cells are text with a drawable behind.
**Extra tests:** "now" state and its `nextChange` (start, end, 30 min before), Bikram Sambat months with 29 and 32 days, 48 x 48 dp, bundle size of the full month.

### T3.8 Countdown and Special days R3. Sonnet
- [ ] **Countdown rank:** number and unit, title, date. Last 24 h: `Chronometer` counting down in an `AndroidRemoteViews` island, no update while it runs. **Special days rank:** next name and days, type icon, add, more rows, photo.
**Extra tests:** exactly at the target, past target, repeat jumps to the next one, offline photo is a letter.

### T3.9 Pocket R1. Haiku
- [ ] **Facts:** parity 3.18. JS: `app/widgets/pocket/utils.js` (all exports). Tables `pi`, `pf`, `pm`. Delete sets `deletedAt`, never removes the register. Tombstones go after 30 days as in `pocketStore.js`.
**Extra tests:** every function of `utils.js`; 20,000 character limit; the same text saved twice moves to the top; folder deleted: its items stay.

### T3.10 Pocket R2 and R3. Sonnet
- [ ] **Facts:** library with kinds, folders, date and site groups, copy, open, undo, JSON import and export. `ShareActivity` takes `text/plain` shares and `ACTION_PROCESS_TEXT`, saves at once and shows a small "Saved" card with folder choice, closes after 3 s. Input is checked: http and https only for links, 20,000 characters. **Rank:** newest item, count, add (reads the clipboard only on tap), more rows.
**Extra tests:** share of text with a link inside, empty share, an `intent:` link is kept as text, code stays code.

### T3.11 Routines. Sonnet
- [ ] **Files:** R1 and R2 for `routines`, `data/routines/RoutineRunner.kt`.

**Facts:** parity 4.5, spec section 8 "Routines". JS: `app/profiles/routines.js` (all exports). Table `rt`. Runs on the phone: triggers `manual`, `schedule`, `battery`, `profile`, `location`, actions `notify`, `setTheme`, `activateProfile`, `toggleFocusSetting`, `fetchJson`, `openTab` by a notice. Others show "Runs on your computer". Switch "Run on this phone" is phone only and **off** for routines that came by sync. Battery by the shared job and when the app opens, no own service. Location: new city when the app reads the place.

**Extra tests:** `normalizeRoutine` cases; a routine with `runFlow` edited on the phone keeps that action unchanged; claimed once per 60 s, battery once per 12 h; `fetchJson` takes https only, no private addresses, 1 MB at most; `setTheme` changes the synced look; time zone change.

### T3.12 Profiles screens, Today and search. Sonnet
- [ ] **Files:** R2 for `profiles`, `app/home/TodayScreen.kt`, `app/home/RecordsScreen.kt`, `app/home/Search.kt`.

**Facts:** parity 4.6. Profile switch in the top bar, 8 at most, look (name, color, icon) syncs. Today: both dates, next events, open tasks, budget left, running timer and weather slots (filled in M4 through `FeatureEntry.today`). Search asks every `FeatureEntry.search`.

**Extra tests:** switching profile changes every list and no widget; search with 500 items in each feature answers under 200 ms; Devanagari search; Today when everything is empty.

### Q3 Gate M3
- [ ] G1 to G8 passed.

## 10. M4 Glance

### T4.1 Clock, Date and Progress R1 and R3. Haiku for R1, Sonnet for R3
- [ ] **Facts:** parity 3.1 to 3.3. JS: `clock/utils.js`, `dateToday/utils.js`, `progress/utils.js`. Settings in a small dialog, no screen in Records. Clock is `TextClock` with `setTimeZone` for extra clocks, format from `clockFormat` or the phone: **no** update each minute. Date changes at midnight, for `ne` at midnight in Nepal (UTC+5:45). Progress dots are one small bitmap or text rows, percent is floored, next change is the next whole percent, but never sooner than 15 min.
**Extra tests:** greeting changes by hour through `nextChange`; 12 h and 24 h; 2 zones at 48 x 48 and 560 x 480 dp; week starts Monday; year in both calendars; Nepal date while the phone is in New York.

### T4.2 Weather R1, R2 and R3. Sonnet
- [ ] **Facts:** parity 3.9 with all calls. JS: `app/widgets/weather/utils.jsx`, `sentences.js`, `sky/look.js` (`backdrop`). Cache 30 min, 6 places. Place: chosen, else coarse location when allowed, else IP, else Kathmandu. Location is asked for only after a tap on "Use my place". Sky: a fixed gradient by kind and sun height. `Refresher` "weather".
**Rank:** temperature, condition and icon, city, air quality, sun times.
**Extra tests:** every WMO code has an icon and words; sentence style in all sizes; denied location; only air quality fails; imperial; saved data older than 6 h shows its age.

### T4.3 Stocks R1. Sonnet
- [ ] **Facts:** parity 3.13 with all calls (`companies` is a **POST** with body `[]`). JS: `stock/portfolio.js`, `stock/utils.js` (`buildSparklinePaths`, `fmt*`, `holdingPnl`, `intlTicker`), `stock/search.js` if present. Settings `symbols`, `holdings`, `names` in `ws/<id>`. 3 watched at most. `Refresher` "stocks" skips closed markets (Nepal: Sunday to Friday as the JS knows it, else every second hour).
**Extra tests:** lots bought today, GBX, a symbol that no longer exists, an error for one of three, no exchange between currencies.

### T4.4 Stocks R2 and R3. Sonnet
- [ ] **Facts:** holdings screen with lots, search, profit. **Rank:** price and change, name, sparkline, more rows, profit. Up and down always with a sign, colors by the mono rule. Sparkline bitmap 200 x 60 dp at most.
**Extra tests:** flat line, one point, minus, market closed, hidden amounts.

### T4.5 News R1, R2 and R3. Sonnet
- [ ] **Facts:** parity 3.16. JS: `rss/utils.js`, `rss/feeds.js`, `rss/opmlParser.js`, merge logic in `useRssMulti.js`. Scrolling list on tall sizes, one headline with next on small ones. No auto advance. Stories open in a Custom Tab. OPML by the file picker, 10 turned on at most.
**Extra tests:** feed without dates, HTML signs in titles, one feed fails, 2 widgets with different feeds, links that are not http are dropped.

### T4.6 Daily read and Bookmarks. Sonnet
- [ ] **Facts:** parity 3.15, 3.10 and 3.11. JS: `dailys/useDailyPicks.js` (`dayIndex`, `pickForDay`, `pickShort`), `bookmark/utils.js`, `app/data/sharedBookmarks.js`. Top sites is "Bookmarks" on the phone: a grid of `bm`. `hidden_top_sites` is never touched. Bookmarks keep 20 in the extension (owner question D1): from 18 the phone warns. Icons by `API/favicon`, else a letter.
**Extra tests:** day changes at UTC midnight as in the JS; longest quote at every size; joke offline falls back to a quote; a bookmark without a name.

### T4.7 Focus timer R1, R2 and R3. Sonnet
- [ ] **Facts:** parity 3.7. JS: `pomodoro/stats.js`, `pomodoro/utils.js`. Settings sync, state and history stay on the phone (D2 is an owner question). `focus_history` keeps 500. State machine in `core/model`: `fun step(s: TimerState, e: TimerEvent, now: Long): TimerState`, no clock inside. Running: `Chronometer` on the widget and in an ongoing notice, **one** exact alarm at the end, no foreground service. Rain: `RainService` (media3) only while it sounds.

**Rank:** time left, play or pause, presets, label, reset, history.

**Extra tests:** every state and event pair; pause and go on 5 times keeps the sum; phone off during the session: it ends as done at the right time; reboot while running; clock set forward; two widgets share one timer; exact alarms refused: says "may be some minutes late"; runs under 30 s are not saved; stats equal the JS.

### T4.8 Now playing. Sonnet
- [ ] **Files:** `data/media/MediaSource.kt`, `app/media/MediaListener.kt`, `widgets/media/*`, `data/spotify/*`, `app/settings/accounts/Spotify*`.

**Facts:** parity 3.12, spec 6.2. `NotificationListenerService` used only for `MediaSessionManager`, no notice text is ever read. Art is scaled to 120 dp before it is sent. Setup explains the access. Spotify PKCE in a Custom Tab, redirect `me.undistracted.app://spotify`, `state` checked, tokens in `SecretBox`, a failed refresh never clears them. Client id from the build setting `SPOTIFY_CLIENT_ID`, empty is allowed and hides the row.

**Rank:** play or pause, title, artist, next, previous, art.

**Extra tests:** no access, nothing playing, player without "previous", 10 changes in one second give at most 2 updates, wrong `state` is refused, access taken away while playing. **LIVE L2** (owner, blocks nothing): Spotify redirect set, sign in once.

### T4.9 Widget place and settings pages. Sonnet
- [ ] **Files:** `app/home/WidgetsScreen.kt`, `app/settings/*` pages, `SettingsSearch.kt`.

**Facts:** parity 4.1, 4.7, 4.8, 4.10. Widget place: each type drawn from `samples()` with the real look, "Add to home screen" (`requestPinAppWidget`, words when the launcher cannot), placed widgets with their settings. Settings: names and order of `app/components/settings/copy/`, all pages of parity 4.7. Notch, Blocked sites, Flows and AI access are greyed out with the extension's own words. `UmLocked` for a setting another one decides about. Look: follow the synced one, "Use a different look on this phone", "Follow the phone" for day and night. Refresh: 30, 60, 180 min or off. Battery page: last sync, what is allowed, what runs.

**Extra tests:** every setting writes the same register as the extension (fixture from `APP_SETTINGS_DEFAULTS`); a changed look redraws all placed widgets once; the phone's own look never syncs; search finds each row; a notification type turned off cancels its alarms.

### Q4 Gate M4
- [ ] G1 to G8 passed. All 21 bools are on. The picture reviewer also looks at all 21 at 187 x 187 dp on one sheet: they must read as one family.
- [ ] Count jobs and alarms in a simulated day (Robolectric clock, 6 widgets): 24 jobs at most, 0 wakeups to draw. This test stays in `checkAll`.

## 11. M5 Modes and care

### T5.1 Focus Mode. Sonnet
- [ ] **Facts:** parity 4.2, `app/components/FocusMode/`. Full screen activity, screen stays on, big clock, greeting, date, weather, search (Google, DuckDuckGo, YouTube, Perplexity, with suggestions), sites from bookmarks, panels (timer, next event, special day, stock, media), tasks. Settings `focus*` sync. Backgrounds: color, orb (still), photos from `API/photos/curated` sized to the screen. Landscape too. Back leaves.
**Extra tests:** each panel off and on, offline photo falls back, suggestions stop when offline, clock without a per second recomposition of the whole screen (recomposition count), burn-in shift of 4 dp every 5 min.

### T5.2 Note Mode and Look Away. Sonnet
- [ ] **Facts:** parity 4.3 and 4.4. Note Mode: the editor of T2.8 full screen with the clock and weather as set. Look Away: counts only while the screen is on, by screen on and off events while our process lives plus one non-wakeup alarm, a high notice opens the 60 s break, snooze 5, 10 or 15 min. Off by default. Messages from the API with the built in list.
**Extra tests:** screen off for 10 min starts the count again, snooze, off cancels the alarm, no service is started.

### T5.3 Page Watcher R1, R2 and R3. Sonnet
- [ ] **Facts:** parity 3.20, spec 6.3. JS: `watcher/reading.js`, `watcher/utils.js` with a small DOM in fixtures. Kotlin reads with jsoup. Room tables `watch_item`, `watch_change`. No sync, and the screen says so. Fetch without cookies, 2 MB, 15 s, no private addresses **also after each redirect and after DNS**. `Refresher` "watcher" with its own intervals, faster than hourly says it costs battery. Add from the share sheet.
**Rank:** changed ones first, count, rows with value and arrow, check now.
**Extra tests:** the cases of `tests/unit/watcher/`, `http://10.0.0.1`, `http://localhost` and a redirect to them are refused, a login page instead of the page, a page of 10 MB, price in Devanagari digits.

### T5.4 Export and import. Sonnet
- [ ] **Facts:** parity 4.15, JS `app/components/settings/Data.jsx` and the store it calls. Same file both ways. Import is a set of normal edits, one earlier version is saved first, notes are kept. A record on the phone that is not in the file is removed only for keys the file has.
**Extra tests:** a file made by the JS exporter (fixture) imports and exports again with the same content; a broken file changes nothing; a file of 20 MB; no token in an export.

### T5.5 Unread mail. Haiku
- [ ] **Facts:** parity 4.6 "Unread mail", JS `app/mail/counts.js`. Off by default, asks for `gmail.labels` only when turned on. Stores one number per profile. Shown on the profile mark and on Today. `Refresher` "mail".
**Extra tests:** scope refused turns the switch back with words, 0 shows nothing, 1,200 shows `999+`, turned off deletes the number.

### T5.6 First run, What's new, notices and shortcuts. Sonnet
- [ ] **Facts:** parity 4.9, 4.11, 4.16. First run: 3 short steps (what it is, sign in or later, add a first widget), can be skipped, asks for no permission. Quick Settings tile for the Focus timer. Licences screen: fonts, pen, libraries. Play review prompt is left out until the app is in the store.
**Extra tests:** skip at each step, shown once, works signed out and offline.

### Q5 Gate M5
- [ ] G1 to G8 passed. Every row of `mobile/docs/parity.md` section 6 is `done` or `notice only`.

## 12. M6 Polish

Group Y: T6.1, T6.2, T6.3. Group Z: T6.4, T6.5, T6.6.

- [ ] **T6.1 Access pass. Sonnet.** A test walks every screen and widget sample: name, role, 48 dp, contrast 4.5 to 1, order of focus, font 2.0 without lost controls, state said in words and not only in color. Fix what it finds. Done when `gw checkAll` has `AccessTest` green for all features.
- [ ] **T6.2 Speed and size. Sonnet.** R8 rules, startup and baseline profile files, `mobile/benchmark` with cold start and list scroll (they run on the owner's phone). JVM checks that stay: no work before the first frame in `Graph`, recomposition counts of the five biggest lists, release APK under 12 MB. Done when `gw :app:assembleRelease checkSize` passes.
- [ ] **T6.3 Words and languages. Haiku.** List every string with its screen, find em-dashes, commas before the last "and", repeats and words that differ from the extension's. English only in version one. Right to left does not crash. Done when `bun mobile/tools/check-words.mjs` is clean.
- [ ] **T6.4 One family. Sonnet.** All widgets side by side in each style and mode, with the "what every later face copies" list. Even out gaps, type steps and icon sizes. Try brand type for the one big figure (spec section 10) on Date and Expenses. Keep it only if font scale and TalkBack still work.
- [ ] **T6.5 Security pass. Sonnet, fresh.** Spec 6.3 line by line with a test or a file line as proof. Release APK: unpack it and look for keys, addresses, debug pages and exported components.
- [ ] **T6.6 Owner's checklist. Haiku.** `mobile/docs/release-check.md`, 20 minutes on a phone: install, sign in, edit both ways, 6 widgets at odd sizes, reboot, airplane mode, one night with `dumpsys batterystats` and how to read it. Plus the store steps of spec section 17.

### Q6 Gate M6
- [ ] G1 to G8 passed, `liveTest` with 5,000 seeds, three breakers at once (one on sync and data, one on widgets, one on screens) until all three find nothing above minor.
- [ ] **LIVE L3**, owner with the checklist of T6.6: battery under 1% a day, cold start under 600 ms, Pixel, Samsung and Xiaomi sizes. Results go into the parity file. Findings come back as tasks.

## 13. Owner questions

The plan changes nothing for these. The app works with today's extension and shows a warning where needed.

| # | Question | Until then |
|---|---|---|
| D1 | Raise the limit of 500 expenses (`MAX_ENTRIES` in `app/widgets/expense/useExpenses.js`) and 20 bookmarks (`app/data/sharedBookmarks.js`)? The extension drops the oldest, and sync then deletes them everywhere | Warning from 450 and 18, with export |
| D2 | Sync Focus timer history? Needs `app/sync/map.js` | Stays on the phone, and the screen says so |
| D3 | Follow the extension's theme by default? | Yes, with a switch |
| D4 | Hourly refresh by default? | Yes |
| D5 | Is `me.undistracted.app` final? Needed before L1 | Used everywhere |
| D6 | Which released extension version writes `um5` files? | The app explains when it finds only old files |
| D7 | Licence of the icon set for an app | Used in test builds, blocks a store release |
| D8 | If L1 fails: may the token endpoint accept codes without a redirect address (plan B)? | Nothing is built for it |

Cloud and store steps only the owner can do are in spec section 17. Never paste a key, password or token into a chat.

## 14. Where each part of the spec is built

| Spec | Tasks |
|---|---|
| 3, 4 platform, modules, shared data | T0.1, T0.2 |
| 5 data and sync | T1.1 to T1.6, T1.9, T2.2. Instances T2.1. Profiles T1.9, T3.12 |
| 6 sign-in, security | T1.8, T4.8, T6.5, L1, L2 |
| 7 network | T1.7 |
| 8 screens, routines | T0.8, T2.3, T3.11, T3.12, T4.9, all R2 |
| 9 battery | T1.10, T3.1, Q4 day count, T6.2, L3 |
| 10 widgets | T0.4, T2.1, all R3 |
| 11 look | T0.5 to T0.7, T4.9, T6.4 |
| 12 states | T0.7, T2.1, all R2 and R3 |
| 13 tests, CI | T0.3, T0.4, T0.9, T1.4, T2.2 |
| 14 done | section 2 |
