package me.undistracted.app

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.settings.appearance.AppearanceEntry
import me.undistracted.app.settings.general.GeneralEntry
import me.undistracted.app.settings.general.GeneralRoute
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class GeneralTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val graph = testContext().graph

    private fun regs() = runBlocking {
        graph.profiles.workspace(graph.profiles.current().id).regs.tableNow("s/").mapValues { it.value.value }
    }

    private fun open() {
        compose.setContent { UmTheme(Look.of(null), false) { GeneralRoute {} } }
        compose.waitUntil(10_000) {
            compose.onAllNodes(hasContentDescription("Calendar")).fetchSemanticsNodes().isNotEmpty()
        }
    }

    private fun tap(words: String) = compose.onNodeWithText(words).performScrollTo().performClick()

    private fun wrote(path: String, value: JsonPrimitive) = compose.waitUntil(10_000) { regs()[path] == value }

    @Test
    fun eachRowWritesItsRegister() {
        open()
        // What is there already is not written.
        tap("English (AD)")
        tap("24-hour")
        compose.waitForIdle()
        assertTrue(regs().isEmpty())

        tap("Nepali (BS)")
        wrote("s/dateFormat", JsonPrimitive("bikramSambat"))
        tap("12-hour")
        wrote("s/clockFormat", JsonPrimitive("12h"))
        compose.onNode(hasContentDescription("Dates in names") and isToggleable()).performScrollTo().performClick()
        wrote("s/titleDates", JsonPrimitive(false))
        assertEquals(3, regs().size)
    }

    @Test
    fun theStartPlaceStaysOnThePhone() {
        open()
        tap("Widget place")
        assertEquals(Tab.Widgets.name, graph.look.start())
        assertTrue(regs().isEmpty())
    }

    @Test
    fun bothPagesAreInSettings() {
        assertEquals(listOf(Place.Settings, Place.Settings), listOf(AppearanceEntry.place, GeneralEntry.place))
        val order = FeatureRegistry.all.filter { it.place == Place.Settings }.map { it.id }
        assertEquals(listOf("appearance", "general"), order.take(2))
    }
}
