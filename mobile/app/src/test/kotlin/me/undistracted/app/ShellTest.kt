package me.undistracted.app

import androidx.compose.runtime.mutableStateOf
import android.os.StrictMode
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.serialization.Serializable
import me.undistracted.design.Look
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.design.ui.UmButton
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@Serializable
internal data object FakeListKey : NavKey

/** A feature with a screen that counts, to see what is kept. */
internal object FakeEntry : FeatureEntry {
    override val id = "fake"
    override val title = R.string.expense_title
    override val icon = UmIcons.WalletFill
    override val place = Place.Records
    override val start: NavKey = FakeListKey

    override fun EntryProviderScope<NavKey>.screens(nav: Nav) {
        entry<FakeListKey> { Counter() }
    }

    @Composable
    private fun Counter() {
        var count by rememberSaveable { mutableIntStateOf(0) }
        UmButton("Count $count", { count++ })
    }
}

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class ShellTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private fun tab(name: String) = compose.onNode(hasText(name) and isSelectable())

    private fun shell(): @Composable () -> Unit = {
        UmTheme(Look.of(null), false) { AppNav(listOf(FakeEntry)) { emptyFlow() } }
    }

    // The bar says "Today" too: the title is the one that is a heading.
    private fun assertOnToday() {
        compose.onNode(hasText("Today") and isHeading()).assertExists()
    }

    private fun back() {
        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
    }

    @Test
    fun aWidgetOpensAFeatureAndBackGoesToItsList() {
        compose.setContent { UmTheme(Look.of(null), false) { AppNav(listOf(FakeEntry), opened = "fake") { emptyFlow() } } }
        compose.onNodeWithText("Count 0").assertExists()
        back()
        compose.onNodeWithText("Expenses").assertExists()
    }

    @Test
    fun aScreenAskedForAgainKeepsWhatIsOnItAndAnotherPlaceGoesThere() {
        var asked by mutableStateOf<Asked?>(null)
        compose.setContent {
            UmTheme(Look.of(null), false) { AppNav(listOf(FakeEntry), asked = asked) { emptyFlow() } }
        }
        assertOnToday()
        asked = Asked("fake", null, null)
        compose.onNodeWithText("Count 0").performClick()
        asked = Asked("fake", null, null)
        compose.onNodeWithText("Count 1").assertExists()
        tab("Today").performClick()
        asked = Asked("fake", null, null)
        compose.onNodeWithText("Count 1").assertExists()
        asked = Asked("nothing there", null, null)
        compose.onNodeWithText("Count 1").assertExists()
    }

    @Test
    fun theFourPlacesOpen() {
        compose.setContent(shell())
        assertOnToday()
        tab("Records").performClick()
        compose.onNodeWithText("Expenses").assertExists()
        tab("Widgets").performClick()
        compose.onNodeWithText("All").assertExists()
        tab("Settings").performClick()
        compose.onNodeWithText("No settings here yet").assertExists()
    }

    @Test
    fun aChangeOfPlaceIsThereInTheNextFrame() {
        compose.setContent(shell())
        compose.mainClock.autoAdvance = false
        val today = compose.onAllNodes(hasText("Today") and isHeading())
        fun frames(until: () -> Boolean): Int {
            var n = 0
            while (!until() && n < 60) {
                compose.mainClock.advanceTimeByFrame()
                n++
            }
            return n
        }
        tab("Records").performClick()
        val shownAt = frames { compose.onAllNodes(hasText("Expenses")).fetchSemanticsNodes().isNotEmpty() }
        val goneAt = shownAt + frames { today.fetchSemanticsNodes().isEmpty() }
        tab("Today").performClick()
        val back = frames { compose.onAllNodes(hasText("Expenses")).fetchSemanticsNodes().isEmpty() }
        assertTrue("$shownAt $goneAt $back", shownAt <= 1 && goneAt <= 1 && back <= 1)
    }

    @Test
    fun backGoesToTodayThenLeaves() {
        compose.setContent(shell())
        tab("Records").performClick()
        compose.onNodeWithText("Expenses").performClick()
        compose.onNodeWithText("Count 0").assertExists()
        back()
        compose.onNodeWithText("Expenses").assertExists()
        back()
        assertOnToday()
        assertFalse(compose.activity.isFinishing)
        back()
        assertTrue(compose.activity.isFinishing)
    }

    @Test
    fun eachPlaceKeepsItsState() {
        compose.setContent(shell())
        tab("Records").performClick()
        compose.onNodeWithText("Expenses").performClick()
        compose.onNodeWithText("Count 0").performClick()
        tab("Settings").performClick()
        tab("Records").performClick()
        compose.onNodeWithText("Count 1").assertExists()
        // A second tap goes to the start of the place.
        tab("Records").performClick()
        compose.onNodeWithText("Expenses").assertExists()
    }

    @Test
    fun stateSurvivesProcessDeath() {
        val restore = StateRestorationTester(compose)
        restore.setContent(shell())
        tab("Records").performClick()
        compose.onNodeWithText("Expenses").performClick()
        compose.onNodeWithText("Count 0").performClick()
        restore.emulateSavedInstanceStateRestore()
        compose.onNodeWithText("Count 1").assertExists()
    }

    @Test
    @Config(qualifiers = "w840dp-h600dp-xhdpi")
    fun wideShowsTheListBesideWhatItOpened() {
        compose.setContent(shell())
        tab("Records").performClick()
        compose.onNodeWithText("Pick one from the list").assertExists()
        compose.onNodeWithText("Expenses").performClick()
        compose.onNodeWithText("Expenses").assertIsSelected()
        compose.onNodeWithText("Count 0").assertExists()
        back()
        compose.onNodeWithText("Pick one from the list").assertExists()
    }

    @Test
    @Config(qualifiers = "w840dp-h600dp-xhdpi")
    fun wideWithAnEmptyListAsksForNothing() {
        compose.setContent(shell())
        tab("Settings").performClick()
        compose.onNodeWithText("Pick one from the list").assertDoesNotExist()
    }

    @Test
    fun startingReadsNothingButTheLook() {
        val old = StrictMode.getThreadPolicy()
        StrictMode.setThreadPolicy(StrictMode.ThreadPolicy.Builder().detectDiskReads().detectDiskWrites().penaltyDeath().build())
        try {
            ActivityScenario.launch(MainActivity::class.java).use { compose.waitForIdle() }
        } finally {
            StrictMode.setThreadPolicy(old)
        }
        // Robolectric does not see every file access, so look for what opening would have made.
        assertFalse(testContext().getDatabasePath("app.db").exists())
        assertFalse(testContext().noBackupFilesDir.resolve("device_id").exists())
    }

    @Test
    fun theGraphMakesOneOfEach() {
        val graph = testContext().graph
        assertTrue(graph.api === graph.api)
        assertEquals(graph.features.size, graph.features.map { it.id }.toSet().size)
    }
}
