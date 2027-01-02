package me.undistracted.app

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.longClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import me.undistracted.app.quickaccess.BookmarksAct
import me.undistracted.app.quickaccess.BookmarksScreen
import me.undistracted.app.quickaccess.BookmarksState
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.model.bookmark.Bookmark
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private val SOME = listOf("GitHub", "Wikipedia", "Train times").mapIndexed { i, name ->
    Bookmark("https://${name.lowercase().replace(" ", "")}.example.com/", name, "letter", i.toLong())
}

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class BookmarksScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var state by mutableStateOf(BookmarksState(loading = false, all = SOME))
    private var dark by mutableStateOf(false)
    private val acts = mutableListOf<BookmarksAct>()

    @After
    fun close() = shadowOf(Looper.getMainLooper()).idle()

    private fun show() = compose.setContent {
        val look = if (dark) Look.of(null).copy(mode = "dark") else Look.of(null)
        UmTheme(look, dark) {
            Box(Modifier.background(UmTheme.colors.pageBg)) { BookmarksScreen(state, null) { acts += it } }
        }
    }

    // Only to look at, so it is written in every run and compared with nothing.
    private fun picture(name: String) = compose.onRoot().captureRoboImage(
        "../build/look/bookmarks-$name.png",
        RoborazziOptions(taskType = RoborazziTaskType.Record),
    )

    @Test
    fun aTapOpensAndTheOptionsAreOnHold() {
        show()
        compose.onNodeWithText("Wikipedia").performClick()
        assertEquals(BookmarksAct.Open(SOME[1].url), acts.last())
        compose.onNodeWithText("Wikipedia").performTouchInput { longClick() }
        compose.onNodeWithText("Delete").performClick()
        assertEquals(BookmarksAct.Delete(SOME[1].url), acts.last())
        // TalkBack has the same.
        val actions = compose.onNodeWithText("GitHub").fetchSemanticsNode().config[SemanticsActions.CustomActions]
        assertEquals(listOf("Edit", "Delete"), actions.map { it.label })
        compose.runOnUiThread { actions.first().action() }
        assertEquals(BookmarksAct.Edit(SOME[0].url), acts.last())
        compose.onNodeWithContentDescription("Add bookmark").performClick()
        assertEquals(BookmarksAct.Add, acts.last())
    }

    @Test
    fun emptyAndNearTheLimit() {
        show()
        state = BookmarksState(loading = false)
        compose.onNodeWithText("No bookmarks yet").assertExists()
        state = BookmarksState(loading = false, all = (1..18).map { Bookmark("https://example.com/$it", "Site $it", "letter", 0) })
        compose.onNodeWithText("18 of 20 kept. Past 20 the oldest goes.").assertExists()
    }

    @Test
    fun pictures() {
        show()
        picture("light")
        dark = true
        compose.waitForIdle()
        picture("dark")
    }
}
