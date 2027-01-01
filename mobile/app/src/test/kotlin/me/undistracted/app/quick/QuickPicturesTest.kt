package me.undistracted.app.quick

import android.widget.ImageView
import android.widget.LinearLayout
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureScreenRoboImage
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.design.Shots
import me.undistracted.design.testing.testContext
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.annotation.Config

/** The dialog over the screen and the shortcut icons, in `src/test/pictures`. */
@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class QuickPicturesTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private val real = DialogHostActivity.features

    @Before
    fun fake() {
        DialogHostActivity.features = { listOf(FakeDialog) }
    }

    @After
    fun back() {
        DialogHostActivity.features = real
    }

    private fun dialog(mode: String) {
        val graph = testContext().graph
        // The copy for the first frame, and the setting it is a copy of.
        graph.look.save(JsonObject(mapOf("mode" to JsonPrimitive(mode))))
        runBlocking { graph.profiles.workspace(graph.profiles.current().id).settings.setApp("mode", JsonPrimitive(mode)) }
        val intent = QuickAdd.dialog(testContext(), "fake")
        Robolectric.buildActivity(DialogHostActivity::class.java, intent).setup()
        compose.waitUntil(10_000) { compose.onAllNodes(hasText("Add expense")).fetchSemanticsNodes().isNotEmpty() }
        compose.waitForIdle()
        captureScreenRoboImage(
            "src/test/pictures/quick-dialog-$mode.png",
            RoborazziOptions(compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f)),
        )
    }

    @Test
    fun light() = dialog("light")

    @Test
    fun dark() = dialog("dark")

    @Test
    fun shortcutIcons() {
        val icons = listOf(
            "expense" to R.drawable.sc_expense,
            "note" to R.drawable.sc_note,
            "task" to R.drawable.sc_task,
            "timer" to R.drawable.sc_timer,
        )
        Shots.views(
            "quick-shortcut-icons",
            icons.map { (name, icon) ->
                name to { context ->
                    ImageView(context).apply {
                        setImageDrawable(context.getDrawable(icon))
                        val side = (48 * resources.displayMetrics.density).toInt()
                        layoutParams = LinearLayout.LayoutParams(side, side)
                    }
                }
            },
        )
    }
}
