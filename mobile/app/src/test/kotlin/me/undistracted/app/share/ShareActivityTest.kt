package me.undistracted.app.share

import android.content.Intent
import android.os.Looper
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import me.undistracted.app.graph
import me.undistracted.data.pocket.pocket
import me.undistracted.design.testing.testContext
import me.undistracted.model.pocket.MAX_TEXT_LENGTH
import me.undistracted.model.pocket.PocketFolder
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class ShareActivityTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private fun send(text: String) = Intent(testContext(), ShareActivity::class.java)
        .setAction(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)

    private fun open(intent: Intent): ActivityController<ShareActivity> =
        Robolectric.buildActivity(ShareActivity::class.java, intent).setup()

    private fun pocket() = runBlocking {
        val profiles = testContext().graph.profiles
        profiles.workspace(profiles.current().id).pocket
    }

    private fun stored() = runBlocking { pocket().liveNow() }

    private fun waitFor(text: String) = compose.waitUntil(10_000) {
        shadowOf(Looper.getMainLooper()).idle()
        compose.onAllNodes(hasText(text)).fetchSemanticsNodes().isNotEmpty()
    }

    private fun waitFinished(controller: ActivityController<ShareActivity>) = compose.waitUntil(10_000) {
        shadowOf(Looper.getMainLooper()).idle()
        controller.get().isFinishing
    }

    @Test
    fun theAppIsOfferedForSharedAndSelectedText() {
        val packages = testContext().packageManager
        for (action in listOf(Intent.ACTION_SEND, Intent.ACTION_PROCESS_TEXT)) {
            val intent = Intent(action).setType("text/plain").setPackage(testContext().packageName)
            assertNotNull(action, intent.resolveActivity(packages))
        }
    }

    @Test
    fun sharedTextWithALinkInsideIsSavedAsTextThatKnowsItsPage() {
        open(send("Read this later: https://example.com/a?utm_source=x"))
        waitFor("Saved to Pocket.")
        val item = stored().single()
        assertEquals("sentence", item.kind)
        assertEquals("https://example.com/a" to "example.com", item.sourceUrl to item.host)
    }

    @Test
    fun anIntentAddressStaysTextAndCodeStaysCode() {
        open(send("intent://scan/#Intent;scheme=zxing;end"))
        waitFor("Saved to Pocket.")
        assertTrue(stored().single().kind != "link")
        assertEquals("", stored().single().sourceUrl)

        val code = "function go() {\n    return 1;\n}"
        open(send(code))
        compose.waitUntil(10_000) {
            shadowOf(Looper.getMainLooper()).idle()
            stored().size == 2
        }
        assertEquals(code, stored().single { it.kind == "code" }.text)
    }

    @Test
    fun selectedTextIsSavedAndAVeryLongOneIsCut() {
        val intent = Intent(testContext(), ShareActivity::class.java).setAction(Intent.ACTION_PROCESS_TEXT)
            .setType("text/plain").putExtra(Intent.EXTRA_PROCESS_TEXT, "a".repeat(MAX_TEXT_LENGTH + 100))
        open(intent)
        waitFor("Saved. Trimmed to 20,000 characters.")
        assertEquals(MAX_TEXT_LENGTH, stored().single().text.length)
    }

    @Test
    fun anEmptyShareSavesNothingAndCloses() {
        assertTrue(open(send("   \n ")).get().isFinishing)
        assertTrue(open(Intent(testContext(), ShareActivity::class.java).setAction(Intent.ACTION_SEND)).get().isFinishing)
        assertTrue(stored().isEmpty())
    }

    @Test
    fun rotationSavesOnceAndTheCardCanBeTakenBack() {
        val controller = open(send("Only once."))
        waitFor("Saved to Pocket.")
        controller.recreate()
        waitFor("Saved to Pocket.")
        assertEquals(1, stored().size)
        compose.onNodeWithText("Undo").performClick()
        waitFinished(controller)
        assertTrue(stored().isEmpty())
    }

    @Test
    fun aFolderIsPickedOnTheCard() {
        runBlocking {
            pocket().saveFolder(PocketFolder("f1", "Reading", "blue", 0, 1, 1, null, JsonObject(emptyMap())))
        }
        open(send("For the evening."))
        waitFor("Reading")
        compose.onNodeWithText("Reading").performClick()
        compose.waitUntil(10_000) {
            shadowOf(Looper.getMainLooper()).idle()
            stored().single().folderIds == listOf("f1")
        }
        assertEquals("Reading", runBlocking { pocket().folders.first() }.single().name)
    }

    @Test
    fun theCardLeavesByItself() {
        val controller = open(send("Gone in a moment."))
        waitFor("Saved to Pocket.")
        compose.mainClock.advanceTimeBy(3_100)
        waitFinished(controller)
    }
}
