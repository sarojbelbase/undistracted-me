package me.undistracted.app

import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.flow.emptyFlow
import me.undistracted.app.settings.accounts.AccountsEntry
import me.undistracted.design.Look
import me.undistracted.design.Shots
import me.undistracted.design.UmTheme
import me.undistracted.widgets.core.PREVIEW_LOADING_TAG
import java.time.Instant
import java.util.TimeZone
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** The four places at phone and tablet width, light and dark, to look at: nothing is compared. */
@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36])
class ShellPicturesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private fun picture(name: String) = compose.onRoot().captureRoboImage(
        "${Shots.LOOK}/$name.png",
        RoborazziOptions(taskType = RoborazziTaskType.Record),
    )

    // The Widget place reads the home screen and draws its faces off the main thread.
    private fun theFacesAreThere() = compose.waitUntil(20_000) {
        compose.onAllNodes(hasText("None on your home screen yet")).fetchSemanticsNodes().isNotEmpty() &&
            compose.onAllNodes(hasTestTag(PREVIEW_LOADING_TAG), useUnmergedTree = true).fetchSemanticsNodes().isEmpty()
    }

    // The clocks in the faces read the phone's clock, which the pictures need to stand still.
    @Before
    fun stopTheClock() {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"))
        SystemClock.setCurrentTimeMillis(Instant.parse("2027-01-01T04:58:00Z").toEpochMilli())
    }

    @After
    fun restore() = TimeZone.setDefault(zone)

    private val zone = TimeZone.getDefault()

    // Each place is made fresh, so no press mark is left in the picture.
    private fun tour(width: Int, dark: Boolean) {
        val mode = if (dark) "dark" else "light"
        var shown by mutableStateOf(Tab.Today)
        compose.setContent {
            UmTheme(Look.of(null), dark) { key(shown) { AppNav(listOf(AccountsEntry), shown) { emptyFlow() } } }
        }
        Tab.entries.forEach {
            shown = it
            compose.waitForIdle()
            if (it == Tab.Widgets) theFacesAreThere()
            picture("shell-${it.name.lowercase()}-$width-$mode")
        }
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xhdpi")
    fun phoneLight() = tour(411, false)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xhdpi")
    fun phoneDark() = tour(411, true)

    @Test
    @Config(qualifiers = "w840dp-h600dp-xhdpi")
    fun wideLight() = tour(840, false)

    @Test
    @Config(qualifiers = "w840dp-h600dp-xhdpi")
    fun wideDark() = tour(840, true)

    @Test
    @Config(qualifiers = "w840dp-h600dp-xhdpi")
    fun wideListAndDetail() {
        compose.setContent {
            UmTheme(Look.of(null), false) { AppNav(listOf(FakeEntry)) { emptyFlow() } }
        }
        compose.onNode(hasText("Records") and isSelectable()).performClick()
        compose.onNodeWithText("Expenses").performClick()
        picture("shell-two-pane-840-light")
    }
}
