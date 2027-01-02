package me.undistracted.app

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.ZoneId
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import me.undistracted.app.countdown.CountRow
import me.undistracted.app.countdown.CountdownModel
import me.undistracted.app.countdown.CountdownPage
import me.undistracted.app.countdown.CountdownScreen
import me.undistracted.app.countdown.CountdownState
import me.undistracted.data.countdown.countdowns
import me.undistracted.data.countdown.saveCountdown
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.countdown.Countdown
import me.undistracted.widgets.countdown.CountData
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private fun row(id: String, title: String, big: String, unit: String, date: String, over: Boolean = false) =
    CountRow(Countdown(id, title, "2027-06-01", "", "none", "countdown", JsonObject(emptyMap())), CountData(title, big, unit, date), over)

private val SOME = listOf(
    row("a", "Summer trip", "12", "days until", "Jun 12"),
    row("b", "New flat", "3", "months until", "Apr 2"),
    row("c", "Exam", "Over", "", "Dec 1, 2026", over = true),
)

private val FULL = CountdownState(loading = false, rows = SOME, hero = SOME.first().face, pinned = "custom:a")

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class CountdownScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val store = ViewModelStore()
    private val context = testContext()

    @After
    fun close() {
        store.clear()
        shadowOf(Looper.getMainLooper()).idle()
    }

    @Composable
    private fun Ground(content: @Composable () -> Unit) {
        Box(Modifier.background(UmTheme.colors.pageBg)) { content() }
    }

    private fun button(text: String) = compose.onNode(hasText(text) and hasClickAction())

    private fun waitFor(matcher: SemanticsMatcher) =
        compose.waitUntil(10_000) { compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }

    private fun workspace(): Workspace = runBlocking {
        val profiles = context.graph.profiles
        profiles.workspace(profiles.current().id)
    }

    private fun saved() = runBlocking { workspace().countdowns.now() }

    @Test
    fun everyControlHasAName() {
        compose.setContent { UmTheme(Look.of(null), false) { Ground { CountdownScreen(FULL) {} } } }
        compose.onNodeWithText("On your widget").assertExists()
        for (node in compose.onAllNodes(hasClickAction()).fetchSemanticsNodes()) {
            val config = node.config
            val name = config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
                config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }
            assertTrue("a control with no name: $config", name.any { it.isNotBlank() })
        }
    }

    @Test
    fun addPinRemoveAndUndo() {
        val factory = viewModelFactory {
            initializer { CountdownModel(SavedStateHandle(), workspace(), null, context.graph.now, ZoneId::systemDefault) }
        }
        val model = ViewModelProvider(store, factory)[CountdownModel::class.java]
        compose.setContent { UmTheme(Look.of(null), false) { Ground { CountdownPage(model) {} } } }
        waitFor(hasText("Add a countdown"))

        compose.onNodeWithContentDescription("New countdown").performClick()
        waitFor(hasContentDescription("Name"))
        compose.onNodeWithContentDescription("Name").performTextInput("Summer trip")
        compose.waitForIdle()
        runBlocking {
            workspace().saveCountdown(Countdown("cd_1", "Moving day", "2099-05-01", "", "none", "countdown", JsonObject(emptyMap())))
        }
        compose.activityRule.scenario.onActivity { it.onBackPressedDispatcher.onBackPressed() }
        waitFor(hasText("Moving day"))

        val moving = compose.onAllNodes(hasText("Moving day") and hasClickAction())
        moving[moving.fetchSemanticsNodes().size - 1].performTouchInput { longClick() }
        compose.onNodeWithText("Show on widget").performClick()
        compose.waitUntil(10_000) {
            shadowOf(Looper.getMainLooper()).idle()
            runBlocking { workspace().countdowns.pin("countdown").first() } != null
        }

        moving[moving.fetchSemanticsNodes().size - 1].performTouchInput { longClick() }
        compose.onNodeWithText("Delete").performClick()
        waitFor(hasText("Removed Moving day."))
        assertTrue(saved().isEmpty())
        button("Undo").performClick()
        waitFor(hasText("Moving day"))
        assertEquals("cd_1", saved().single().id)
    }

    /** Only to look at: light, dark, empty and 700 dp wide. */
    @Test
    @Config(qualifiers = "w2000dp-h900dp-xhdpi")
    fun picture() {
        compose.setContent {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Frame(FULL, dark = false)
                Frame(FULL, dark = true)
                Frame(CountdownState(loading = false, hero = CountData(empty = true)), dark = false)
                Frame(FULL, dark = false, width = 700)
            }
        }
        compose.mainClock.advanceTimeBy(1_000)
        compose.onRoot().captureRoboImage(
            "../build/look/countdown-screen.png",
            RoborazziOptions(taskType = RoborazziTaskType.Record, recordOptions = RoborazziOptions.RecordOptions(resizeScale = 0.5)),
        )
    }

    @Composable
    private fun Frame(shown: CountdownState, dark: Boolean, width: Int = 411) {
        UmTheme(Look.of(null), dark) {
            Box(Modifier.width(width.dp).height(891.dp)) { Ground { CountdownScreen(shown) {} } }
        }
    }
}
