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
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.unit.Density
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
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.subscriptions.SubscriptionsModel
import me.undistracted.app.subscriptions.SubscriptionsPage
import me.undistracted.app.subscriptions.SubscriptionsScreen
import me.undistracted.app.subscriptions.SubscriptionsState
import me.undistracted.data.store.Workspace
import me.undistracted.data.subscriptions.subscriptions
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.subscriptions.Subscription
import me.undistracted.sync.Paths
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private val TODAY = LocalDate.parse("2027-01-01")

private fun sub(
    id: String,
    name: String,
    amount: Double,
    start: String,
    currency: String = "USD",
    cycle: String = "monthly",
    paused: Boolean = false,
) = Subscription(id, null, name, amount, currency, cycle, start, paused, JsonObject(emptyMap()))

private val SOME = listOf(
    sub("a", "Netflix", 15.49, "2027-01-02"),
    sub("b", "Cloud storage", 2.99, "2027-01-13"),
    sub("c", "Domain name", 14.0, "2027-06-01", cycle = "yearly"),
    sub("d", "Gym", 3000.0, "2026-12-20", "NPR"),
    sub("e", "Music", 9.99, "2027-01-01"),
    sub("f", "Old magazine", 4.0, "2027-01-03", paused = true),
)

private val FULL = SubscriptionsState(loading = false, all = SOME, today = TODAY)

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class SubscriptionsScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var state by mutableStateOf(FULL)
    private val store = ViewModelStore()
    private val context = testContext()

    @After
    fun close() {
        store.clear()
        shadowOf(Looper.getMainLooper()).idle()
    }

    private fun show(first: SubscriptionsState) {
        state = first
        compose.setContent { UmTheme(Look.of(null), false) { Ground { SubscriptionsScreen(state) {} } } }
    }

    @Composable
    private fun Ground(content: @Composable () -> Unit) {
        Box(Modifier.background(me.undistracted.design.UmTheme.colors.pageBg)) { content() }
    }

    private fun button(text: String) = compose.onNode(hasText(text) and hasClickAction())

    private fun waitFor(matcher: SemanticsMatcher) =
        compose.waitUntil(10_000) { compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }

    private fun waitUntilGone(matcher: SemanticsMatcher) =
        compose.waitUntil(10_000) { compose.onAllNodes(matcher).fetchSemanticsNodes().isEmpty() }

    private fun workspace(): Workspace = runBlocking {
        val profiles = context.graph.profiles
        profiles.workspace(profiles.current().id)
    }

    private fun saved() = runBlocking { workspace().subscriptions.now() }

    private fun page() {
        val factory = viewModelFactory {
            initializer { SubscriptionsModel(SavedStateHandle(), workspace(), context.graph.now, ZoneId::systemDefault) }
        }
        val model = ViewModelProvider(store, factory)[SubscriptionsModel::class.java]
        compose.setContent { UmTheme(Look.of(null), false) { Ground { SubscriptionsPage(model) {} } } }
        waitFor(hasContentDescription("Add subscription"))
    }

    @Test
    fun oneSumPerCurrencyAndFiveRows() {
        show(FULL)
        compose.onNodeWithText("USD a month").assertExists()
        compose.onNodeWithText("NPR a month").assertExists()
        compose.onNodeWithText("Tomorrow · Sat, 2 Jan").assertExists()
        button("Show all 6").assertExists()
        compose.onNodeWithText("Old magazine").assertDoesNotExist()
        state = FULL.copy(showAll = true)
        compose.onNodeWithText("Old magazine").assertExists()

        state = FULL.copy(query = "zzz")
        compose.onNodeWithText("No matching subscriptions").assertExists()
        state = SubscriptionsState(loading = false, today = TODAY)
        compose.onNodeWithText("No subscriptions").assertExists()
        state = SubscriptionsState(loading = false, all = SOME.map { it.copy(paused = true) }, today = TODAY)
        compose.onNodeWithText("Everything is paused, so there is nothing to pay").assertExists()
    }

    @Test
    fun everyControlHasAName() {
        show(FULL)
        for (node in compose.onAllNodes(hasClickAction()).fetchSemanticsNodes()) {
            val config = node.config
            val name = config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
                config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }
            assertTrue("a control with no name: $config", name.any { it.isNotBlank() })
        }
    }

    @Test
    fun addEditPauseRemoveAndUndo() {
        page()
        compose.onNodeWithContentDescription("Add subscription").performClick()
        waitFor(hasContentDescription("Name"))
        button("Netflix").performScrollTo().performClick()
        button("Next: Cost").performClick()
        waitFor(hasContentDescription("Price"))
        compose.onNodeWithContentDescription("Price").performTextInput("15,49")
        compose.onNode(hasText("Add subscription") and hasClickAction() and hasAnyAncestor(isDialog())).performClick()
        waitUntilGone(hasContentDescription("Price"))
        val made = saved().single()
        assertEquals("netflix" to "Netflix", made.presetId to made.name)
        assertEquals(15.49, made.amount, 0.0)
        assertEquals("USD" to "monthly", made.currency to made.cycle)

        // A field another app wrote stays, and so does the anchor when the date is not touched.
        runBlocking {
            workspace().edits.edit {
                val path = "sb/" + Paths.encode(made.id)
                val stored = get(path) as JsonObject
                put(path, JsonObject(stored + ("startDate" to JsonPrimitive("2026-01-31")) + ("futureField" to JsonPrimitive(1))))
            }
        }
        waitFor(hasText("Netflix") and hasClickAction())
        compose.onNode(hasText("Netflix") and hasClickAction()).performClick()
        waitFor(hasText("Save changes"))
        compose.onNodeWithContentDescription("Price").performScrollTo().performTextReplacement("20")
        button("Save changes").performClick()
        waitUntilGone(hasContentDescription("Price"))
        val edited = saved().single()
        assertEquals(20.0, edited.amount, 0.0)
        assertEquals("2026-01-31", edited.startDate)
        assertEquals(JsonPrimitive(1), edited.json["futureField"])

        compose.onNodeWithContentDescription("Options for Netflix").performClick()
        compose.onNodeWithText("Pause").performClick()
        waitFor(hasText("Everything is paused, so there is nothing to pay"))
        assertTrue(saved().single().paused)

        compose.onNodeWithContentDescription("Options for Netflix").performClick()
        compose.onNodeWithText("Remove").performClick()
        waitFor(hasText("Removed Netflix."))
        assertTrue(saved().isEmpty())
        button("Undo").performClick()
        waitFor(hasText("Netflix"))
        assertEquals(made.id, saved().single().id)
    }

    /** Only to look at: light, dark, empty, font 2.0 and 700 dp wide. */
    @Test
    @Config(qualifiers = "w2400dp-h900dp-xhdpi")
    fun picture() {
        compose.setContent {
            val density = LocalDensity.current.density
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Frame(FULL, dark = false)
                Frame(FULL, dark = true)
                Frame(SubscriptionsState(loading = false, today = TODAY), dark = false)
                CompositionLocalProvider(LocalDensity provides Density(density, 2f)) { Frame(FULL, dark = false) }
                Frame(FULL.copy(showAll = true), dark = false, width = 700)
            }
        }
        compose.mainClock.advanceTimeBy(1_000)
        compose.onRoot().captureRoboImage(
            "../build/look/subscriptions-screen.png",
            RoborazziOptions(taskType = RoborazziTaskType.Record, recordOptions = RoborazziOptions.RecordOptions(resizeScale = 0.5)),
        )
    }

    @Composable
    private fun Frame(shown: SubscriptionsState, dark: Boolean, width: Int = 411) {
        UmTheme(Look.of(null), dark) {
            Box(Modifier.width(width.dp).height(891.dp)) { Ground { SubscriptionsScreen(shown) {} } }
        }
    }
}
