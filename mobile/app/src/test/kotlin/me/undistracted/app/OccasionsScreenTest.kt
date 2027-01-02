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
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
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
import me.undistracted.app.occasions.DayItem
import me.undistracted.app.occasions.OccasionsModel
import me.undistracted.app.occasions.OccasionsPage
import me.undistracted.app.occasions.OccasionsScreen
import me.undistracted.app.occasions.OccasionsState
import me.undistracted.data.countdown.countdowns
import me.undistracted.data.occasions.occasions
import me.undistracted.data.store.Workspace
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import me.undistracted.model.occasions.Occasion
import me.undistracted.widgets.occasions.DayRow
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private fun item(id: String, name: String, title: String, what: String, days: Long, due: String, color: String, own: Boolean = true) =
    DayItem(
        Occasion(id, name, "birthday", 1, 4, if (own) "manual" else "google", JsonObject(emptyMap())),
        DayRow(id, name, title, what, days, due, color, name.take(1), own),
        counted = false,
    )

private val FULL = OccasionsState(
    loading = false,
    days = listOf(
        item("a", "Asha", "Asha's birthday", "Birthday · Jan 1", 0, "Today", "#c0392b"),
        item("b", "Grandparents", "Grandparents' anniversary", "Anniversary · Jan 20", 19, "in 3 weeks", "#1a6aa0"),
        item("c", "Sam", "Sam's birthday", "Birthday · Mar 9", 67, "in 2 months", "#5b3db8", own = false),
    ),
)

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class OccasionsScreenTest {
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

    private fun waitFor(matcher: SemanticsMatcher) =
        compose.waitUntil(10_000) { compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty() }

    private fun workspace(): Workspace = runBlocking {
        val profiles = context.graph.profiles
        profiles.workspace(profiles.current().id)
    }

    private fun saved() = runBlocking { workspace().occasions.now() }

    private fun row(title: String) = compose.onNode(hasText(title) and hasClickAction())

    @Test
    fun addCountDownRemoveAndUndo() {
        val factory = viewModelFactory { initializer { OccasionsModel(workspace(), context.graph.now, ZoneId::systemDefault) } }
        val model = ViewModelProvider(store, factory)[OccasionsModel::class.java]
        compose.setContent { UmTheme(Look.of(null), false) { Ground { OccasionsPage(model) {} } } }
        waitFor(hasText("Add a birthday"))

        compose.onNodeWithContentDescription("Add a special day").performClick()
        waitFor(hasContentDescription("Whose birthday"))
        compose.onNodeWithContentDescription("Whose birthday").performTextInput("Asha")
        compose.onNode(hasText("Add special day") and hasClickAction() and hasAnyAncestor(isDialog())).performClick()
        waitFor(hasText("Asha's birthday"))
        val made = saved().single()
        assertEquals("Asha" to "manual", made.name to made.source)
        assertTrue(made.id.startsWith("manual_"))

        row("Asha's birthday").performTouchInput { longClick() }
        compose.onNodeWithText("Count down to this").performClick()
        compose.waitUntil(10_000) {
            shadowOf(Looper.getMainLooper()).idle()
            runBlocking { workspace().countdowns.pin("countdown").first() } != null
        }

        row("Asha's birthday").performTouchInput { longClick() }
        compose.onNodeWithText("Remove").performClick()
        waitFor(hasText("Removed Asha"))
        assertTrue(saved().isEmpty())
        compose.onNode(hasText("Undo") and hasClickAction()).performClick()
        waitFor(hasText("Asha's birthday"))
        assertEquals(made.id, saved().single().id)
    }

    /** Only to look at: light, dark, empty and 700 dp wide. */
    @Test
    @Config(qualifiers = "w2000dp-h900dp-xhdpi")
    fun picture() {
        compose.setContent {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Frame(FULL, dark = false)
                Frame(FULL, dark = true)
                Frame(OccasionsState(loading = false), dark = false)
                Frame(FULL, dark = false, width = 700)
            }
        }
        compose.mainClock.advanceTimeBy(1_000)
        compose.onRoot().captureRoboImage(
            "../build/look/occasions-screen.png",
            RoborazziOptions(taskType = RoborazziTaskType.Record, recordOptions = RoborazziOptions.RecordOptions(resizeScale = 0.5)),
        )
    }

    @Composable
    private fun Frame(shown: OccasionsState, dark: Boolean, width: Int = 411) {
        UmTheme(Look.of(null), dark) {
            Box(Modifier.width(width.dp).height(891.dp)) { Ground { OccasionsScreen(shown) {} } }
        }
    }
}
