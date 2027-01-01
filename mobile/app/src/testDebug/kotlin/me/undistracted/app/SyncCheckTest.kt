package me.undistracted.app

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import java.io.File
import me.undistracted.app.settings.accounts.GoogleSignIn
import me.undistracted.app.settings.accounts.Message
import me.undistracted.app.settings.synccheck.SyncCheckAct
import me.undistracted.app.settings.synccheck.SyncCheckModel
import me.undistracted.app.settings.synccheck.SyncCheckParts
import me.undistracted.app.settings.synccheck.SyncCheckScreen
import me.undistracted.app.settings.synccheck.SyncCheckState
import me.undistracted.data.google.TokenState
import me.undistracted.design.Look
import me.undistracted.design.UmTheme
import me.undistracted.design.testing.testContext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@OptIn(ExperimentalRoborazziApi::class)
@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xhdpi")
class SyncCheckTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val drive = MemoryDrive()

    private fun look(tokens: FakeTokens = FakeTokens()): SyncCheckState {
        val parts = SyncCheckParts(GoogleSignIn(tokens, { true }) { null }) { drive }
        val model = SyncCheckModel { parts }
        model.act(SyncCheckAct.SignIn)
        compose.waitUntil(10_000) { !model.state.value.busy }
        return model.state.value
    }

    @Test
    fun listsOurFilesAndWritesNothing() {
        drive.put("um5.abc.setup.json", "secret words")
        drive.put("um5.abc.data.json")
        drive.put("undistracted-me-sync.json")
        drive.put("something-else.json")

        val state = look()
        assertEquals(listOf("um5.abc.data.json", "um5.abc.setup.json"), state.files!!.map { it.name })
        assertEquals(12L, state.files!!.last().size)
        assertFalse(state.oldOnly)
        assertEquals(0, drive.writes)
        assertFalse(testContext().getDatabasePath("app.db").exists())
    }

    @Test
    fun saysWhenThereAreOnlyOldFiles() {
        drive.put("undistracted-me-sync-v4-settings.json")
        drive.put("undistracted-me-note-1.json")
        assertTrue(look().oldOnly)
        assertEquals(0, drive.writes)
    }

    @Test
    fun aFailedSignInIsWords() {
        val state = look(FakeTokens(TokenState.SignedOut))
        assertEquals(Message(R.string.accounts_error_canceled), state.message)
    }

    @Test
    fun theReleaseBuildHasNoSuchPage() {
        val shipped = listOf("src/main", "src/release").flatMap { File(it).walk().filter(File::isFile).toList() }
        assertTrue(shipped.isNotEmpty())
        assertTrue(shipped.none { file -> file.readText().let { "SyncCheck" in it || "synccheck" in it } })
    }

    @Test
    fun picture() {
        drive.put("um5.4f1c9a20b7de.setup.json", "x".repeat(1834))
        drive.put("um5.4f1c9a20b7de.data.json", "x".repeat(48_200))
        var shown by mutableStateOf(SyncCheckState(files = drive.files.values.map { it.first }))
        var dark by mutableStateOf(false)
        compose.setContent { UmTheme(Look.of(null), dark) { Page { SyncCheckScreen(shown, {}) {} } } }
        compose.onNodeWithText("Sign in and look").assertExists()
        val take = { name: String ->
            compose.onRoot().captureRoboImage(
                "src/test/pictures/synccheck-$name.png",
                RoborazziOptions(compareOptions = RoborazziOptions.CompareOptions(changeThreshold = 0f)),
            )
        }
        take("full-light")
        dark = true
        take("full-dark")
        dark = false
        shown = SyncCheckState(files = emptyList(), oldOnly = true)
        compose.onNodeWithText("Found only files of the old version").assertExists()
        take("old-light")
    }
}
