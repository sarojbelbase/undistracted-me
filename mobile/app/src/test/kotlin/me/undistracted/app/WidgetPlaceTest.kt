package me.undistracted.app

import android.appwidget.AppWidgetManager
import me.undistracted.app.widgetplace.faceRows
import me.undistracted.app.widgetplace.entryOf
import me.undistracted.app.widgetplace.PAGE_TAG
import androidx.compose.ui.test.hasStateDescription
import androidx.compose.ui.test.assert
import android.content.Intent
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import androidx.navigation3.runtime.NavKey
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import java.io.File
import java.time.Instant
import java.util.TimeZone
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.runBlocking
import me.undistracted.app.expense.ExpenseEntry
import me.undistracted.app.settings.appearance.AppearanceEntry
import me.undistracted.app.tasks.TasksEntry
import me.undistracted.app.widgetplace.CATALOG
import me.undistracted.app.widgetplace.GRID_TAG
import me.undistracted.app.widgetplace.Group
import me.undistracted.app.widgetplace.PlaceData
import me.undistracted.app.widgetplace.PlacedWidget
import me.undistracted.app.widgetplace.WidgetPageKey
import me.undistracted.app.widgetplace.WidgetPageRoute
import me.undistracted.app.widgetplace.WidgetPlaceRoute
import me.undistracted.app.widgetplace.words
import me.undistracted.data.store.BindingRow
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.widgets.clock.ClockReceiver
import me.undistracted.widgets.core.FacePictures
import me.undistracted.widgets.core.PREVIEW_LOADING_TAG
import me.undistracted.widgets.core.Placed
import me.undistracted.widgets.core.WidgetKey
import me.undistracted.widgets.core.WidgetPins
import me.undistracted.widgets.expense.ExpenseReceiver
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private class FakePlace(vararg placed: PlacedWidget) : PlaceData {
    override val placed = MutableStateFlow(placed.toList())
    override val pinned = MutableStateFlow<Placed?>(null)
    var supported = true
    var answers = true
    val asked = mutableListOf<String>()
    var resumes = 0
    var all = false

    override fun built(type: String) = all || type in setOf("clock", "dateToday", "progress", "notes", "tasks", "expense", "pocket")
    override fun canPin() = supported
    override suspend fun pin(type: String) = answers.also { asked += type }
    override fun seen() {
        pinned.value = null
    }

    override fun refresh() {
        resumes++
    }

    override suspend fun defaultKey(type: String): WidgetKey? = null
    override suspend fun signedIn() = false
}

private fun widget(id: Int, type: String, profile: String? = null) =
    PlacedWidget(id, type, "home", type, profileName = profile)

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class WidgetPlaceTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val opened = mutableListOf<Pair<String, Int?>>()
    private val zone = TimeZone.getDefault()

    // The clocks in the faces read the phone's clock, which the pictures need to stand still.
    @Before
    fun stopTheClock() {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"))
        SystemClock.setCurrentTimeMillis(Instant.parse("2027-01-01T04:58:00Z").toEpochMilli())
        WidgetPins.seen()
        // Or a face of the test before stands in until the new one is drawn.
        FacePictures.forget()
    }

    @After
    fun restore() = TimeZone.setDefault(zone)

    private fun themed(content: @Composable () -> Unit): @Composable () -> Unit = {
        UmTheme(Look.of(null), false) { Page(content) }
    }

    private fun list(data: PlaceData) = compose.setContent(
        themed { WidgetPlaceRoute(data, null) { type, id -> opened += type to id } },
    )

    private val nav = object : Nav {
        val went = mutableListOf<NavKey>()
        override fun open(key: NavKey) {
            went += key
        }

        override fun back() = Unit
    }

    private fun page(data: PlaceData, type: String, id: Int? = null) = compose.setContent(
        themed {
            WidgetPageRoute(data, WidgetPageKey(type, id), listOf(TasksEntry, ExpenseEntry, AppearanceEntry), nav) { of, widget, _, _ ->
                Text("rows of $of $widget", Modifier.fillMaxWidth())
            }
        },
    )

    private fun reveal(text: String) =
        compose.onNode(hasTestTag(GRID_TAG)).performScrollToNode(hasText(text))

    private fun search() = compose.onNode(hasSetTextAction())

    // ---- the catalog ----

    private fun extension(file: String) = File("../../app/widgets/catalog/$file").readText()

    /** The words of one object of copy.js, as `about` or `keywords`. */
    private fun block(copy: String, name: String): Map<String, String> {
        val body = copy.substringAfter("\n  $name: {\n").substringBefore("\n  },")
        return Regex("""(\w+): (?:'([^']*)'|"([^"]*)")""").findAll(body)
            .associate { it.groupValues[1] to (it.groupValues[2] + it.groupValues[3]) }
    }

    @Test
    fun theCatalogIsThatOfTheExtension() {
        val groups = Regex("""\{ id: '(\w+)', types: \[([^\]]*)] }""").findAll(extension("groups.js")).map { match ->
            match.groupValues[1] to Regex("'(\\w+)'").findAll(match.groupValues[2]).map { it.groupValues[1] }.toList()
        }.toList()
        assertEquals(21, CATALOG.size)
        assertEquals(groups, Group.entries.map { g -> g.id to CATALOG.filter { it.group == g }.map { it.type } })
        assertEquals(groups.flatMap { it.second }, CATALOG.map { it.type })

        val copy = extension("copy.js")
        val about = block(copy, "about")
        val keywords = block(copy, "keywords")
        val context = testContext()
        // The phone says these four in its own words.
        val own = setOf("pocket", "watcher", "quickAccess", "bookmark")
        for (entry in CATALOG) {
            assertEquals(entry.type, keywords[entry.type], context.getString(entry.keywords))
            if (entry.type !in own) assertEquals(entry.type, about[entry.type], context.getString(entry.line))
        }
    }

    @Test
    fun searchFindsTheStartOfAWord() {
        fun find(query: String) = CATALOG.filter { it.words(testContext()).matches(query) }.map { it.type }.toSet()
        assertEquals(setOf("dateToday", "calendar", "stock"), find("nep"))
        assertEquals(setOf("expense", "stock", "subscriptions"), find("money"))
        assertEquals(emptySet<String>(), find("xyz"))
        assertEquals(setOf("rss"), find("news"))
        assertEquals(21, find("  ").size)
        assertEquals(emptySet<String>(), find("(."))
    }

    // ---- the list ----

    private val built = setOf("clock", "dateToday", "progress", "notes", "tasks", "expense", "pocket")

    private fun name(type: String) = testContext().getString(entryOf(type)!!.title)

    private fun openSearch() = compose.onNodeWithContentDescription("Search widgets").performClick()

    @Test
    fun builtOnesHaveAFaceAndTheOthersAreInOneLine() {
        list(FakePlace())
        for (entry in CATALOG.filter { it.type in built }) {
            reveal(name(entry.type))
            compose.onNodeWithContentDescription("Add ${name(entry.type)}").assertExists()
        }
        reveal("14 more on the way")
        val line = CATALOG.filterNot { it.type in built }.joinToString(", ") { name(it.type) }
        compose.onNodeWithText(line).assertExists()
        compose.onNodeWithContentDescription("Add Weather").assertDoesNotExist()
    }

    @Test
    fun theLineGoesWhenAllAreBuilt() {
        list(FakePlace().apply { all = true })
        compose.onNode(hasTestTag(GRID_TAG)).performScrollToNode(hasContentDescription("Add Page Watcher"))
        compose.onNodeWithText("more on the way", substring = true).assertDoesNotExist()
    }

    @Test
    fun aSmallOneWaitsForTheNextSmallOneOfItsGroup() {
        val of = { types: List<String> -> types.map { entryOf(it)!! } }
        val rows = faceRows(of(listOf("clock", "dateToday", "calendar", "progress", "countdown")), true)
        assertEquals(listOf(listOf("clock", "dateToday"), listOf("calendar"), listOf("progress"), listOf("countdown")), rows.map { r -> r.map { it.type } })
        assertEquals(5, faceRows(of(listOf("clock", "dateToday", "calendar", "progress", "countdown")), false).size)
    }

    @Test
    fun countsNoneOneAndThree() {
        val data = FakePlace()
        list(data)
        compose.onNodeWithText("added", substring = true).assertDoesNotExist()
        data.placed.value = listOf(widget(1, "clock"))
        compose.onNodeWithText("1 added").assertExists()
        compose.onNodeWithText("On your home screen").assertExists()
        data.placed.value = listOf(widget(1, "clock"), widget(2, "expense", "Home"), widget(3, "expense", "Work"))
        compose.onNodeWithText("3 added").assertExists()
        // The plus says how many of its kind there are.
        compose.onNodeWithContentDescription("Add Clock").assert(hasStateDescription("1"))
        compose.onNodeWithContentDescription("Expenses, Work").performClick()
        assertEquals("expense" to 3, opened.last())
    }

    @Test
    fun twoThatLookTheSameAreNumberedInTheList() {
        val same = { id: Int -> PlacedWidget(id, "expense", "home", "expense", summary = "3 entries") }
        list(FakePlace(widget(1, "clock"), same(2), same(3)))
        compose.onNodeWithText("3 entries 1").assertExists()
        compose.onNodeWithContentDescription("Expenses, 3 entries 2").performClick()
        assertEquals("expense" to 3, opened.last())
        // One of a type needs no number.
        compose.onNodeWithContentDescription("Clock, 1").assertDoesNotExist()
    }

    @Test
    fun searchingLeavesOnlyWhatItFinds() {
        list(FakePlace(widget(1, "clock")))
        openSearch()
        search().performTextInput("money")
        compose.onNodeWithContentDescription("Add Expenses").assertExists()
        compose.onNodeWithText("On your home screen").assertDoesNotExist()
        compose.onNodeWithContentDescription("Add Clock").assertDoesNotExist()
        compose.onNodeWithContentDescription("Clear").performClick()
        search().performTextInput("weather")
        compose.onNodeWithText("1 more on the way").assertExists()
        compose.onNodeWithContentDescription("Clear").performClick()
        search().performTextInput("xyz")
        compose.onNodeWithText("No widgets found").assertExists()
        compose.onNodeWithContentDescription("Close search").performClick()
        search().assertDoesNotExist()
        compose.onNodeWithContentDescription("Add Clock").assertExists()
    }

    @Test
    fun theFaceOpensItsPageAndThePlusAsksTheLauncher() {
        val data = FakePlace()
        list(data)
        compose.onNodeWithContentDescription("Clock").performClick()
        assertEquals("clock" to null, opened.last())
        compose.onNodeWithContentDescription("Add Clock").assertHeightIsAtLeast(48.dp).performClick()
        compose.waitForIdle()
        assertEquals(listOf("clock"), data.asked)
        compose.onNodeWithContentDescription("Adding").assertExists()
        // Nothing was said, so the button comes back.
        compose.mainClock.advanceTimeBy(10_100)
        compose.onNodeWithContentDescription("Adding").assertDoesNotExist()
    }

    private fun placedNotice(data: FakePlace) {
        list(data)
        compose.onNodeWithContentDescription("Add Clock").performClick()
        compose.waitForIdle()
        data.pinned.value = Placed(9, "clock", "home", "clock")
        // The answer comes by way of the main thread, which the test clock does not drive.
        waitFor("Clock is on your home screen")
    }

    @Test
    fun aPlacedWidgetIsToldWithAWayToItsSettings() {
        placedNotice(FakePlace())
        compose.onNodeWithText("Settings").performClick()
        compose.waitForIdle()
        assertEquals("clock" to 9, opened.last())
    }

    @Test
    fun goSeeItGoesHome() {
        placedNotice(FakePlace())
        compose.onNodeWithText("Go see it").performClick()
        val sent = shadowOf(compose.activity).nextStartedActivity
        assertEquals(Intent.CATEGORY_HOME, sent.categories.single())
    }

    @Test
    fun theNoticeLeavesByItself() {
        placedNotice(FakePlace())
        compose.mainClock.advanceTimeBy(5_000)
        compose.onNodeWithText("Clock is on your home screen").assertDoesNotExist()
    }

    @Test
    fun aRefusedPinShowsHowToAddByHand() {
        val data = FakePlace().apply { answers = false }
        list(data)
        compose.onNodeWithContentDescription("Add Clock").performClick()
        compose.waitForIdle()
        compose.onNodeWithText("Add it by hand").assertExists()
        compose.onNodeWithText("1. Hold an empty spot on your home screen.").assertExists()
        compose.onNodeWithText("2. Tap Widgets.").assertExists()
        compose.onNodeWithText("3. Find Undistracted Me and drag Clock out.").assertExists()
        compose.onNodeWithText("Got it").performClick()
        compose.onNodeWithText("Add it by hand").assertDoesNotExist()
        compose.onNodeWithContentDescription("Adding").assertDoesNotExist()
    }

    @Test
    fun aLauncherThatCannotPinIsNotAsked() {
        val data = FakePlace().apply { supported = false }
        list(data)
        compose.onNodeWithContentDescription("Add Clock").performClick()
        compose.onNodeWithText("Add it by hand").assertExists()
        assertTrue(data.asked.isEmpty())
    }

    @Test
    fun searchAndChipSurviveARotation() {
        val restore = StateRestorationTester(compose)
        val data = FakePlace()
        restore.setContent(themed { WidgetPlaceRoute(data, null) { _, _ -> } })
        compose.onNode(hasText("Money") and isSelectable()).performClick()
        openSearch()
        search().performTextInput("stock")
        restore.emulateSavedInstanceStateRestore()
        compose.onNodeWithText("stock").assertExists()
        compose.onNode(hasText("Money") and isSelectable()).assertExists()
        compose.onNodeWithText("Stocks").assertExists()
        compose.onNodeWithContentDescription("Add Expenses").assertDoesNotExist()
    }

    private fun twoBesideEachOther() {
        list(FakePlace())
        val clock = compose.onNodeWithContentDescription("Add Clock").fetchSemanticsNode().boundsInRoot
        val date = compose.onNodeWithContentDescription("Add Date").fetchSemanticsNode().boundsInRoot
        assertEquals(clock.top, date.top, 1f)
        assertTrue(date.left > clock.right)
    }

    @Test
    @Config(qualifiers = "w320dp-h640dp-xhdpi")
    fun twoCardsFitAt320() = twoBesideEachOther()

    @Test
    fun twoCardsFitAt411() = twoBesideEachOther()

    @Test
    @Config(qualifiers = "w800dp-h600dp-xhdpi")
    fun theListAt800() {
        list(FakePlace())
        compose.onNodeWithContentDescription("Add Clock").assertExists()
    }

    @Test
    @Config(qualifiers = "w320dp-h640dp-xhdpi")
    fun largeTypeAt320() {
        val data = FakePlace(widget(1, "expense", "Home"), widget(2, "expense", "Work"))
        compose.setContent(
            themed {
                val density = LocalDensity.current.density
                CompositionLocalProvider(LocalDensity provides Density(density, 2f)) {
                    WidgetPlaceRoute(data, null) { _, _ -> }
                }
            },
        )
        settle()
        picture("widgetplace-320-font2", false)
        compose.onNode(hasTestTag(GRID_TAG)).performScrollToNode(hasContentDescription("Add Expenses"))
        settle()
        compose.onNodeWithContentDescription("Add Expenses").assertHeightIsAtLeast(48.dp)
        picture("widgetplace-320-font2-money", false)
    }

    // ---- the page ----

    private fun onPage(text: String) = compose.onNode(hasTestTag(PAGE_TAG)).performScrollToNode(hasText(text))

    @Test
    fun thePageHasItsSettingsBeforeTheWidgetIsPlaced() {
        page(FakePlace(), "tasks")
        compose.onNodeWithText("Add to home screen").assertExists()
        compose.onNodeWithText("See it small, medium or large").assertExists()
        compose.onNodeWithContentDescription("Large").performClick()
        onPage("rows of tasks null")
        compose.onNodeWithText("Which one").assertDoesNotExist()
        onPage("Open Tasks")
        compose.onNodeWithText("Open Tasks").performClick()
        assertEquals(1, nav.went.size)
        compose.onNodeWithText("To remove it, hold it on the home screen").assertDoesNotExist()
    }

    @Test
    fun aClockHasNoScreenToOpen() {
        page(FakePlace(), "clock")
        onPage("rows of clock null")
        compose.onNodeWithText("Open Clock").assertDoesNotExist()
    }

    @Test
    fun twoOfOneTypeCanBeTold() {
        page(FakePlace(widget(1, "expense", "Home"), widget(2, "expense", "Work")), "expense", 2)
        compose.onNodeWithText("Add another").assertExists()
        onPage("Which one")
        onPage("rows of expense 2")
        onPage("Expenses · Home")
        compose.onNodeWithText("Expenses · Home").performClick()
        onPage("rows of expense 1")
        onPage("To remove it, hold it on the home screen")
    }

    @Test
    fun twoThatLookTheSameGetNumbers() {
        page(FakePlace(widget(1, "clock"), widget(2, "clock")), "clock")
        onPage("Clock · 1")
        compose.onNodeWithText("Clock · 2").assertExists()
    }

    // ---- the whole place, with the app's own data ----

    private fun onHome(id: Int, receiver: Class<*>, type: String, local: String = "{}") {
        val context = testContext()
        val info = AppWidgetProviderInfo().apply { provider = ComponentName(context, receiver) }
        shadowOf(AppWidgetManager.getInstance(context)).addBoundWidget(id, info)
        runBlocking(Dispatchers.IO) {
            val profile = context.graph.profiles.current().id
            context.graph.appDb.bindings().put(BindingRow(id, type, profile, type, local))
        }
    }

    private fun app(dark: Boolean = false) = compose.setContent {
        UmTheme(Look.of(null), dark) { AppNav(listOf(ExpenseEntry, TasksEntry), Tab.Widgets) { emptyFlow() } }
    }

    private fun settle() = compose.waitUntil(60_000) {
        compose.onAllNodes(hasTestTag(PREVIEW_LOADING_TAG), useUnmergedTree = true).fetchSemanticsNodes().isEmpty()
    }

    private fun waitFor(text: String) = compose.waitUntil(60_000) {
        compose.onAllNodesWithText(text).fetchSemanticsNodes().isNotEmpty()
    }

    private fun picture(name: String, keep: Boolean) {
        // Only two pictures are kept in git. The others are for looking at, and only when recording.
        if (!keep && System.getProperty("roborazzi.test.record") != "true") return
        compose.onRoot().captureRoboImage(
            if (keep) "src/test/pictures/$name.png" else "../build/look/$name.png",
            RoborazziOptions(
                compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0.001f),
                // Past 300 KB at full size.
                recordOptions = RoborazziOptions.RecordOptions(resizeScale = if (!keep) 1.0 else if ("800" in name) 0.55 else 0.6),
            ),
        )
    }

    private fun three() {
        onHome(1, ClockReceiver::class.java, "clock")
        onHome(2, ExpenseReceiver::class.java, "expense")
        onHome(3, ExpenseReceiver::class.java, "expense")
    }

    private fun phone(name: String, dark: Boolean = false, keep: Boolean = false) {
        three()
        app(dark)
        waitFor("3 added")
        settle()
        picture(name, keep)
        compose.onNode(hasTestTag(GRID_TAG)).performScrollToNode(hasContentDescription("Add Expenses"))
        settle()
        picture("$name-money", false)
        compose.onNode(hasTestTag(GRID_TAG)).performScrollToNode(hasText("more on the way", substring = true))
        settle()
        picture("$name-end", false)
        compose.onNode(hasTestTag(GRID_TAG)).performScrollToIndex(0)
        // The placed one stands before the one of the list.
        compose.onAllNodesWithContentDescription("Clock")[0].performClick()
        waitFor("Add another")
        settle()
        picture("$name-page", false)
    }

    @Test
    fun picturesAt411() = phone("widgetplace-411", keep = true)

    @Test
    fun picturesAt411Dark() = phone("widgetplace-411-dark", dark = true)

    @Test
    @Config(qualifiers = "w320dp-h640dp-xhdpi")
    fun picturesAt320() = phone("widgetplace-320")

    @Test
    @Config(qualifiers = "w320dp-h640dp-xhdpi")
    fun picturesAt320Dark() = phone("widgetplace-320-dark", dark = true)

    private fun wide(name: String, dark: Boolean, keep: Boolean) {
        three()
        app(dark)
        waitFor("3 added")
        compose.onNodeWithText("Pick a widget to see its settings").assertExists()
        // A page with made up content, so that the picture is the same every day.
        compose.onNodeWithContentDescription("Expenses, 1").performClick()
        waitFor("Add another")
        settle()
        // The settings rows load after the face, and a lazy page builds them when they are near.
        compose.waitUntil(60_000) {
            runCatching { onPage("Currency") }.isSuccess
        }
        compose.onNode(hasTestTag(PAGE_TAG)).performScrollToIndex(0)
        settle()
        picture(name, keep)
        // A second widget takes the place of the first one beside the list.
        compose.onNodeWithContentDescription("Date").performClick()
        waitFor("Add to home screen")
        compose.onAllNodesWithText("Add another").assertCountEquals(0)
        settle()
        picture("$name-date", false)
    }

    @Test
    @Config(qualifiers = "w800dp-h600dp-xhdpi")
    fun picturesAt800() = wide("widgetplace-800", dark = false, keep = true)

    @Test
    @Config(qualifiers = "w800dp-h600dp-xhdpi")
    fun picturesAt800Dark() = wide("widgetplace-800-dark", dark = true, keep = false)

    @Test
    fun aWidgetTakenOffTheHomeScreenGoesAtTheNextResume() {
        three()
        app()
        waitFor("3 added")
        runBlocking(Dispatchers.IO) { testContext().graph.appDb.bindings().delete(3) }
        compose.activityRule.scenario.moveToState(androidx.lifecycle.Lifecycle.State.STARTED)
        compose.activityRule.scenario.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED)
        waitFor("2 added")
    }

    @Test
    fun aPressOnTheFaceOpensThePage() {
        app()
        waitFor("Widget place")
        settle()
        compose.onNodeWithContentDescription("Clock").performClick()
        waitFor("Add to home screen")
        compose.onNodeWithContentDescription("Back").performClick()
        waitFor("Widget place")
    }
}
