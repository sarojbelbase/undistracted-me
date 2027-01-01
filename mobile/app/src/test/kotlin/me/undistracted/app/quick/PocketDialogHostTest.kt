package me.undistracted.app.quick

import android.os.Looper
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.runBlocking
import me.undistracted.app.graph
import me.undistracted.data.pocket.pocket
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class PocketDialogHostTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    @Test
    fun somethingIsSavedOverTheHomeScreenAndTheTextSurvivesRotation() {
        val intent = QuickAdd.dialog(testContext(), "pocket")
        val controller = Robolectric.buildActivity(DialogHostActivity::class.java, intent).setup()
        val name = "Text or link"
        compose.waitUntil(10_000) { compose.onAllNodes(hasContentDescription(name)).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithContentDescription(name).performTextInput("Buy stamps")
        controller.recreate()
        compose.waitUntil(10_000) { compose.onAllNodes(hasText("Buy stamps")).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Save").performClick()
        // The save comes back from another thread, and an empty rule does not run the main looper for it.
        compose.waitUntil(10_000) {
            shadowOf(Looper.getMainLooper()).idle()
            controller.get().isFinishing
        }
        val saved = runBlocking {
            val profiles = testContext().graph.profiles
            profiles.workspace(profiles.current().id).pocket.liveNow()
        }
        assertEquals("Buy stamps", saved.single().text)
    }
}
